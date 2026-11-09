import { and, asc, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { activityLog, areas, attachments, subareas, taskAssignees, taskComments, tasks, users } from "@/db/schema";
import { canManageTask, canViewTask, canWorkOnTask, seesAllAreas, type SessionUser } from "@/lib/auth/permissions";
import type { TaskPriority, TaskStatus } from "@/types";

export type TaskListItem = {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  isPrivate: boolean;
  areaId: string | null;
  areaName: string | null;
  areaColor: string | null;
  subareaId: string | null;
  subareaName: string | null;
  createdBy: string | null;
  assignees: { id: string; fullName: string; avatarUrl: string | null }[];
  subtaskTotal: number;
  subtaskDone: number;
  commentCount: number;
  canWork: boolean;
};

export type TaskFilters = {
  areaId?: string;
  assigneeId?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  q?: string;
  includeClosed?: boolean;
  parentId?: string | null;
  /** Solo tareas de estas subáreas */
  subareaIds?: string[];
  limit?: number;
};

const PRIORITY_ORDER = sql`case ${tasks.priority} when 'urgente' then 0 when 'alta' then 1 when 'media' then 2 else 3 end`;

export async function getTasks(user: SessionUser, f: TaskFilters = {}): Promise<TaskListItem[]> {
  const where: SQL[] = [];
  if (f.parentId === undefined || f.parentId === null) where.push(isNull(tasks.parentTaskId));
  else where.push(eq(tasks.parentTaskId, f.parentId));
  // Mismo criterio que canViewTask: fuera de la directiva, solo sus tareas y las de las áreas que lidera
  if (!seesAllAreas(user))
    where.push(
      or(
        eq(tasks.createdBy, user.id),
        inArray(tasks.id, db.select({ id: taskAssignees.taskId }).from(taskAssignees).where(eq(taskAssignees.userId, user.id))),
        ...(user.leadAreaIds.length ? [inArray(tasks.areaId, user.leadAreaIds)] : [])
      )!
    );
  if (f.areaId) where.push(eq(tasks.areaId, f.areaId));
  if (f.subareaIds) {
    if (f.subareaIds.length === 0) return [];
    where.push(inArray(tasks.subareaId, f.subareaIds));
  }
  if (f.status) where.push(eq(tasks.status, f.status));
  else if (!f.includeClosed) where.push(sql`${tasks.status} not in ('completado','cancelado')`);
  if (f.priority) where.push(eq(tasks.priority, f.priority));
  if (f.q) where.push(or(ilike(tasks.title, `%${f.q}%`), ilike(tasks.description, `%${f.q}%`))!);
  if (f.assigneeId)
    where.push(
      inArray(
        tasks.id,
        db.select({ id: taskAssignees.taskId }).from(taskAssignees).where(eq(taskAssignees.userId, f.assigneeId))
      )
    );

  const rows = await db
    .select({
      id: tasks.id,
      title: tasks.title,
      status: tasks.status,
      priority: tasks.priority,
      dueDate: tasks.dueDate,
      isPrivate: tasks.isPrivate,
      areaId: tasks.areaId,
      areaName: areas.name,
      areaColor: areas.color,
      subareaId: tasks.subareaId,
      subareaName: subareas.name,
      createdBy: tasks.createdBy,
    })
    .from(tasks)
    .leftJoin(areas, eq(areas.id, tasks.areaId))
    .leftJoin(subareas, eq(subareas.id, tasks.subareaId))
    .where(and(...where))
    .orderBy(sql`${tasks.dueDate} asc nulls last`, PRIORITY_ORDER, desc(tasks.createdAt))
    .limit(f.limit ?? 300);

  return decorate(user, rows);
}

async function decorate(
  user: SessionUser,
  rows: Omit<TaskListItem, "assignees" | "subtaskTotal" | "subtaskDone" | "commentCount" | "canWork">[]
): Promise<TaskListItem[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [assignees, subs, comments] = await Promise.all([
    db
      .select({ taskId: taskAssignees.taskId, id: users.id, fullName: users.fullName, avatarUrl: users.avatarUrl })
      .from(taskAssignees)
      .innerJoin(users, eq(users.id, taskAssignees.userId))
      .where(inArray(taskAssignees.taskId, ids)),
    db
      .select({
        parentId: tasks.parentTaskId,
        total: sql<number>`count(*)::int`,
        done: sql<number>`count(*) filter (where ${tasks.status} = 'completado')::int`,
      })
      .from(tasks)
      .where(inArray(tasks.parentTaskId, ids))
      .groupBy(tasks.parentTaskId),
    db
      .select({ taskId: taskComments.taskId, n: sql<number>`count(*)::int` })
      .from(taskComments)
      .where(inArray(taskComments.taskId, ids))
      .groupBy(taskComments.taskId),
  ]);

  return rows
    .map((r) => {
      const a = assignees
        .filter((x) => x.taskId === r.id)
        .map((x) => ({ id: x.id, fullName: x.fullName, avatarUrl: x.avatarUrl }));
      const s = subs.find((x) => x.parentId === r.id);
      return {
        ...r,
        assignees: a,
        subtaskTotal: s?.total ?? 0,
        subtaskDone: s?.done ?? 0,
        commentCount: comments.find((c) => c.taskId === r.id)?.n ?? 0,
        canWork: canWorkOnTask(user, r, a.map((x) => x.id)),
      };
    })
    .filter((t) => canViewTask(user, t, t.assignees.map((x) => x.id)));
}

export async function getTaskDetail(user: SessionUser, id: string) {
  const [t] = await db
    .select({
      task: tasks,
      areaName: areas.name,
      areaColor: areas.color,
      subareaName: subareas.name,
      creatorName: users.fullName,
    })
    .from(tasks)
    .leftJoin(areas, eq(areas.id, tasks.areaId))
    .leftJoin(subareas, eq(subareas.id, tasks.subareaId))
    .leftJoin(users, eq(users.id, tasks.createdBy))
    .where(eq(tasks.id, id))
    .limit(1);
  if (!t) return null;

  const assignees = await db
    .select({ id: users.id, fullName: users.fullName, avatarUrl: users.avatarUrl, email: users.email })
    .from(taskAssignees)
    .innerJoin(users, eq(users.id, taskAssignees.userId))
    .where(eq(taskAssignees.taskId, id));
  const assigneeIds = assignees.map((a) => a.id);
  if (!canViewTask(user, t.task, assigneeIds)) return null;

  const [subtasks, comments, files, history, parent] = await Promise.all([
    getTasks(user, { parentId: id, includeClosed: true }),
    db
      .select({
        id: taskComments.id,
        content: taskComments.content,
        createdAt: taskComments.createdAt,
        userId: users.id,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
      })
      .from(taskComments)
      .innerJoin(users, eq(users.id, taskComments.userId))
      .where(eq(taskComments.taskId, id))
      .orderBy(asc(taskComments.createdAt)),
    getAttachments("task", id),
    db
      .select({ id: activityLog.id, summary: activityLog.summary, createdAt: activityLog.createdAt, fullName: users.fullName })
      .from(activityLog)
      .leftJoin(users, eq(users.id, activityLog.userId))
      .where(and(eq(activityLog.entityType, "task"), eq(activityLog.entityId, id)))
      .orderBy(desc(activityLog.createdAt))
      .limit(20),
    t.task.parentTaskId
      ? db.select({ id: tasks.id, title: tasks.title }).from(tasks).where(eq(tasks.id, t.task.parentTaskId)).limit(1)
      : Promise.resolve([]),
  ]);

  return {
    ...t.task,
    areaName: t.areaName,
    areaColor: t.areaColor,
    subareaName: t.subareaName,
    creatorName: t.creatorName,
    assignees,
    subtasks,
    comments,
    files,
    history,
    parent: parent[0] ?? null,
    canManage: canManageTask(user, t.task),
    canWork: canWorkOnTask(user, t.task, assigneeIds),
  };
}

export async function getAttachments(entityType: string, entityId: string) {
  return db
    .select({
      id: attachments.id,
      fileName: attachments.fileName,
      mimeType: attachments.mimeType,
      size: attachments.size,
      createdAt: attachments.createdAt,
      uploaderName: users.fullName,
    })
    .from(attachments)
    .leftJoin(users, eq(users.id, attachments.uploadedBy))
    .where(and(eq(attachments.entityType, entityType), eq(attachments.entityId, entityId)))
    .orderBy(desc(attachments.createdAt));
}
