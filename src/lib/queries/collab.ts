import { and, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { activityLog, announcements, areas, notifications, users } from "@/db/schema";
import { can, canViewAnnouncement, isOnlyMember, type SessionUser } from "@/lib/auth/permissions";

export async function getAnnouncements(user: SessionUser, opts: { limit?: number; q?: string } = {}) {
  const rows = await db
    .select({
      id: announcements.id,
      title: announcements.title,
      body: announcements.body,
      areaId: announcements.areaId,
      pinned: announcements.pinned,
      createdAt: announcements.createdAt,
      createdBy: announcements.createdBy,
      areaName: areas.name,
      areaColor: areas.color,
      authorName: users.fullName,
      authorAvatar: users.avatarUrl,
    })
    .from(announcements)
    .leftJoin(areas, eq(areas.id, announcements.areaId))
    .leftJoin(users, eq(users.id, announcements.createdBy))
    .where(
      and(
        opts.q ? or(ilike(announcements.title, `%${opts.q}%`), ilike(announcements.body, `%${opts.q}%`)) : undefined,
        // Mismo criterio que canViewAnnouncement, pero en SQL para que el límite no esconda comunicados visibles
        user.isDirectiva
          ? undefined
          : user.areaIds.length
            ? or(isNull(announcements.areaId), inArray(announcements.areaId, user.areaIds))
            : isNull(announcements.areaId)
      )
    )
    .orderBy(desc(announcements.pinned), desc(announcements.createdAt))
    .limit(opts.limit ?? 50);
  return rows
    .filter((a) => canViewAnnouncement(user, a))
    .map((a) => ({ ...a, canEdit: user.isAdmin || (a.createdBy === user.id && can(user, "announce")) }));
}

export async function getNotifications(userId: string, limit = 100) {
  return db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
}

/** Historial visible: la directiva ve todo; el resto, sus áreas y sus propias acciones */
export async function getActivity(
  user: SessionUser,
  opts: { areaId?: string; entityType?: string; limit?: number; onlyMyAreas?: boolean } = {}
) {
  const where: SQL[] = [];
  const seeAll = can(user, "view_all_activity") && !opts.onlyMyAreas;
  if (!seeAll) {
    // Una voluntaria: solo lo que hizo ella y lo que pasa en sus tareas y eventos
    const mine = isOnlyMember(user)
      ? sql`(${activityLog.userId} = ${user.id}
          or (${activityLog.entityType} = 'task' and ${activityLog.entityId} in (select task_id from task_assignees where user_id = ${user.id}))
          or (${activityLog.entityType} = 'event' and ${activityLog.entityId} in (select event_id from event_participants where user_id = ${user.id})))`
      : user.areaIds.length
      ? sql`(${activityLog.userId} = ${user.id} or ${activityLog.areaId} in (${sql.join(
          user.areaIds.map((a) => sql`${a}`),
          sql`, `
        )}))`
      : sql`${activityLog.userId} = ${user.id}`;
    where.push(mine);
    // Nunca exponer títulos de tareas o eventos privados
    where.push(sql`(${activityLog.userId} = ${user.id} or not (
      (${activityLog.entityType} = 'task' and ${activityLog.entityId} in (select id from tasks where is_private))
      or (${activityLog.entityType} = 'event' and ${activityLog.entityId} in (
        select e.id from events e join calendars c on c.id = e.calendar_id
        where e.visibility <> 'publico' or c.type = 'private'))
    ))`);
  }
  if (opts.areaId) where.push(eq(activityLog.areaId, opts.areaId));
  if (opts.entityType) where.push(eq(activityLog.entityType, opts.entityType));

  return db
    .select({
      id: activityLog.id,
      action: activityLog.action,
      entityType: activityLog.entityType,
      entityId: activityLog.entityId,
      summary: activityLog.summary,
      createdAt: activityLog.createdAt,
      fullName: users.fullName,
      avatarUrl: users.avatarUrl,
      areaName: areas.name,
      areaColor: areas.color,
    })
    .from(activityLog)
    .leftJoin(users, eq(users.id, activityLog.userId))
    .leftJoin(areas, eq(areas.id, activityLog.areaId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(activityLog.createdAt))
    .limit(opts.limit ?? 100);
}

export function activityHref(entityType: string, entityId: string | null) {
  if (!entityId) return null;
  switch (entityType) {
    case "task":
      return `/tareas/${entityId}`;
    case "event":
      return `/calendario/eventos/${entityId}`;
    case "request":
      return `/solicitudes/${entityId}`;
    case "announcement":
      return `/comunicados#${entityId}`;
    default:
      return null;
  }
}
