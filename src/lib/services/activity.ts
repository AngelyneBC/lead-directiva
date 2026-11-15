import { after } from "next/server";
import { and, eq, gt, gte, inArray, isNotNull, isNull, lte, notInArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLog,
  eventParticipants,
  eventReminders,
  events,
  notifications,
  requests,
  taskAssignees,
  tasks,
  userRoles,
  users,
} from "@/db/schema";
import { emailEnabled, sendEmail } from "@/lib/services/email";
import { emailColumns, readEmail } from "@/lib/auth/email-crypto";
import { addDays, formatDateTime, formatKey, todayKey } from "@/lib/dates";
import { buildSessionUser, canRespondRequest } from "@/lib/auth/permissions";

/* ───────────── Historial ───────────── */

export async function logActivity(entry: {
  userId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary: string;
  areaId?: string | null;
}) {
  try {
    await db.insert(activityLog).values({
      userId: entry.userId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      summary: entry.summary,
      areaId: entry.areaId ?? null,
    });
  } catch (e) {
    console.error("logActivity", e);
  }
}

/* ───────────── Notificaciones ───────────── */

export async function notify(
  userIds: (string | null | undefined)[],
  n: { type: string; title: string; body?: string | null; link?: string | null; dedupe?: string },
  exceptUserId?: string
) {
  const ids = [...new Set(userIds.filter((x): x is string => !!x && x !== exceptUserId))];
  if (ids.length === 0) return;
  try {
    const inserted = await db
      .insert(notifications)
      .values(
        ids.map((userId) => ({
          userId,
          type: n.type,
          title: n.title,
          body: n.body ?? null,
          link: n.link ?? null,
          dedupeKey: n.dedupe ? `${n.dedupe}:${userId}` : null,
        }))
      )
      .onConflictDoNothing()
      .returning({ id: notifications.id });
    if (inserted.length && emailEnabled()) {
      const send = () => deliverEmails(inserted.map((r) => r.id));
      try {
        after(send); // después de responder, para no demorar la acción
      } catch {
        await send(); // fuera de una petición (cron, scripts)
      }
    }
  } catch (e) {
    console.error("notify", e);
  }
}

/** Envía por correo las notificaciones indicadas (o todas las pendientes de los últimos 3 días) */
export async function deliverEmails(ids?: string[]) {
  if (!emailEnabled()) return 0;
  const rows = await db
    .select({
      id: notifications.id,
      title: notifications.title,
      body: notifications.body,
      link: notifications.link,
      ...emailColumns,
    })
    .from(notifications)
    .innerJoin(users, eq(users.id, notifications.userId))
    .where(
      and(
        isNull(notifications.emailedAt),
        eq(users.isActive, true),
        ids ? inArray(notifications.id, ids) : gt(notifications.createdAt, new Date(Date.now() - 3 * 86400000))
      )
    )
    .limit(200);
  let sent = 0;
  for (const r of rows) {
    try {
      const to = readEmail(r);
      if (to && (await sendEmail(to, r)).ok) {
        await db.update(notifications).set({ emailedAt: new Date() }).where(eq(notifications.id, r.id));
        sent++;
      }
    } catch (e) {
      console.error("deliverEmails", e);
    }
  }
  return sent;
}

/** Alta directiva (Presidencia, Vicepresidencia y Chief of Staff) activa: recibe avisos de la bitácora */
export async function directivaIds() {
  const rows = await db
    .select({ id: userRoles.userId })
    .from(userRoles)
    .innerJoin(users, eq(users.id, userRoles.userId))
    .where(and(inArray(userRoles.role, ["presidencia", "vicepresidencia", "chief_of_staff"]), eq(users.isActive, true)));
  return [...new Set(rows.map((r) => r.id))];
}

/**
 * Genera las alertas automáticas de un usuario (sin necesitar un cron):
 *  - tareas que vencen hoy/mañana o ya vencidas
 *  - recordatorios de eventos en los que participa
 * Es idempotente gracias a dedupeKey. Se llama al cargar la app y desde /api/cron/reminders.
 */
export async function syncAlertsForUser(userId: string) {
  const today = todayKey();
  const tomorrow = addDays(today, 1);
  // Vencidas de hace más de una semana ya avisaron: no se recrean si el admin limpió las notificaciones
  const weekAgo = addDays(today, -7);

  const dueTasks = await db
    .select({ id: tasks.id, title: tasks.title, dueDate: tasks.dueDate })
    .from(tasks)
    .innerJoin(taskAssignees, eq(taskAssignees.taskId, tasks.id))
    .where(
      and(
        eq(taskAssignees.userId, userId),
        isNotNull(tasks.dueDate),
        gte(tasks.dueDate, weekAgo),
        lte(tasks.dueDate, tomorrow),
        notInArray(tasks.status, ["completado", "cancelado", "en_revision"])
      )
    );

  for (const t of dueTasks) {
    const overdue = t.dueDate! < today;
    await notify([userId], {
      type: overdue ? "task_overdue" : "task_due",
      title: overdue ? `Tarea vencida: ${t.title}` : `${t.dueDate === today ? "Vence hoy" : "Vence mañana"}: ${t.title}`,
      link: `/tareas/${t.id}`,
      dedupe: `${overdue ? "overdue" : "due"}:${t.id}:${t.dueDate}`,
    });
  }

  const now = new Date();
  const horizon = new Date(now.getTime() + 8 * 86400000);
  const upcoming = await db
    .select({
      id: events.id,
      title: events.title,
      startAt: events.startAt,
      minutesBefore: eventReminders.minutesBefore,
    })
    .from(events)
    .innerJoin(eventReminders, eq(eventReminders.eventId, events.id))
    .where(
      and(
        gte(events.startAt, now),
        lte(events.startAt, horizon),
        or(
          eq(events.createdBy, userId),
          inArray(
            events.id,
            db.select({ id: eventParticipants.eventId }).from(eventParticipants).where(eq(eventParticipants.userId, userId))
          )
        )
      )
    );

  for (const e of upcoming) {
    const fireAt = e.startAt.getTime() - e.minutesBefore * 60000;
    if (fireAt > now.getTime()) continue;
    await notify([userId], {
      type: "reminder",
      title: `Recordatorio: ${e.title}`,
      body: `Empieza ${formatDateTime(e.startAt)}`,
      link: `/calendario/eventos/${e.id}`,
      dedupe: `rem:${e.id}:${e.minutesBefore}:${e.startAt.getTime()}`,
    });
  }

  // Solicitudes abiertas: recordar a quien debe responder y a quien la envió
  const openReqs = await db
    .select()
    .from(requests)
    .where(inArray(requests.status, ["pendiente", "en_proceso"]));
  if (openReqs.length) {
    const roles = await db.select({ role: userRoles.role, areaId: userRoles.areaId }).from(userRoles).where(eq(userRoles.userId, userId));
    const me = buildSessionUser({ id: userId, email: "", fullName: "", title: null, avatarUrl: null }, roles, []);
    for (const r of openReqs) {
      const responder = canRespondRequest(me, r) && r.createdBy !== userId && !me.isAdmin;
      const creator = r.createdBy === userId;
      if (!responder && !creator) continue;
      const link = `/solicitudes/${r.id}`;
      const ageDays = Math.floor((now.getTime() - r.updatedAt.getTime()) / 86400000);
      if (r.dueDate && r.dueDate < weekAgo) continue;
      if (r.dueDate && r.dueDate <= tomorrow) {
        const overdue = r.dueDate < today;
        await notify([userId], {
          type: "request",
          title: `${overdue ? "Solicitud vencida" : r.dueDate === today ? "Solicitud para hoy" : "Solicitud para mañana"}: ${r.title}`,
          body: `${responder ? "Te toca responder." : "Aún no tiene respuesta."} Fecha: ${formatKey(r.dueDate, { day: "numeric", month: "long" })}`,
          link,
          dedupe: `req-due:${r.id}:${r.dueDate}:${overdue ? "late" : r.dueDate === today ? "today" : "tomorrow"}`,
        });
      } else if (responder && r.status === "pendiente" && ageDays >= 3) {
        // Sin fecha: recordatorio a los 3 días sin movimiento y luego cada semana
        const week = Math.floor((ageDays - 3) / 7);
        await notify([userId], {
          type: "request",
          title: `Solicitud pendiente de respuesta: ${r.title}`,
          body: `Lleva ${ageDays} días sin movimiento.`,
          link,
          dedupe: `req-idle:${r.id}:${week}:${r.updatedAt.getTime()}`,
        });
      }
    }
  }
}

export async function unreadCount(userId: string) {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), sql`${notifications.readAt} is null`));
  return r?.n ?? 0;
}

