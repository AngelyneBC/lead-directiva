import { and, eq, gte, inArray, isNotNull, lte, notInArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  activityLog,
  eventParticipants,
  eventReminders,
  events,
  notifications,
  taskAssignees,
  tasks,
} from "@/db/schema";
import { addDays, formatDateTime, todayKey } from "@/lib/dates";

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
    await db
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
      .onConflictDoNothing();
  } catch (e) {
    console.error("notify", e);
  }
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

  const dueTasks = await db
    .select({ id: tasks.id, title: tasks.title, dueDate: tasks.dueDate })
    .from(tasks)
    .innerJoin(taskAssignees, eq(taskAssignees.taskId, tasks.id))
    .where(
      and(
        eq(taskAssignees.userId, userId),
        isNotNull(tasks.dueDate),
        lte(tasks.dueDate, tomorrow),
        notInArray(tasks.status, ["completado", "cancelado"])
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
}

export async function unreadCount(userId: string) {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), sql`${notifications.readAt} is null`));
  return r?.n ?? 0;
}

