"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { announcementComments, announcementReactions, announcements, areas, attachments, notifications, requestComments, requests, userRoles, users } from "@/db/schema";
import { actionUser } from "@/lib/auth/session";
import {
  announcementAudience,
  can,
  canChangeAnnouncementAudience,
  REQUEST_ROLES,
  requestDestinations,
  ROLE_LABELS,
} from "@/lib/auth/permissions";
import { cleanRichText } from "@/lib/rich-text-server";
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

/** Líderes y sublíderes de una o varias áreas */
async function leadsOf(areaIds: string | string[]) {
  const ids = Array.isArray(areaIds) ? areaIds : [areaIds];
  if (!ids.length) return [];
  const rows = await db
    .select({ id: userRoles.userId })
    .from(userRoles)
    .innerJoin(users, eq(users.id, userRoles.userId))
    .where(and(inArray(userRoles.areaId, ids), inArray(userRoles.role, ["lider", "sublider"]), eq(users.isActive, true)));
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
async function pickAudience(fd: FormData, areaKey: string, roleKey: string) {
  const roles = list(fd, roleKey).filter((r): r is UserRole => REQUEST_ROLES.includes(r as UserRole));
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

export async function createRequest(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let id: string;
  try {
    const user = await actionUser();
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
      if (!toRoles.length && !toAreaIds.length)
        return { error: data.type === "aprobacion" ? "Elige al menos a una persona de la directiva." : "Elige al menos un destinatario." };
    }
    const due = str(fd, "dueDate");

    const [r] = await db
      .insert(requests)
      .values({
        title: data.title,
        type: data.type,
        description: description?.html ?? null,
        fromAreaId: data.fromAreaId,
        toAreaIds,
        toRoles,
        toUserId,
        dueDate: isValidKey(due) ? due : null,
        createdBy: user.id,
      })
      .returning({ id: requests.id });
    id = r.id;

    // A un área: solo sus líderes y sublíderes (nunca las voluntarias).
    // En solicitudes a áreas o a la directiva, también se avisa a los líderes del área que la envía.
    const recipients = toUserId
      ? [toUserId]
      : [
          ...(toRoles.length ? await usersWithRole(toRoles) : []),
          ...(await leadsOf(toAreaIds)),
          ...(data.fromAreaId ? await leadsOf(data.fromAreaId) : []),
        ];
    await notify(
      recipients,
      {
        type: "request",
        title: `${data.type === "aprobacion" ? "Nueva propuesta para aprobación" : `Nueva solicitud de ${REQUEST_TYPE[data.type].toLowerCase()}`}: ${data.title}`,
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
      summary: `envió la solicitud “${data.title}” a ${labels.join(", ")}`,
      areaId: data.fromAreaId,
    });
  } catch (e) {
    return { error: errorMessage(e, "No se pudo enviar la solicitud.") };
  }
  revalidatePath("/solicitudes");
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
      // Quien la creó solo puede cancelarla; el resto lo decide el destinatario
      assert(access.canRespond || (isCreator && status === "cancelada"), "No puedes cambiar el estado de esta solicitud.");
      if (status === "aprobada" || status === "rechazada") assert(access.canRespond);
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
      ...(await leadsOf(dest.areaIds)),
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

export async function saveAnnouncement(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await actionUser();
    const id = str(fd, "id") || null;
    if (!id) assert(can(user, "announce"), "No tienes permiso para publicar comunicados.");
    const title = z.string().min(3, "Escribe un título.").max(200).parse(str(fd, "title"));
    const body = cleanRichText(str(fd, "body"));
    if (!body || body.text.length < 3) return { error: "Escribe el contenido." };
    if (body.html.length > 40000) return { error: "El comunicado es demasiado largo." };
    let { areaIds, roles } = await pickAudience(fd, "areaIds", "roles");
    const pinned = fd.get("pinned") === "on";

    if (id) {
      const access = await announcementAccess(user, id);
      assert(access?.canEdit, "Solo quien publicó el comunicado puede editarlo.");
      // Solo la directiva y quien lo publicó pueden cambiar a quién va
      if (!canChangeAnnouncementAudience(user, access.announcement))
        ({ areaIds, roles } = announcementAudience(access.announcement));
      await db
        .update(announcements)
        .set({
          title,
          body: body.html,
          areaId: null,
          areaIds,
          roles,
          pinned,
          // "(editado)" solo cuando cambia el título o el texto (no al fijarlo o cambiar destinatarios)
          ...(textChanged(access.announcement, title, body) ? { updatedAt: new Date() } : {}),
        })
        .where(eq(announcements.id, id));
      await logActivity({
        userId: user.id,
        action: "updated",
        entityType: "announcement",
        entityId: id,
        summary: `editó el comunicado “${title}”`,
        areaId: areaIds[0] ?? null,
      });
    } else {
      const [a] = await db
        .insert(announcements)
        .values({ title, body: body.html, areaIds, roles, pinned, createdBy: user.id })
        .returning({ id: announcements.id });
      await notify(
        await audienceMembers(areaIds, roles),
        { type: "announcement", title: `Nuevo comunicado: ${title}`, body: body.text.slice(0, 140), link: `/comunicados#${a.id}` },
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
    await db.insert(announcementComments).values({ announcementId: id, userId: user.id, content: content.html });
    // Aviso a quien publicó el comunicado (no a quien comenta)
    if (access.announcement.createdBy)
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
