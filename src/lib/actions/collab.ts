"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { announcements, attachments, notifications, requestComments, requests, userRoles, users } from "@/db/schema";
import { actionUser } from "@/lib/auth/session";
import { can, ROLE_LABELS } from "@/lib/auth/permissions";
import { announcementAccess, requestAccess } from "@/lib/services/access";
import { logActivity, notify } from "@/lib/services/activity";
import { isValidKey } from "@/lib/dates";
import { REQUEST_STATUS, REQUEST_TYPE } from "@/lib/labels";
import type { UserRole } from "@/types";
import { assert, errorMessage, optionalUuid, str, strOrNull, uuid, type ActionState } from "./_shared";

/* ───────────── Destinatarios ───────────── */

async function usersWithRole(roles: UserRole[]) {
  const rows = await db
    .select({ id: userRoles.userId })
    .from(userRoles)
    .innerJoin(users, eq(users.id, userRoles.userId))
    .where(and(inArray(userRoles.role, roles), eq(users.isActive, true)));
  return rows.map((r) => r.id);
}

async function leadsOf(areaId: string) {
  const rows = await db
    .select({ id: userRoles.userId })
    .from(userRoles)
    .innerJoin(users, eq(users.id, userRoles.userId))
    .where(and(eq(userRoles.areaId, areaId), inArray(userRoles.role, ["lider", "sublider"]), eq(users.isActive, true)));
  return rows.map((r) => r.id);
}

async function membersOf(areaId: string | null) {
  if (!areaId) {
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
        or(eq(userRoles.areaId, areaId), inArray(userRoles.role, ["admin", "presidencia", "vicepresidencia", "chief_of_staff"]))
      )
    );
  return rows.map((r) => r.id);
}

/* ───────────── Solicitudes ───────────── */

const requestSchema = z.object({
  title: z.string().min(3, "Escribe un título.").max(200),
  type: z.enum(["apoyo", "difusion", "colaboracion", "aprobacion", "otro"]),
  fromAreaId: optionalUuid,
  target: z.string().min(1, "Elige a quién va dirigida."),
});

export async function createRequest(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let id: string;
  try {
    const user = await actionUser();
    const data = requestSchema.parse({
      title: str(fd, "title"),
      type: str(fd, "type"),
      fromAreaId: str(fd, "fromAreaId"),
      target: str(fd, "target"),
    });
    if (data.fromAreaId) assert(user.isDirectiva || user.areaIds.includes(data.fromAreaId), "Solo puedes enviar desde tus áreas.");

    let toAreaId: string | null = null;
    let toRole: "presidencia" | "vicepresidencia" | null = null;
    if (data.target === "role:presidencia" || data.target === "role:vicepresidencia") {
      toRole = data.target.slice(5) as "presidencia" | "vicepresidencia";
    } else {
      assert(data.type !== "aprobacion", "Las propuestas para aprobación van a Presidencia o Vicepresidencia.");
      toAreaId = uuid.parse(data.target.replace(/^area:/, ""));
      assert(toAreaId !== data.fromAreaId, "Elige un área distinta a la tuya.");
    }
    const due = str(fd, "dueDate");

    const [r] = await db
      .insert(requests)
      .values({
        title: data.title,
        type: data.type,
        description: strOrNull(fd, "description"),
        fromAreaId: data.fromAreaId,
        toAreaId,
        toRole,
        dueDate: isValidKey(due) ? due : null,
        createdBy: user.id,
      })
      .returning({ id: requests.id });
    id = r.id;

    // Destinatarios + líderes/sublíderes del área que la envía (para que estén al tanto)
    const recipients = [
      ...(toRole ? await usersWithRole([toRole]) : await leadsOf(toAreaId!)),
      ...(data.fromAreaId ? await leadsOf(data.fromAreaId) : []),
    ];
    await notify(
      recipients,
      {
        type: "request",
        title: `${toRole ? "Nueva propuesta para aprobación" : `Nueva solicitud de ${REQUEST_TYPE[data.type].toLowerCase()}`}: ${data.title}`,
        body: `Enviada por ${user.fullName}`,
        link: `/solicitudes/${id}`,
      },
      user.id
    );
    await logActivity({
      userId: user.id,
      action: "created",
      entityType: "request",
      entityId: id,
      summary: `envió la solicitud “${data.title}”${toRole ? ` a ${ROLE_LABELS[toRole]}` : ""}`,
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
    const content = strOrNull(fd, "content");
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
      content,
      statusChange: changed ? status : null,
    });
    if (changed) {
      const decided = status === "aprobada" || status === "rechazada";
      await db
        .update(requests)
        .set({
          status,
          updatedAt: new Date(),
          ...(decided ? { decidedBy: user.id, decidedAt: new Date(), decisionNote: content } : {}),
        })
        .where(eq(requests.id, id));
    } else {
      await db.update(requests).set({ updatedAt: new Date() }).where(eq(requests.id, id));
    }

    const interested = [
      r.createdBy,
      ...(r.toAreaId ? await leadsOf(r.toAreaId) : []),
      ...(r.fromAreaId ? await leadsOf(r.fromAreaId) : []),
      ...(r.toRole ? await usersWithRole([r.toRole]) : []),
    ];
    await notify(
      interested,
      {
        type: "request",
        title: changed ? `“${r.title}”: ${REQUEST_STATUS[status!].label}` : `${user.fullName} comentó en “${r.title}”`,
        body: content?.slice(0, 140),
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
      areaId: r.toAreaId ?? r.fromAreaId,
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

export async function saveAnnouncement(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await actionUser();
    assert(can(user, "announce"), "No tienes permiso para publicar comunicados.");
    const id = str(fd, "id") || null;
    const title = z.string().min(3, "Escribe un título.").max(200).parse(str(fd, "title"));
    const body = z.string().min(3, "Escribe el contenido.").max(20000).parse(str(fd, "body"));
    const areaId = optionalUuid.parse(str(fd, "areaId"));
    const pinned = fd.get("pinned") === "on";

    if (id) {
      const access = await announcementAccess(user, id);
      assert(access?.canEdit);
      await db.update(announcements).set({ title, body, areaId, pinned, updatedAt: new Date() }).where(eq(announcements.id, id));
    } else {
      const [a] = await db
        .insert(announcements)
        .values({ title, body, areaId, pinned, createdBy: user.id })
        .returning({ id: announcements.id });
      await notify(
        await membersOf(areaId),
        { type: "announcement", title: `Nuevo comunicado: ${title}`, body: body.slice(0, 140), link: `/comunicados#${a.id}` },
        user.id
      );
      await logActivity({
        userId: user.id,
        action: "created",
        entityType: "announcement",
        entityId: a.id,
        summary: `publicó el comunicado “${title}”`,
        areaId,
      });
    }
    revalidatePath("/comunicados");
    revalidatePath("/");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo publicar el comunicado.") };
  }
}

export async function deleteAnnouncement(id: string): Promise<ActionState> {
  try {
    const user = await actionUser();
    const access = await announcementAccess(user, uuid.parse(id));
    assert(access?.canEdit);
    await db.delete(attachments).where(and(eq(attachments.entityType, "announcement"), eq(attachments.entityId, id)));
    await db.delete(announcements).where(eq(announcements.id, id));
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
