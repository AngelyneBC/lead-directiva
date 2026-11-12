import { and, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { userRoles } from "@/db/schema";
import {
  activityLog,
  announcementComments,
  announcementPollOptions,
  announcementPollVotes,
  announcementPolls,
  announcementReactions,
  announcements,
  areas,
  attachments,
  notifications,
  users,
} from "@/db/schema";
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
        links: announcements.links,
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
                // Comunicados a un rol (ej. "líderes y sublíderes"): llegan a quien tiene ese rol
                sql`${announcements.roles}::text[] && array[${sql.join(
                  [...new Set(user.roles.map((r) => r.role as string)), "_"].map((r) => sql`${r}`),
                  sql`, `
                )}]::text[]`,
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

  // Etiqueta junto al nombre del autor: su cargo en Directiva Superior (Presidencia, Vicepresidencia, Chief of Staff)
  // o, si es líder o sublíder, el nombre de su equipo
  const authorIds = [...new Set(visible.map((a) => a.createdBy).filter((x): x is string => !!x))];
  const authorRoles = authorIds.length
    ? await db
        .select({ userId: userRoles.userId, role: userRoles.role, areaId: userRoles.areaId })
        .from(userRoles)
        .where(and(inArray(userRoles.userId, authorIds), inArray(userRoles.role, ["presidencia", "vicepresidencia", "chief_of_staff", "lider", "sublider"])))
    : [];
  const DS_TAG = { presidencia: "Presidencia", vicepresidencia: "Vicepresidencia", chief_of_staff: "Chief of Staff" } as Record<string, string>;
  const authorTag = (userId: string | null): { label: string; directiva: boolean } | null => {
    if (!userId) return null;
    const mine = authorRoles.filter((r) => r.userId === userId);
    const ds = ["presidencia", "vicepresidencia", "chief_of_staff"].find((d) => mine.some((r) => r.role === d));
    if (ds) return { label: DS_TAG[ds], directiva: true };
    const teams = [...new Set(mine.filter((r) => r.areaId).map((r) => lookup.get(r.areaId!)?.name).filter(Boolean))];
    return teams.length ? { label: teams.join(" · "), directiva: false } : null;
  };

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
          parentId: announcementComments.parentId,
          replyToId: announcementComments.replyToId,
          authorName: users.fullName,
        })
        .from(announcementComments)
        .leftJoin(users, eq(users.id, announcementComments.userId))
        .where(inArray(announcementComments.announcementId, visible.map((a) => a.id)))
        .orderBy(announcementComments.createdAt)
    : [];
  const commentsOf = new Map<string, typeof comments>();
  for (const c of comments) commentsOf.set(c.announcementId, [...(commentsOf.get(c.announcementId) ?? []), c]);
  const commentAuthor = new Map(comments.map((c) => [c.id, c.authorName ?? "Alguien"]));

  // Encuestas, archivos adjuntos
  const ids = visible.map((a) => a.id);
  const [polls, files] = ids.length
    ? await Promise.all([
        db.select().from(announcementPolls).where(inArray(announcementPolls.announcementId, ids)),
        db
          .select({
            id: attachments.id,
            entityId: attachments.entityId,
            fileName: attachments.fileName,
            mimeType: attachments.mimeType,
            size: attachments.size,
            uploadedBy: attachments.uploadedBy,
            uploaderName: users.fullName,
          })
          .from(attachments)
          .leftJoin(users, eq(users.id, attachments.uploadedBy))
          .where(and(eq(attachments.entityType, "announcement"), inArray(attachments.entityId, ids)))
          .orderBy(attachments.createdAt),
      ])
    : [[], []];
  const pollIds = polls.map((p) => p.id);
  const [options, votes] = pollIds.length
    ? await Promise.all([
        db
          .select()
          .from(announcementPollOptions)
          .where(inArray(announcementPollOptions.pollId, pollIds))
          .orderBy(announcementPollOptions.sortOrder),
        db
          .select({
            pollId: announcementPollVotes.pollId,
            optionId: announcementPollVotes.optionId,
            userId: announcementPollVotes.userId,
            name: users.fullName,
          })
          .from(announcementPollVotes)
          .innerJoin(users, eq(users.id, announcementPollVotes.userId))
          .where(inArray(announcementPollVotes.pollId, pollIds))
          .orderBy(announcementPollVotes.createdAt),
      ])
    : [[], []];
  const pollOf = (announcementId: string) => {
    const p = polls.find((x) => x.announcementId === announcementId);
    if (!p) return null;
    const pv = votes.filter((v) => v.pollId === p.id);
    return {
      id: p.id,
      question: p.question,
      multiple: p.multiple,
      anonymous: p.anonymous,
      closed: p.closed,
      voters: new Set(pv.map((v) => v.userId)).size,
      myVotes: pv.filter((v) => v.userId === user.id).map((v) => v.optionId),
      options: options
        .filter((o) => o.pollId === p.id)
        .map((o) => {
          const ov = pv.filter((v) => v.optionId === o.id);
          // En encuestas anónimas nadie ve quién votó qué
          return { id: o.id, label: o.label, count: ov.length, names: p.anonymous ? [] : ov.map((v) => v.name) };
        }),
    };
  };

  return visible.map((a) => {
    const aud = announcementAudience(a);
    const likers = likesOf.get(a.id) ?? [];
    return {
      ...a,
      authorTag: authorTag(a.createdBy),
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
        parentId: c.parentId,
        // A quién responde (solo si responde a otra respuesta del hilo)
        replyToName: c.replyToId && c.replyToId !== c.parentId ? (commentAuthor.get(c.replyToId) ?? null) : null,
        // Solo quien lo escribió lo edita; lo borra quien lo escribió o la directiva (y el admin)
        canEdit: c.userId === user.id,
        canDelete: c.userId === user.id || user.isDirectiva,
      })),
      poll: pollOf(a.id),
      files: files
        .filter((f) => f.entityId === a.id)
        .map((f) => ({
          id: f.id,
          fileName: f.fileName,
          mimeType: f.mimeType,
          size: f.size,
          uploaderName: f.uploaderName,
          // Un archivo solo lo borra quien lo subió, o el admin
          canDelete: f.uploadedBy === user.id || user.isAdmin,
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
