"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { attachments, notifications, subareas, taskAssignees, taskComments, tasks } from "@/db/schema";
import { actionUser } from "@/lib/auth/session";
import { canCreateTaskIn } from "@/lib/auth/permissions";
import { taskAccess } from "@/lib/services/access";
import { getActiveUsers, teamFor } from "@/lib/queries/common";
import { logActivity, notify } from "@/lib/services/activity";
import { isValidKey } from "@/lib/dates";
import { TASK_STATUS } from "@/lib/labels";
import { assert, errorMessage, optionalUuid, str, strOrNull, uuid, uuidList, type ActionState } from "./_shared";

const statusSchema = z.enum(["pendiente", "en_proceso", "en_revision", "completado", "cancelado"]);
const prioritySchema = z.enum(["baja", "media", "alta", "urgente"]);

const taskSchema = z.object({
  title: z.string().min(2, "El título es obligatorio.").max(200),
  status: statusSchema,
  priority: prioritySchema,
  areaId: optionalUuid,
  parentTaskId: optionalUuid,
});

function revalidateTasks(id?: string | null) {
  revalidatePath("/tareas");
  revalidatePath("/");
  if (id) revalidatePath(`/tareas/${id}`);
}

export async function saveTask(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let id = str(fd, "id") || null;
  try {
    const user = await actionUser();
    const data = taskSchema.parse({
      title: str(fd, "title"),
      status: str(fd, "status") || "pendiente",
      priority: str(fd, "priority") || "media",
      areaId: str(fd, "areaId"),
      parentTaskId: str(fd, "parentTaskId"),
    });
    const dueRaw = str(fd, "dueDate");
    const dueDate = isValidKey(dueRaw) ? dueRaw : null;
    let assignees = uuidList(fd, "assignees");
    const isPrivate = fd.get("isPrivate") === "on";

    // Subárea: debe pertenecer al área elegida
    let subareaId = optionalUuid.parse(str(fd, "subareaId"));
    if (subareaId) {
      const [sa] = await db.select({ areaId: subareas.areaId }).from(subareas).where(eq(subareas.id, subareaId)).limit(1);
      if (!sa || sa.areaId !== data.areaId) subareaId = null;
    }

    const values = {
      title: data.title,
      description: strOrNull(fd, "description"),
      status: data.status,
      priority: data.priority,
      areaId: data.areaId,
      subareaId,
      dueDate,
      isPrivate,
    };

    let previous: string[] = [];
    const isNew = !id;
    if (id) {
      const access = await taskAccess(user, id);
      assert(access?.canManage, "Solo quien creó la tarea, líderes del área o la directiva pueden editarla.");
      if (access.task.parentTaskId) {
        // Las subtareas heredan área y privacidad de la tarea principal
        values.areaId = access.task.areaId;
        values.subareaId = access.task.subareaId;
        values.isPrivate = access.task.isPrivate;
      } else if (data.areaId !== access.task.areaId) assert(canCreateTaskIn(user, data.areaId), "No puedes mover la tarea a esa área.");
      previous = access.assigneeIds;
      // Solo se puede asignar a gente del propio equipo (la directiva, a cualquiera)
      const allowedIds = new Set(teamFor(user, await getActiveUsers(), previous).map((u) => u.id));
      const outside = assignees.filter((a) => !allowedIds.has(a));
      assert(outside.length === 0, "Solo puedes asignar tareas a personas de tu equipo.");
      await db
        .update(tasks)
        .set({
          ...values,
          updatedAt: new Date(),
          completedAt:
            data.status === "completado" ? (access.task.completedAt ?? new Date()) : null,
        })
        .where(eq(tasks.id, id));
    } else {
      if (data.parentTaskId) {
        const parent = await taskAccess(user, data.parentTaskId);
        assert(parent?.canWork, "No puedes agregar subtareas aquí.");
        assert(!parent.task.parentTaskId, "Una subtarea no puede tener subtareas.");
        values.areaId = parent.task.areaId;
        values.subareaId = parent.task.subareaId;
        values.isPrivate = parent.task.isPrivate;
      } else {
        assert(canCreateTaskIn(user, data.areaId), "Solo puedes crear tareas en tus áreas.");
      }
      if (!data.areaId && !data.parentTaskId && assignees.length === 0) assignees = [user.id];
      // Solo se puede asignar a gente del propio equipo (la directiva, a cualquiera)
      const allowedIds = new Set(teamFor(user, await getActiveUsers(), previous).map((u) => u.id));
      const outside = assignees.filter((a) => !allowedIds.has(a));
      assert(outside.length === 0, "Solo puedes asignar tareas a personas de tu equipo.");
      const [created] = await db
        .insert(tasks)
        .values({
          ...values,
          parentTaskId: data.parentTaskId,
          createdBy: user.id,
          completedAt: data.status === "completado" ? new Date() : null,
        })
        .returning({ id: tasks.id });
      id = created.id;
    }
    const taskId = id!;

    await db.delete(taskAssignees).where(eq(taskAssignees.taskId, taskId));
    if (assignees.length) await db.insert(taskAssignees).values(assignees.map((userId) => ({ taskId, userId })));

    await notify(
      assignees.filter((a) => !previous.includes(a)),
      { type: "task_assigned", title: `Te asignaron: ${data.title}`, body: dueDate ? `Fecha límite: ${dueDate}` : null, link: `/tareas/${taskId}` },
      user.id
    );
    await logActivity({
      userId: user.id,
      action: isNew ? "created" : "updated",
      entityType: "task",
      entityId: taskId,
      summary: `${isNew ? "creó" : "editó"} la tarea “${data.title}”`,
      areaId: values.areaId,
    });
  } catch (e) {
    return { error: errorMessage(e, "No se pudo guardar la tarea.") };
  }
  revalidateTasks(id);
  const parent = str(fd, "parentTaskId");
  redirect(`/tareas/${parent && !str(fd, "id") ? parent : id}`);
}

export async function updateTaskStatus(id: string, status: string): Promise<ActionState> {
  try {
    const user = await actionUser();
    const s = statusSchema.parse(status);
    const access = await taskAccess(user, uuid.parse(id));
    assert(access?.canWork, "No puedes cambiar el estado de esta tarea.");
    if (access.task.status === s) return { ok: true };
    await db
      .update(tasks)
      .set({ status: s, updatedAt: new Date(), completedAt: s === "completado" ? new Date() : null })
      .where(eq(tasks.id, id));
    if (s === "en_revision" || s === "completado")
      await notify(
        [access.task.createdBy],
        { type: "task_status", title: `“${access.task.title}” pasó a ${TASK_STATUS[s].label}`, link: `/tareas/${id}` },
        user.id
      );
    await logActivity({
      userId: user.id,
      action: "status",
      entityType: "task",
      entityId: id,
      summary: `cambió “${access.task.title}” a ${TASK_STATUS[s].label}`,
      areaId: access.task.areaId,
    });
    revalidateTasks(id);
    if (access.task.parentTaskId) revalidatePath(`/tareas/${access.task.parentTaskId}`);
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo actualizar el estado.") };
  }
}

export async function addSubtask(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await actionUser();
    const parentId = uuid.parse(str(fd, "parentTaskId"));
    const title = z.string().min(2, "Escribe la subtarea.").max(200).parse(str(fd, "title"));
    const parent = await taskAccess(user, parentId);
    assert(parent?.canWork, "No puedes agregar subtareas aquí.");
    assert(!parent.task.parentTaskId, "Una subtarea no puede tener subtareas.");
    const [created] = await db
      .insert(tasks)
      .values({
        title,
        parentTaskId: parentId,
        areaId: parent.task.areaId,
        isPrivate: parent.task.isPrivate,
        createdBy: user.id,
      })
      .returning({ id: tasks.id });
    await logActivity({
      userId: user.id,
      action: "created",
      entityType: "task",
      entityId: parentId,
      summary: `agregó la subtarea “${title}”`,
      areaId: parent.task.areaId,
    });
    revalidateTasks(parentId);
    return { ok: true, message: created.id };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo agregar la subtarea.") };
  }
}

export async function addTaskComment(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await actionUser();
    const taskId = uuid.parse(str(fd, "taskId"));
    const content = z.string().min(1, "Escribe un comentario.").max(5000).parse(str(fd, "content"));
    const access = await taskAccess(user, taskId);
    assert(access?.canView);
    await db.insert(taskComments).values({ taskId, userId: user.id, content });
    await notify(
      [...access.assigneeIds, access.task.createdBy],
      { type: "task_comment", title: `${user.fullName} comentó en “${access.task.title}”`, body: content.slice(0, 140), link: `/tareas/${taskId}` },
      user.id
    );
    await logActivity({
      userId: user.id,
      action: "commented",
      entityType: "task",
      entityId: taskId,
      summary: `comentó en “${access.task.title}”`,
      areaId: access.task.areaId,
    });
    revalidatePath(`/tareas/${taskId}`);
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo publicar el comentario.") };
  }
}

export async function deleteTaskComment(commentId: string): Promise<ActionState> {
  try {
    const user = await actionUser();
    const [c] = await db.select().from(taskComments).where(eq(taskComments.id, uuid.parse(commentId))).limit(1);
    assert(c && (c.userId === user.id || user.isAdmin));
    await db.delete(taskComments).where(eq(taskComments.id, commentId));
    revalidatePath(`/tareas/${c.taskId}`);
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo eliminar el comentario.") };
  }
}

export async function deleteTask(id: string): Promise<ActionState> {
  let redirectTo = "/tareas";
  try {
    const user = await actionUser();
    const access = await taskAccess(user, uuid.parse(id));
    assert(access?.canManage, "No puedes eliminar esta tarea.");
    // Subtareas primero (no hay FK en cascada para parent_task_id). Los adjuntos no tienen FK: se borran a mano.
    const subIds = (await db.select({ id: tasks.id }).from(tasks).where(eq(tasks.parentTaskId, id))).map((t) => t.id);
    const allIds = [id, ...subIds];
    await db.delete(attachments).where(and(eq(attachments.entityType, "task"), inArray(attachments.entityId, allIds)));
    // Notificaciones que apuntaban a la tarea o sus subtareas (asignaciones, comentarios, vencimientos)
    await db.delete(notifications).where(inArray(notifications.link, allIds.map((t) => `/tareas/${t}`)));
    await db.delete(tasks).where(or(eq(tasks.parentTaskId, id), eq(tasks.id, id)));
    await logActivity({
      userId: user.id,
      action: "deleted",
      entityType: "task",
      entityId: access.task.parentTaskId ?? id,
      summary: `eliminó la tarea “${access.task.title}”`,
      areaId: access.task.areaId,
    });
    if (access.task.parentTaskId) redirectTo = `/tareas/${access.task.parentTaskId}`;
  } catch (e) {
    return { error: errorMessage(e, "No se pudo eliminar la tarea.") };
  }
  revalidateTasks();
  redirect(redirectTo);
}
