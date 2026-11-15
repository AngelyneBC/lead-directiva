import { eq } from "drizzle-orm";
import { db } from "@/db";
import { announcements, eventAreas, eventParticipants, events, requests, taskAssignees, tasks } from "@/db/schema";
import {
  canEditEvent,
  canDeleteTask,
  isAssignedOnly,
  canManageTask,
  canCloseTask,
  canRespondRequest,
  canDeleteAnnouncement,
  canEditAnnouncement,
  canViewAnnouncement,
  canViewEvent,
  canViewRequest,
  canViewTask,
  canWorkOnTask,
  type SessionUser,
} from "@/lib/auth/permissions";
import { getCalendarsForUser } from "@/lib/queries/common";

export async function taskAccess(user: SessionUser, id: string) {
  const [task] = await db.select().from(tasks).where(eq(tasks.id, id)).limit(1);
  if (!task) return null;
  const assigneeIds = (
    await db.select({ id: taskAssignees.userId }).from(taskAssignees).where(eq(taskAssignees.taskId, id))
  ).map((a) => a.id);
  return {
    task,
    assigneeIds,
    canView: canViewTask(user, task, assigneeIds),
    canWork: canWorkOnTask(user, task, assigneeIds),
    canManage: canManageTask(user, task, assigneeIds),
    canClose: canCloseTask(user, task, assigneeIds),
    canDelete: canDeleteTask(user, task, assigneeIds),
    /** Duplicar: no si solo está asignada */
    canDuplicate: !task.parentTaskId && !isAssignedOnly(user, task, assigneeIds),
  };
}

export async function eventAccess(user: SessionUser, id: string) {
  const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);
  if (!event) return null;
  const cals = await getCalendarsForUser(user);
  const cal = cals.find((c) => c.id === event.calendarId);
  const level = cal?.level ?? "none";
  const [areaRows, people] = await Promise.all([
    db.select({ id: eventAreas.areaId }).from(eventAreas).where(eq(eventAreas.eventId, id)),
    db
      .select({ userId: eventParticipants.userId, role: eventParticipants.role })
      .from(eventParticipants)
      .where(eq(eventParticipants.eventId, id)),
  ]);
  const areaIds = areaRows.map((a) => a.id);
  if (cal?.areaId) areaIds.push(cal.areaId);
  const participantIds = people.map((p) => p.userId);
  const isResponsible = people.some((p) => p.userId === user.id && p.role === "responsible");
  const canView = canViewEvent(user, event, level, areaIds, participantIds);
  const canEdit = canView && canEditEvent(user, event, level);
  return {
    event,
    participantIds,
    canView,
    canEdit,
    /** Registrar asistencia: editores del calendario y responsables del evento */
    canTakeAttendance: canEdit || (canView && isResponsible),
  };
}

export async function requestAccess(user: SessionUser, id: string) {
  const [request] = await db.select().from(requests).where(eq(requests.id, id)).limit(1);
  if (!request) return null;
  return {
    request,
    canView: canViewRequest(user, request),
    canRespond: canRespondRequest(user, request),
  };
}

export async function announcementAccess(user: SessionUser, id: string) {
  const [a] = await db.select().from(announcements).where(eq(announcements.id, id)).limit(1);
  if (!a) return null;
  return {
    announcement: a,
    canView: canViewAnnouncement(user, a),
    canEdit: canEditAnnouncement(user, a),
    canDelete: canDeleteAnnouncement(user, a),
  };
}

/** Permisos sobre los adjuntos de una entidad */
export async function attachmentAccess(user: SessionUser, entityType: string, entityId: string) {
  switch (entityType) {
    case "task": {
      const a = await taskAccess(user, entityId);
      return { canView: !!a?.canView, canUpload: !!a?.canWork };
    }
    case "event": {
      const a = await eventAccess(user, entityId);
      return { canView: !!a?.canView, canUpload: !!a?.canEdit || !!a?.canTakeAttendance };
    }
    case "request": {
      const a = await requestAccess(user, entityId);
      return { canView: !!a?.canView, canUpload: !!a?.canView };
    }
    case "announcement": {
      const a = await announcementAccess(user, entityId);
      return { canView: !!a?.canView, canUpload: !!a?.canEdit };
    }
    default:
      return { canView: false, canUpload: false };
  }
}
