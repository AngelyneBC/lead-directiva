import { and, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { activityLog, announcementComments, announcementReactions, announcements, areas, notifications, users } from "@/db/schema";
import {
  announcementAudience,
  can,
  canChangeAnnouncementAudience,
  canDeleteAnnouncement,
  canEditAnnouncement,
  canViewAnnouncement,
  isOnlyMember,
  type SessionUser,
} from "@/lib/auth/permissions";
import { getAreaLookup, recipientLabels } from "@/lib/queries/common";

export async function getAnnouncements(user: SessionUser, opts: { limit?: number; q?: string } = {}) {
  const inList = (ids: string[]) => sql`array[${sql.join(ids.map((id) => sql`${id}`), sql`, `)}]::uuid[]`;
  const [rows, lookup] = await Promise.all([
    db
      .select({
        id: announcements.id,
        title: announcements.title,
        body: announcements.body,
        areaId: announcements.areaId,
        areaIds: announcements.areaIds,
        roles: announcements.roles,
        pinned: announcements.pinned,
        createdAt: announcements.createdAt,
        updatedAt: announcements.updatedAt,
        createdBy: announcements.createdBy,
        authorName: users.fullName,
        authorAvatar: users.avatarUrl,
      })
      .from(announcements)
      .leftJoin(users, eq(users.id, announcements.createdBy))
      .where(
        and(
          opts.q ? or(ilike(announcements.title, `%${opts.q}%`), ilike(announcements.body, `%${opts.q}%`)) : undefined,
          // Mismo criterio que canViewAnnouncement, pero en SQL para que el límite no esconda comunicados visibles.
          // Los roles que se pueden elegir son de la directiva, que ya ve todo.
          user.isDirectiva
            ? undefined
            : or(
                and(
                  isNull(announcements.areaId),
                  sql`cardinality(${announcements.areaIds}) = 0`,
                  sql`cardinality(${announcements.roles}) = 0`
                ),
                eq(announcements.createdBy, user.id),
                ...(user.areaIds.length
                  ? [inArray(announcements.areaId, user.areaIds), sql`${announcements.areaIds} && ${inList(user.areaIds)}`]
                  : [])
              )
        )
      )
      .orderBy(desc(announcements.pinned), desc(announcements.createdAt))
      .limit(opts.limit ?? 50),
    getAreaLookup(),
  ]);
  const visible = rows.filter((a) => canViewAnnouncement(user, a));

  // "Me gusta": quiénes (en orden de llegada)
  const likes = visible.length
    ? await db
        .select({ announcementId: announcementReactions.announcementId, userId: users.id, name: users.fullName })
        .from(announcementReactions)
        .innerJoin(users, eq(users.id, announcementReactions.userId))
        .where(inArray(announcementReactions.announcementId, visible.map((a) => a.id)))
        .orderBy(announcementReactions.createdAt)
    : [];
  const likesOf = new Map<string, { userId: string; name: string }[]>();
  for (const l of likes) likesOf.set(l.announcementId, [...(likesOf.get(l.announcementId) ?? []), l]);

  // Comentarios, del más antiguo al más nuevo
  const comments = visible.length
    ? await db
        .select({
          id: announcementComments.id,
          announcementId: announcementComments.announcementId,
          userId: announcementComments.userId,
          content: announcementComments.content,
          createdAt: announcementComments.createdAt,
          updatedAt: announcementComments.updatedAt,
          authorName: users.fullName,
        })
        .from(announcementComments)
        .leftJoin(users, eq(users.id, announcementComments.userId))
        .where(inArray(announcementComments.announcementId, visible.map((a) => a.id)))
        .orderBy(announcementComments.createdAt)
    : [];
  const commentsOf = new Map<string, typeof comments>();
  for (const c of comments) commentsOf.set(c.announcementId, [...(commentsOf.get(c.announcementId) ?? []), c]);

  return visible.map((a) => {
    const aud = announcementAudience(a);
    const likers = likesOf.get(a.id) ?? [];
    return {
      ...a,
      likers: likers.map((l) => l.name),
      likedByMe: likers.some((l) => l.userId === user.id),
      // Se guardó una edición después de publicarlo (margen de 1 s)
      edited: a.updatedAt.getTime() - a.createdAt.getTime() > 1000,
      comments: (commentsOf.get(a.id) ?? []).map((c) => ({
        id: c.id,
        authorName: c.authorName ?? "Alguien",
        content: c.content,
        createdAt: c.createdAt,
        editedAt: c.updatedAt,
        // Solo quien lo escribió lo edita; lo borra quien lo escribió o la directiva (y el admin)
        canEdit: c.userId === user.id,
        canDelete: c.userId === user.id || user.isDirectiva,
      })),
      areaIds: aud.areaIds,
      roles: aud.roles,
      audience: recipientLabels(lookup, aud.areaIds, aud.roles),
      canEdit: canEditAnnouncement(user, a),
      canDelete: canDeleteAnnouncement(user, a),
      canChangeAudience: canChangeAnnouncementAudience(user, a),
    };
  });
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
