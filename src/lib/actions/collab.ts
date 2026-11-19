"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  announcementComments,
  announcementPollOptions,
  announcementPollVotes,
  announcementPolls,
  announcementReactions,
  announcements,
  areas,
  attachments,
  notifications,
  requestComments,
  requests,
  userRoles,
  users,
} from "@/db/schema";
import { actionUser } from "@/lib/auth/session";
import {
  announcementAudience,
  can,
  canChangeAnnouncementAudience,
  canEditRequest,
  canPinAnnouncements,
  creatorStatusOptions,
  REQUEST_ROLES,
  isDirectivaSuperior,
  LEADER_AUDIENCE_ROLES,
  requestDestinations,
  ROLE_LABELS,
  type SessionUser,
} from "@/lib/auth/permissions";
import { cleanRichText } from "@/lib/rich-text-server";
import { parseLinks } from "@/lib/links";
import { MAX_FILE_BYTES, storeAttachment } from "@/lib/services/files";
import { isRichHtml, richToPlain } from "@/lib/rich-text";
import { getRequestTargets } from "@/lib/queries/requests";
import { announcementAccess, requestAccess } from "@/lib/services/access";
import { logActivity, notify } from "@/lib/services/activity";
import { isValidKey } from "@/lib/dates";
import { REQUEST_STATUS, REQUEST_TYPE } from "@/lib/labels";
import type { UserRole } from "@/types";
import { assert, errorMessage, list, optionalUuid, str, uuid, uuidList, type ActionState } from "./_shared";

/* ───────────── Destinatarios ───────────── */

async function usersWithRole(roles: UserRole[]) {
  const rows = await db
    .select({ id: userRoles.userId })
    .from(userRoles)
    .innerJoin(users, eq(users.id, userRoles.userId))
    .where(and(inArray(userRoles.role, roles), eq(users.isActive, true)));
  return rows.map((r) => r.id);
}

/** Líderes (y sublíderes, salvo withSublider = false) de una o varias áreas */
async function leadsOf(areaIds: string | string[], withSublider = true) {
  const ids = Array.isArray(areaIds) ? areaIds : [areaIds];
  if (!ids.length) return [];
  const roles: UserRole[] = withSublider ? ["lider", "sublider"] : ["lider"];
  const rows = await db
    .select({ id: userRoles.userId })
    .from(userRoles)
    .innerJoin(users, eq(users.id, userRoles.userId))
    .where(and(inArray(userRoles.areaId, ids), inArray(userRoles.role, roles), eq(users.isActive, true)));
  return rows.map((r) => r.id);
}

/** Destinatarios de un comunicado: toda la organización, o integrantes de las áreas + personas con esos roles */
async function audienceMembers(areaIds: string[], roles: UserRole[]) {
  if (!areaIds.length && !roles.length) {
    const rows = await db.select({ id: users.id }).from(users).where(eq(users.isActive, true));
    return rows.map((r) => r.id);
  }
  const rows = await db
    .select({ id: userRoles.userId })
    .from(userRoles)
    .innerJoin(users, eq(users.id, userRoles.userId))
    .where(
      and(
        eq(users.isActive, true),
        or(
          areaIds.length ? inArray(userRoles.areaId, areaIds) : undefined,
          roles.length ? inArray(userRoles.role, roles) : undefined
        )
      )
    );
  return [...new Set(rows.map((r) => r.id))];
}

/** Áreas (que existen) y roles de la directiva elegidos en el formulario */
async function pickAudience(fd: FormData, areaKey: string, roleKey: string, extraRoles: UserRole[] = []) {
  const roles = list(fd, roleKey).filter((r): r is UserRole => [...REQUEST_ROLES, ...extraRoles].includes(r as UserRole));
  const wanted = uuidList(fd, areaKey);
  const areaIds = wanted.length
    ? (await db.select({ id: areas.id }).from(areas).where(inArray(areas.id, wanted))).map((a) => a.id)
    : [];
  return { areaIds, roles };
}

/* ───────────── Solicitudes ───────────── */

const requestSchema = z.object({
  title: z.string().min(3, "Escribe un título.").max(200),
  type: z.enum(["apoyo", "difusion", "colaboracion", "aprobacion", "otro"]),
  fromAreaId: optionalUuid,
});

const APPROVAL_TARGETS = "Las propuestas para aprobación van a Vicepresidencia, Chief of Staff o Presidencia.";

type RequestFields = {
  title: string;
  type: z.infer<typeof requestSchema>["type"];
  fromAreaId: string | null;
  description: string | null;
  toAreaIds: string[];
  toRoles: UserRole[];
  toUserId: string | null;
  includeSublider: boolean;
  dueDate: string | null;
  /** Nombres de los destinatarios (para avisos e historial) */
  labels: string[];
};

/** Lee y valida los campos de una solicitud (al crearla o al editarla) */
async function parseRequestForm(user: SessionUser, fd: FormData): Promise<RequestFields> {
  const data = requestSchema.parse({
    title: str(fd, "title"),
    type: str(fd, "type"),
    fromAreaId: str(fd, "fromAreaId"),
  });
  if (data.fromAreaId) assert(user.isDirectiva || user.areaIds.includes(data.fromAreaId), "Solo puedes enviar desde tus áreas.");
  const description = cleanRichText(str(fd, "description"));

  // Destinos permitidos según el rol de quien envía (ver requestScope en permissions.ts)
  const allowed = await getRequestTargets(user);
  let toAreaIds: string[] = [];
  let toRoles: UserRole[] = [];
  let toUserId: string | null = null;
  const labels: string[] = [];

  const personAreaId = str(fd, "personAreaId");
  if (personAreaId) {
    // A una persona (no se combina con otros destinos)
    assert(data.type !== "aprobacion", APPROVAL_TARGETS);
    const personId = uuid.safeParse(str(fd, "toUserId"));
    assert(personId.success, "Elige a la persona.");
    const person = allowed.people.find((g) => g.areaId === personAreaId)?.people.find((x) => x.id === personId.data);
    assert(person, "No puedes enviar solicitudes a esa persona.");
    toUserId = person.id;
    labels.push(person.name);
  } else {
    toRoles = list(fd, "toRoles") as UserRole[];
    toAreaIds = uuidList(fd, "toAreaIds");
    for (const role of toRoles) {
      assert(allowed.roles.includes(role), "No puedes enviar solicitudes a ese destinatario.");
      labels.push(ROLE_LABELS[role]);
    }
    if (data.type === "aprobacion") assert(toAreaIds.length === 0, APPROVAL_TARGETS);
    for (const areaId of toAreaIds) {
      const area = allowed.areas.find((a) => a.id === areaId);
      assert(area, "No puedes enviar solicitudes a esa área.");
      labels.push(area.name);
    }
    assert(
      toRoles.length || toAreaIds.length,
      data.type === "aprobacion" ? "Elige al menos a una persona de la directiva." : "Elige al menos un destinatario."
    );
  }
  const due = str(fd, "dueDate");
  return {
    ...data,
    description: description?.html ?? null,
    toAreaIds,
    toRoles,
    toUserId,
    // Directiva Superior: a las áreas les llega solo al líder, salvo que marque "también al sublíder"
    includeSublider: isDirectivaSuperior(user) ? fd.get("includeSublider") === "on" : true,
    dueDate: isValidKey(due) ? due : null,
    labels,
  };
}

/**
 * A quién le llega: a un área, su líder y sublíder (o solo el líder, si así se envió); nunca las voluntarias.
 * En solicitudes a áreas o a la directiva, también se avisa a los líderes del área que la envía.
 */
async function requestRecipients(
  f: Pick<RequestFields, "toUserId" | "toRoles" | "toAreaIds" | "includeSublider" | "fromAreaId">
) {
  if (f.toUserId) return [f.toUserId];
  return [
    ...(f.toRoles.length ? await usersWithRole(f.toRoles) : []),
    ...(await leadsOf(f.toAreaIds, f.includeSublider)),
    ...(f.fromAreaId ? await leadsOf(f.fromAreaId) : []),
  ];
}

function newRequestTitle(f: Pick<RequestFields, "type" | "title">) {
  return `${f.type === "aprobacion" ? "Nueva propuesta para aprobación" : `Nueva solicitud de ${REQUEST_TYPE[f.type].toLowerCase()}`}: ${f.title}`;
}

export async function createRequest(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let id: string;
  try {
    const user = await actionUser();
    const { labels, ...f } = await parseRequestForm(user, fd);
    // Archivos (opcionales)
    const files = pickFiles(fd);

    const [r] = await db
      .insert(requests)
      .values({ ...f, createdBy: user.id })
      .returning({ id: requests.id });
    id = r.id;
    for (const file of files) await storeAttachment({ entityType: "request", entityId: id, file, userId: user.id });

    await notify(
      await requestRecipients(f),
      {
        type: "request",
        title: newRequestTitle(f),
        body: `Enviada por ${user.fullName}${labels.length > 1 ? ` · Para: ${labels.join(", ")}` : ""}`,
        link: `/solicitudes/${id}`,
      },
      user.id
    );
    await logActivity({
      userId: user.id,
      action: "created",
      entityType: "request",
      entityId: id,
      summary: `envió la solicitud “${f.title}” a ${labels.join(", ")}`,
      areaId: f.fromAreaId,
    });
  } catch (e) {
    return { error: errorMessage(e, "No se pudo enviar la solicitud.") };
  }
  revalidatePath("/solicitudes");
  redirect(`/solicitudes/${id}`);
}

/**
 * Editar una solicitud: solo quien la envió. Puede cambiar título, tipo, detalle, fecha y destinatarios.
 * Queda registrado en el seguimiento; a quien se agregue le llega como nueva y al resto se le avisa del cambio.
 */
export async function editRequest(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let id: string;
  try {
    const user = await actionUser();
    id = uuid.parse(str(fd, "requestId"));
    const access = await requestAccess(user, id);
    assert(access, "La solicitud ya no existe.");
    const old = access.request;
    assert(canEditRequest(user, old), "Solo quien envió la solicitud puede editarla.");
    const { labels, ...f } = await parseRequestForm(user, fd);

    const oldDest = requestDestinations(old);
    const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
    const changes = [
      f.title !== old.title && "título",
      f.type !== old.type && "tipo",
      f.fromAreaId !== old.fromAreaId && "área que envía",
      (f.description ?? "") !== (old.description ?? "") && "detalle",
      f.dueDate !== old.dueDate && "fecha",
      (f.toUserId !== old.toUserId ||
        !same(f.toAreaIds, oldDest.areaIds) ||
        !same(f.toRoles, oldDest.roles) ||
        f.includeSublider !== old.includeSublider) &&
        "destinatarios",
    ].filter((x): x is string => !!x);
    if (!changes.length) return { error: "No hiciste ningún cambio." };

    const before = new Set(
      await requestRecipients({ ...old, toAreaIds: oldDest.areaIds, toRoles: oldDest.roles })
    );
    await db
      .update(requests)
      // Los campos antiguos de un solo destino se vacían: ahora manda la lista
      .set({ ...f, toAreaId: null, toRole: null, updatedAt: new Date() })
      .where(eq(requests.id, id));
    await db.insert(requestComments).values({
      requestId: id,
      userId: user.id,
      content: `<p><em>Editó la solicitud: ${changes.join(", ")}.</em></p>`,
    });

    const after = [...new Set(await requestRecipients(f))];
    await notify(
      after.filter((u) => !before.has(u)),
      {
        type: "request",
        title: newRequestTitle(f),
        body: `Enviada por ${user.fullName}${labels.length > 1 ? ` · Para: ${labels.join(", ")}` : ""}`,
        link: `/solicitudes/${id}`,
      },
      user.id
    );
    await notify(
      after.filter((u) => before.has(u)),
      {
        type: "request",
        title: `${user.fullName} editó “${f.title}”`,
        body: `Cambió: ${changes.join(", ")}`,
        link: `/solicitudes/${id}`,
      },
      user.id
    );
    await logActivity({
      userId: user.id,
      action: "updated",
      entityType: "request",
      entityId: id,
      summary: `editó la solicitud “${f.title}” (${changes.join(", ")})`,
      areaId: f.fromAreaId,
    });
  } catch (e) {
    return { error: errorMessage(e, "No se pudo guardar la solicitud.") };
  }
  revalidatePath("/solicitudes");
  revalidatePath(`/solicitudes/${id}`);
  redirect(`/solicitudes/${id}`);
}

const statusSchema = z.enum(["pendiente", "en_proceso", "aprobada", "rechazada", "completada", "cancelada"]);

/** Comentario y/o cambio de estado (seguimiento de la solicitud) */
export async function updateRequest(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await actionUser();
    const id = uuid.parse(str(fd, "requestId"));
    const content = cleanRichText(str(fd, "content"));
    const statusRaw = str(fd, "status");
    const status = statusRaw ? statusSchema.parse(statusRaw) : null;
    const access = await requestAccess(user, id);
    assert(access?.canView);
    const r = access.request;

    if (status && status !== r.status) {
      const isCreator = r.createdBy === user.id;
      // Quien la envió también elige el estado (menos aprobar / rechazar, que lo decide el destinatario)
      const creatorCan = isCreator && (creatorStatusOptions(r.type) as readonly string[]).includes(status);
      assert(access.canRespond || creatorCan, "No puedes cambiar el estado de esta solicitud.");
      if (status === "aprobada" || status === "rechazada") assert(access.canRespond, "Solo quien recibe la solicitud puede aprobarla o rechazarla.");
    } else if (!content) {
      return { error: "Escribe un comentario o elige un nuevo estado." };
    }

    const changed = !!status && status !== r.status;
    await db.insert(requestComments).values({
      requestId: id,
      userId: user.id,
      content: content?.html ?? null,
      statusChange: changed ? status : null,
    });
    if (changed) {
      const decided = status === "aprobada" || status === "rechazada";
      await db
        .update(requests)
        .set({
          status,
          updatedAt: new Date(),
          ...(decided ? { decidedBy: user.id, decidedAt: new Date(), decisionNote: content?.html ?? null } : {}),
        })
        .where(eq(requests.id, id));
    } else {
      await db.update(requests).set({ updatedAt: new Date() }).where(eq(requests.id, id));
    }

    const dest = requestDestinations(r);
    const interested = [
      r.createdBy,
      r.toUserId,
      ...(await leadsOf(dest.areaIds, r.includeSublider)),
      ...(r.fromAreaId && !r.toUserId ? await leadsOf(r.fromAreaId) : []),
      ...(dest.roles.length ? await usersWithRole(dest.roles) : []),
    ];
    await notify(
      interested,
      {
        type: "request",
        title: changed ? `“${r.title}”: ${REQUEST_STATUS[status!].label}` : `${user.fullName} comentó en “${r.title}”`,
        body: content?.text.slice(0, 140),
        link: `/solicitudes/${id}`,
      },
      user.id
    );
    await logActivity({
      userId: user.id,
      action: changed ? "status" : "commented",
      entityType: "request",
      entityId: id,
      summary: changed ? `marcó “${r.title}” como ${REQUEST_STATUS[status!].label.toLowerCase()}` : `comentó en “${r.title}”`,
      areaId: dest.areaIds[0] ?? r.fromAreaId,
    });
    revalidatePath(`/solicitudes/${id}`);
    revalidatePath("/solicitudes");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo actualizar la solicitud.") };
  }
}

/** Solo el admin puede eliminar solicitudes (con su seguimiento y adjuntos) */
export async function deleteRequest(id: string): Promise<ActionState> {
  try {
    const user = await actionUser();
    assert(user.isAdmin, "Solo el administrador puede eliminar solicitudes.");
    const reqId = uuid.parse(id);
    const [r] = await db.select({ title: requests.title }).from(requests).where(eq(requests.id, reqId)).limit(1);
    if (!r) return { error: "La solicitud ya no existe." };
    await db.delete(attachments).where(and(eq(attachments.entityType, "request"), eq(attachments.entityId, reqId)));
    await db.delete(notifications).where(eq(notifications.link, `/solicitudes/${reqId}`));
    await db.delete(requests).where(eq(requests.id, reqId));
    await logActivity({ userId: user.id, action: "deleted", entityType: "request", entityId: reqId, summary: `eliminó la solicitud “${r.title}”` });
  } catch (e) {
    return { error: errorMessage(e, "No se pudo eliminar la solicitud.") };
  }
  revalidatePath("/solicitudes");
  redirect("/solicitudes");
}

/* ───────────── Comunicados ───────────── */

/** ¿Cambió el título o el texto? (un comunicado antiguo en texto plano se compara por su texto) */
function textChanged(old: { title: string; body: string }, title: string, body: { html: string; text: string }) {
  if (old.title !== title) return true;
  if (isRichHtml(old.body)) return old.body !== body.html;
  const words = (t: string) => richToPlain(t).replace(/\s+/g, " ").trim();
  return words(old.body) !== words(body.html);
}

/** Encuesta del formulario (null si no se agregó). Lanza error si está incompleta. */
function parsePoll(fd: FormData) {
  if (fd.get("poll") !== "on") return null;
  const question = str(fd, "pollQuestion");
  assert(question.length >= 3, "Escribe la pregunta de la encuesta.");
  assert(question.length <= 200, "La pregunta de la encuesta es demasiado larga.");
  const options = [...new Set(list(fd, "pollOption").map((o) => o.trim()).filter(Boolean))];
  assert(options.length >= 2, "La encuesta necesita al menos 2 opciones.");
  assert(options.length <= 10, "La encuesta puede tener hasta 10 opciones.");
  assert(options.every((o) => o.length <= 100), "Cada opción puede tener hasta 100 caracteres.");
  return { question, options, multiple: fd.get("pollMultiple") === "on", anonymous: fd.get("pollAnonymous") === "on" };
}

async function insertPoll(announcementId: string, poll: NonNullable<ReturnType<typeof parsePoll>>) {
  const [p] = await db
    .insert(announcementPolls)
    .values({ announcementId, question: poll.question, multiple: poll.multiple, anonymous: poll.anonymous })
    .returning({ id: announcementPolls.id });
  await db
    .insert(announcementPollOptions)
    .values(poll.options.map((label, i) => ({ pollId: p.id, label, sortOrder: i })));
}

/** Archivos elegidos al publicar (máximo 5, hasta 4 MB entre todos) */
function pickFiles(fd: FormData) {
  const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  assert(files.length <= 5, "Puedes adjuntar hasta 5 archivos al publicar.");
  const total = files.reduce((n, f) => n + f.size, 0);
  assert(total <= MAX_FILE_BYTES, "Los archivos superan los 4 MB en total. Compártelos mejor como enlace de Drive.");
  return files;
}

export async function saveAnnouncement(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await actionUser();
    const id = str(fd, "id") || null;
    if (!id) assert(can(user, "announce"), "No tienes permiso para publicar comunicados.");
    const title = z.string().min(3, "Escribe un título.").max(200).parse(str(fd, "title"));
    const body = cleanRichText(str(fd, "body"));
    if (!body || body.text.length < 3) return { error: "Escribe el contenido." };
    if (body.html.length > 40000) return { error: "El comunicado es demasiado largo." };
    // Directiva Superior puede enviar solo a líderes y sublíderes de todas las áreas
    let { areaIds, roles } = await pickAudience(fd, "areaIds", "roles", isDirectivaSuperior(user) ? LEADER_AUDIENCE_ROLES : []);
    // Solo la directiva fija comunicados; para el resto se mantiene como estaba (o sin fijar)
    const wantsPin = fd.get("pinned") === "on";
    let pinned = canPinAnnouncements(user) ? wantsPin : false;
    const parsedLinks = parseLinks(list(fd, "linkUrl"), fd.getAll("linkTitle").map(String));
    if (parsedLinks.error) return { error: parsedLinks.error };
    const links = parsedLinks.links;
    const poll = parsePoll(fd);

    if (id) {
      const access = await announcementAccess(user, id);
      assert(access?.canEdit, "Solo quien publicó el comunicado puede editarlo.");
      // Solo quien lo publicó puede cambiar a quién va
      if (!canChangeAnnouncementAudience(user, access.announcement))
        ({ areaIds, roles } = announcementAudience(access.announcement));
      if (!canPinAnnouncements(user)) pinned = access.announcement.pinned;
      await db
        .update(announcements)
        .set({
          title,
          body: body.html,
          areaId: null,
          areaIds,
          roles,
          pinned,
          links,
          // "(editado)" solo cuando cambia el título o el texto (no al fijarlo o cambiar destinatarios)
          ...(textChanged(access.announcement, title, body) ? { updatedAt: new Date() } : {}),
        })
        .where(eq(announcements.id, id));

      // Encuesta: se puede cambiar o quitar mientras no tenga votos
      const [existing] = await db
        .select({ id: announcementPolls.id })
        .from(announcementPolls)
        .where(eq(announcementPolls.announcementId, id))
        .limit(1);
      const [votes] = existing
        ? await db.select({ n: sql<number>`count(*)::int` }).from(announcementPollVotes).where(eq(announcementPollVotes.pollId, existing.id))
        : [{ n: 0 }];
      if (!votes.n) {
        if (existing) await db.delete(announcementPolls).where(eq(announcementPolls.id, existing.id));
        if (poll) await insertPoll(id, poll);
      }

      await logActivity({
        userId: user.id,
        action: "updated",
        entityType: "announcement",
        entityId: id,
        summary: `editó el comunicado “${title}”`,
        areaId: areaIds[0] ?? null,
      });
    } else {
      const files = pickFiles(fd);
      const [a] = await db
        .insert(announcements)
        .values({ title, body: body.html, areaIds, roles, pinned, links, createdBy: user.id })
        .returning({ id: announcements.id });
      if (poll) await insertPoll(a.id, poll);
      for (const file of files) await storeAttachment({ entityType: "announcement", entityId: a.id, file, userId: user.id });
      await notify(
        await audienceMembers(areaIds, roles),
        {
          type: "announcement",
          title: `${poll ? "Nueva encuesta" : "Nuevo comunicado"}: ${title}`,
          body: body.text.slice(0, 140),
          link: `/comunicados#${a.id}`,
        },
        user.id
      );
      await logActivity({
        userId: user.id,
        action: "created",
        entityType: "announcement",
        entityId: a.id,
        summary: `publicó el comunicado “${title}”`,
        areaId: areaIds[0] ?? null,
      });
    }
    revalidatePath("/comunicados");
    revalidatePath("/");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo publicar el comunicado.") };
  }
}

/** Votar en una encuesta (reemplaza el voto anterior; sin opciones = quitar el voto) */
export async function votePoll(pollId: string, optionIds: string[]): Promise<ActionState> {
  try {
    const user = await actionUser();
    const [p] = await db.select().from(announcementPolls).where(eq(announcementPolls.id, uuid.parse(pollId))).limit(1);
    if (!p) return { error: "La encuesta ya no existe." };
    const access = await announcementAccess(user, p.announcementId);
    assert(access?.canView, "No puedes ver este comunicado.");
    assert(!p.closed, "La encuesta ya está cerrada.");
    const chosen = [...new Set(optionIds)].filter((x) => uuid.safeParse(x).success);
    assert(p.multiple || chosen.length <= 1, "En esta encuesta solo puedes elegir una opción.");
    if (chosen.length) {
      const valid = await db
        .select({ id: announcementPollOptions.id })
        .from(announcementPollOptions)
        .where(and(eq(announcementPollOptions.pollId, p.id), inArray(announcementPollOptions.id, chosen)));
      assert(valid.length === chosen.length, "Opción no válida.");
    }
    await db.delete(announcementPollVotes).where(and(eq(announcementPollVotes.pollId, p.id), eq(announcementPollVotes.userId, user.id)));
    if (chosen.length)
      await db.insert(announcementPollVotes).values(chosen.map((optionId) => ({ pollId: p.id, optionId, userId: user.id })));
    revalidatePath("/comunicados");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo guardar tu voto.") };
  }
}

/** Cerrar o reabrir una encuesta: solo quien publicó el comunicado */
export async function setPollClosed(pollId: string, closed: boolean): Promise<ActionState> {
  try {
    const user = await actionUser();
    const [p] = await db.select().from(announcementPolls).where(eq(announcementPolls.id, uuid.parse(pollId))).limit(1);
    if (!p) return { error: "La encuesta ya no existe." };
    const access = await announcementAccess(user, p.announcementId);
    assert(access?.canEdit, "Solo quien publicó el comunicado puede cerrar la encuesta.");
    await db.update(announcementPolls).set({ closed }).where(eq(announcementPolls.id, p.id));
    revalidatePath("/comunicados");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo actualizar la encuesta.") };
  }
}

/** Comentar un comunicado: cualquiera que pueda verlo */
export async function addAnnouncementComment(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await actionUser();
    const id = uuid.parse(str(fd, "announcementId"));
    const access = await announcementAccess(user, id);
    assert(access?.canView, "No puedes ver este comunicado.");
    const content = cleanRichText(str(fd, "content"));
    if (!content) return { error: "Escribe tu comentario." };
    if (content.html.length > 10000) return { error: "El comentario es demasiado largo." };

    // Respuesta: se cuelga del comentario principal del hilo, y recuerda a qué comentario responde
    const replyTo = str(fd, "replyToId");
    let parentId: string | null = null;
    let replyToId: string | null = null;
    let notifyIds: string[] = [];
    if (replyTo) {
      const [target] = await db
        .select({
          id: announcementComments.id,
          parentId: announcementComments.parentId,
          userId: announcementComments.userId,
          announcementId: announcementComments.announcementId,
        })
        .from(announcementComments)
        .where(eq(announcementComments.id, uuid.parse(replyTo)))
        .limit(1);
      if (!target || target.announcementId !== id) return { error: "Ese comentario ya no existe." };
      parentId = target.parentId ?? target.id;
      replyToId = target.id;
      // Aviso a quien escribió el comentario respondido y a quien inició el hilo
      const [root] = target.parentId
        ? await db
            .select({ userId: announcementComments.userId })
            .from(announcementComments)
            .where(eq(announcementComments.id, target.parentId))
            .limit(1)
        : [{ userId: target.userId }];
      notifyIds = [target.userId, root?.userId].filter((x): x is string => !!x);
    }

    await db
      .insert(announcementComments)
      .values({ announcementId: id, userId: user.id, content: content.html, parentId, replyToId });

    if (replyToId)
      await notify(
        notifyIds,
        {
          type: "announcement",
          title: `${user.fullName} respondió tu comentario en “${access.announcement.title}”`,
          body: content.text.slice(0, 140),
          link: `/comunicados#${id}`,
        },
        user.id
      );
    // Comentario nuevo (no respuesta): aviso a quien publicó el comunicado
    else if (access.announcement.createdBy)
      await notify(
        [access.announcement.createdBy],
        {
          type: "announcement",
          title: `${user.fullName} comentó en “${access.announcement.title}”`,
          body: content.text.slice(0, 140),
          link: `/comunicados#${id}`,
        },
        user.id
      );
    revalidatePath("/comunicados");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo publicar el comentario.") };
  }
}

/** Editar un comentario: solo quien lo escribió */
export async function editAnnouncementComment(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await actionUser();
    const id = uuid.parse(str(fd, "commentId"));
    const [c] = await db
      .select({ userId: announcementComments.userId, content: announcementComments.content })
      .from(announcementComments)
      .where(eq(announcementComments.id, id))
      .limit(1);
    if (!c) return { error: "El comentario ya no existe." };
    assert(c.userId === user.id, "Solo puedes editar tus comentarios.");
    const content = cleanRichText(str(fd, "content"));
    if (!content) return { error: "Escribe tu comentario." };
    if (content.html.length > 10000) return { error: "El comentario es demasiado largo." };
    // Sin cambios: no se marca como editado
    if (content.html !== c.content)
      await db
        .update(announcementComments)
        .set({ content: content.html, updatedAt: new Date() })
        .where(eq(announcementComments.id, id));
    revalidatePath("/comunicados");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo guardar el comentario.") };
  }
}

/** Borrar un comentario: quien lo escribió, o la directiva / admin */
export async function deleteAnnouncementComment(commentId: string): Promise<ActionState> {
  try {
    const user = await actionUser();
    const id = uuid.parse(commentId);
    const [c] = await db
      .select({ userId: announcementComments.userId })
      .from(announcementComments)
      .where(eq(announcementComments.id, id))
      .limit(1);
    if (!c) return { ok: true };
    assert(c.userId === user.id || user.isDirectiva, "Solo puedes borrar tus comentarios.");
    await db.delete(announcementComments).where(eq(announcementComments.id, id));
    revalidatePath("/comunicados");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo borrar el comentario.") };
  }
}

/** Dar o quitar "me gusta" a un comunicado */
export async function toggleAnnouncementLike(id: string, like: boolean): Promise<ActionState> {
  try {
    const user = await actionUser();
    const access = await announcementAccess(user, uuid.parse(id));
    assert(access?.canView, "No puedes ver este comunicado.");
    if (like)
      await db.insert(announcementReactions).values({ announcementId: id, userId: user.id }).onConflictDoNothing();
    else
      await db
        .delete(announcementReactions)
        .where(and(eq(announcementReactions.announcementId, id), eq(announcementReactions.userId, user.id)));
    revalidatePath("/comunicados");
    revalidatePath("/");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo guardar tu reacción.") };
  }
}

export async function deleteAnnouncement(id: string): Promise<ActionState> {
  try {
    const user = await actionUser();
    const access = await announcementAccess(user, uuid.parse(id));
    assert(access?.canDelete, "No puedes eliminar este comunicado.");
    await db.delete(attachments).where(and(eq(attachments.entityType, "announcement"), eq(attachments.entityId, id)));
    await db.delete(notifications).where(eq(notifications.link, `/comunicados#${id}`));
    await db.delete(announcements).where(eq(announcements.id, id));
    await logActivity({
      userId: user.id,
      action: "deleted",
      entityType: "announcement",
      entityId: id,
      summary: `eliminó el comunicado “${access.announcement.title}”`,
      areaId: announcementAudience(access.announcement).areaIds[0] ?? null,
    });
    revalidatePath("/comunicados");
    revalidatePath("/");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo eliminar.") };
  }
}

/* ───────────── Notificaciones ───────────── */

export async function markNotificationsRead(ids?: string[]): Promise<ActionState> {
  try {
    const user = await actionUser();
    const valid = (ids ?? []).filter((x) => uuid.safeParse(x).success);
    await db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(notifications.userId, user.id),
          isNull(notifications.readAt),
          ...(ids ? [inArray(notifications.id, valid.length ? valid : ["00000000-0000-0000-0000-000000000000"])] : [])
        )
      );
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo actualizar.") };
  }
}

/** Abre una notificación: la marca como leída y navega a su enlace */
export async function openNotification(id: string) {
  const user = await actionUser();
  const [n] = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.id, uuid.parse(id)), eq(notifications.userId, user.id)))
    .returning({ link: notifications.link });
  revalidatePath("/", "layout");
  // Los PDF (bitácora mensual) se descargan desde Reportes: un redirect a un archivo no navega bien
  if (n?.link?.endsWith(".pdf")) redirect("/reportes#bitacora-mensual");
  redirect(n?.link && n.link.startsWith("/") ? n.link : "/notificaciones");
}
