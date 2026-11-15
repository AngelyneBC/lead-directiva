"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { attachments, notifications, subareas, taskAssignees, taskComments, tasks, userRoles, users } from "@/db/schema";
import { actionUser } from "@/lib/auth/session";
import { canCreateTaskIn } from "@/lib/auth/permissions";
import { taskAccess } from "@/lib/services/access";
import { getActiveUsers, teamFor } from "@/lib/queries/common";
import { logActivity, notify } from "@/lib/services/activity";
import { isValidKey } from "@/lib/dates";
import { TASK_STATUS } from "@/lib/labels";
import { flash } from "@/lib/flash";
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
      // Una tarea nueva no puede nacer en revisión, completada ni cancelada
      status: !id && data.status !== "en_proceso" ? ("pendiente" as const) : data.status,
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
      assert(access?.canManage, "Solo quien creó la tarea o los líderes de su área pueden editarla.");
      if (access.task.parentTaskId) {
        // Las subtareas heredan área y privacidad de la tarea principal
        values.areaId = access.task.areaId;
        values.subareaId = access.task.subareaId;
        values.isPrivate = access.task.isPrivate;
      } else if (data.areaId !== access.task.areaId) assert(canCreateTaskIn(user, data.areaId), "No puedes mover la tarea a esa área.");
      previous = access.assigneeIds;
      // Si te la asignaron, no puedes cerrarla desde el formulario: pasa a revisión
      if (!access.canClose && values.status === "completado" && access.task.status !== "completado") values.status = "en_revision";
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
            values.status === "completado" ? (access.task.completedAt ?? new Date()) : null,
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
          completedAt: null,
        })
        .returning({ id: tasks.id });
      id = created.id;
    }
    const taskId = id!;
    if (!isNew && (values.status === "completado" || values.status === "en_revision")) await closeSubtasks(await openSubtaskIds(taskId));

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
  await flash(str(fd, "id") ? "Cambios guardados ✓" : "Tarea creada ✓");
  const parent = str(fd, "parentTaskId");
  redirect(`/tareas/${parent && !str(fd, "id") ? parent : id}`);
}

/** Líderes y sublíderes activos de un área */
async function areaLeads(areaId: string | null) {
  if (!areaId) return [];
  const rows = await db
    .select({ id: userRoles.userId })
    .from(userRoles)
    .innerJoin(users, eq(users.id, userRoles.userId))
    .where(and(eq(userRoles.areaId, areaId), inArray(userRoles.role, ["lider", "sublider"]), eq(users.isActive, true)));
  return rows.map((r) => r.id);
}

/** Quienes aprueban una tarea en revisión: quien la creó y los líderes / sublíderes del área (menos los asignados) */
async function reviewers(task: { createdBy: string | null; areaId: string | null }, assigneeIds: string[]) {
  const leads = (await areaLeads(task.areaId)).filter((l) => !assigneeIds.includes(l));
  return [task.createdBy, ...leads];
}

/**
 * Cambiar el estado. Quien tiene la tarea asignada (y no la creó):
 *  - "Completado" la envía a "En revisión": la aprueba quien se la dio (o un líder del área).
 *    Mientras está en revisión puede desmarcarla (vuelve a "En proceso").
 *  - No puede reabrir una tarea ya cerrada; cancelarla, solo si además lidera el área.
 */
/** Subtareas sin terminar de una tarea */
async function openSubtaskIds(parentId: string) {
  return (
    await db
      .select({ id: tasks.id })
      .from(tasks)
      .where(and(eq(tasks.parentTaskId, parentId), sql`${tasks.status} not in ('completado','cancelado')`))
  ).map((r) => r.id);
}

/** Cierra las subtareas pendientes (al completar o aprobar la tarea principal) */
async function closeSubtasks(ids: string[]) {
  if (ids.length)
    await db.update(tasks).set({ status: "completado", completedAt: new Date(), updatedAt: new Date() }).where(inArray(tasks.id, ids));
}

export async function updateTaskStatus(
  id: string,
  status: string,
  opts: { closeSubtasks?: boolean } = {}
): Promise<ActionState> {
  try {
    const user = await actionUser();
    let s = statusSchema.parse(status);
    const access = await taskAccess(user, uuid.parse(id));
    assert(access?.canWork, "No puedes cambiar el estado de esta tarea.");
    if (!access.canClose) {
      // Si te la asignaron, el estado no lo eliges tú: solo la marcas como completada (pasa a revisión)
      // o la desmarcas mientras sigue en revisión. Lo demás lo decide quien la creó.
      const cur = access.task.status;
      assert(cur !== "completado" && cur !== "cancelado", "Esta tarea ya se cerró. Pide a quien te la asignó que la reabra.");
      if (s === "completado") s = "en_revision";
      const markDone = s === "en_revision";
      const unmark = cur === "en_revision" && (s === "en_proceso" || s === "pendiente");
      assert(markDone || unmark, "El estado lo decide quien te asignó la tarea. Tú solo márcala como completada cuando la termines.");
      if (unmark) s = "en_proceso";
    }
    if (access.task.status === s) return { ok: true, message: s };
    // No se da por terminada una tarea con subtareas abiertas, salvo que se pida cerrarlas también
    if (s === "completado" || s === "en_revision") {
      const open = await openSubtaskIds(id);
      if (open.length && !opts.closeSubtasks)
        return { error: `Tiene ${open.length} subtarea${open.length === 1 ? "" : "s"} sin terminar. Complétala${open.length === 1 ? "" : "s"} primero.` };
      await closeSubtasks(open);
    }
    await db
      .update(tasks)
      .set({ status: s, updatedAt: new Date(), completedAt: s === "completado" ? new Date() : null })
      .where(eq(tasks.id, id));
    if (s === "en_revision")
      // Aviso a quien asignó la tarea (y a los líderes del área) para que la apruebe
      await notify(
        await reviewers(access.task, access.assigneeIds),
        {
          type: "task_status",
          title: `${user.fullName} completó “${access.task.title}”`,
          body: "Revísala y márcala como completada para cerrarla (o devuélvela si falta algo).",
          link: `/tareas/${id}`,
        },
        user.id
      );
    else if (access.task.status === "en_revision" && !access.canClose) {
      // La persona asignada la desmarcó: se retira el aviso "por revisar" que aún no leyeron
      const ids = (await reviewers(access.task, access.assigneeIds)).filter((x): x is string => !!x && x !== user.id);
      if (ids.length)
        await db
          .delete(notifications)
          .where(
            and(
              eq(notifications.link, `/tareas/${id}`),
              eq(notifications.type, "task_status"),
              inArray(notifications.userId, ids),
              isNull(notifications.readAt)
            )
          );
    }
    else if (s === "completado")
      await notify(
        [access.task.createdBy, ...access.assigneeIds],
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
    return { ok: true, message: s };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo actualizar el estado.") };
  }
}

/**
 * Revisar una tarea "En revisión": aprobarla (Completado) o devolverla (En proceso) con un comentario.
 * Solo quien la creó o los líderes del área.
 */
export async function reviewTask(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await actionUser();
    const id = uuid.parse(str(fd, "taskId"));
    const approve = str(fd, "decision") === "approve";
    const note = str(fd, "note").slice(0, 2000);
    if (!approve && !note) return { error: "Escribe qué falta para devolverla." };
    await review(user, id, approve, note);
    revalidateTasks(id);
    return { ok: true, message: approve ? "approved" : "returned" };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo guardar la revisión.") };
  }
}

/** Aprobar varias tareas en revisión de una vez. Devuelve cuántas se aprobaron. */
export async function approveTasks(ids: string[]): Promise<ActionState> {
  try {
    const user = await actionUser();
    const list = z.array(uuid).min(1, "Elige al menos una tarea.").max(100).parse(ids);
    let done = 0;
    const failed: string[] = [];
    for (const id of list) {
      try {
        await review(user, id, true, "");
        done++;
      } catch (e) {
        failed.push(errorMessage(e, "error"));
      }
    }
    revalidateTasks();
    if (!done) return { error: failed[0] ?? "No se pudo aprobar." };
    return {
      ok: true,
      message: `${done} tarea${done === 1 ? "" : "s"} aprobada${done === 1 ? "" : "s"} ✓${failed.length ? ` (${failed.length} no se pudieron aprobar)` : ""}`,
    };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo aprobar.") };
  }
}

/** Aprueba (Completado) o devuelve (En proceso) una tarea en revisión */
async function review(user: Awaited<ReturnType<typeof actionUser>>, id: string, approve: boolean, note: string) {
  const access = await taskAccess(user, id);
  assert(access?.canClose, "Solo quien te asignó la tarea (o un líder del área) puede aprobarla.");
  assert(access.task.status === "en_revision", `“${access.task.title}” ya no está en revisión.`);
  const status = approve ? "completado" : "en_proceso";
  if (approve) await closeSubtasks(await openSubtaskIds(id));
  await db
    .update(tasks)
    .set({ status, updatedAt: new Date(), completedAt: approve ? new Date() : null })
    .where(eq(tasks.id, id));
  if (note) await db.insert(taskComments).values({ taskId: id, userId: user.id, content: note });
  await notify(
    access.assigneeIds,
    {
      type: "task_status",
      title: approve ? `Aprobada: “${access.task.title}”` : `Devuelta: “${access.task.title}”`,
      body: note ? note.slice(0, 140) : `${user.fullName} la marcó como completada. ¡Tarea cerrada!`,
      link: `/tareas/${id}`,
    },
    user.id
  );
  await logActivity({
    userId: user.id,
    action: "status",
    entityType: "task",
    entityId: id,
    summary: approve ? `aprobó “${access.task.title}”` : `devolvió “${access.task.title}” para corregir`,
    areaId: access.task.areaId,
  });
  if (access.task.parentTaskId) revalidatePath(`/tareas/${access.task.parentTaskId}`);
}

/** Personas que se pueden asignar a una tarea (su equipo) y las que ya están asignadas */
export async function getAssignOptions(taskId: string): Promise<{
  people?: { id: string; fullName: string; avatarUrl: string | null; title: string | null }[];
  selected?: string[];
  error?: string;
}> {
  try {
    const user = await actionUser();
    const access = await taskAccess(user, uuid.parse(taskId));
    assert(access?.canManage, "Solo quien creó la tarea o los líderes del área pueden asignarla.");
    const team = teamFor(user, await getActiveUsers(), access.assigneeIds);
    return {
      people: team.map((u) => ({ id: u.id, fullName: u.fullName, avatarUrl: u.avatarUrl, title: u.title })),
      selected: access.assigneeIds,
    };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo cargar el equipo.") };
  }
}

/** Asignar / reasignar desde la lista, sin abrir la edición completa */
export async function setTaskAssignees(taskId: string, userIds: string[]): Promise<ActionState> {
  try {
    const user = await actionUser();
    const id = uuid.parse(taskId);
    const ids = [...new Set(z.array(uuid).max(50).parse(userIds))];
    const access = await taskAccess(user, id);
    assert(access?.canManage, "Solo quien creó la tarea o los líderes del área pueden asignarla.");
    const allowed = new Set(teamFor(user, await getActiveUsers(), access.assigneeIds).map((u) => u.id));
    assert(ids.every((x) => allowed.has(x)), "Solo puedes asignar tareas a personas de tu equipo.");

    await db.delete(taskAssignees).where(eq(taskAssignees.taskId, id));
    if (ids.length) await db.insert(taskAssignees).values(ids.map((userId) => ({ taskId: id, userId })));
    const added = ids.filter((x) => !access.assigneeIds.includes(x));
    await notify(
      added,
      {
        type: "task_assigned",
        title: `Te asignaron: ${access.task.title}`,
        body: access.task.dueDate ? `Fecha límite: ${access.task.dueDate}` : null,
        link: `/tareas/${id}`,
      },
      user.id
    );
    await logActivity({
      userId: user.id,
      action: "updated",
      entityType: "task",
      entityId: id,
      summary: ids.length ? `cambió las personas asignadas de “${access.task.title}”` : `dejó sin asignar “${access.task.title}”`,
      areaId: access.task.areaId,
    });
    revalidateTasks(id);
    return {
      ok: true,
      message: ids.length ? `Asignación guardada ✓${added.length ? " Les avisamos." : ""}` : "La tarea quedó sin asignar.",
    };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo cambiar la asignación.") };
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

/**
 * Duplicar una tarea: copia título, detalle, prioridad, área, subárea, privacidad y subtareas (pendientes).
 * Sin fecha ni personas asignadas: se abre la edición para completarlas. La copia es de quien la duplica.
 */
export async function duplicateTask(id: string): Promise<ActionState> {
  let newId: string;
  try {
    const user = await actionUser();
    const access = await taskAccess(user, uuid.parse(id));
    assert(access?.canView, "No puedes ver esta tarea.");
    const t = access.task;
    assert(access.canDuplicate, t.parentTaskId ? "Las subtareas no se duplican por separado." : "Solo quien creó la tarea o los líderes del área pueden duplicarla.");
    assert(canCreateTaskIn(user, t.areaId), "Solo puedes crear tareas en tus áreas.");

    const [copy] = await db
      .insert(tasks)
      .values({
        title: `${t.title} (copia)`.slice(0, 200),
        description: t.description,
        priority: t.priority,
        areaId: t.areaId,
        subareaId: t.subareaId,
        isPrivate: t.isPrivate,
        createdBy: user.id,
      })
      .returning({ id: tasks.id });
    newId = copy.id;
    const subs = await db
      .select({ title: tasks.title })
      .from(tasks)
      .where(eq(tasks.parentTaskId, t.id))
      .orderBy(tasks.createdAt);
    if (subs.length)
      await db.insert(tasks).values(
        subs.map((x) => ({
          title: x.title,
          parentTaskId: newId,
          areaId: t.areaId,
          isPrivate: t.isPrivate,
          createdBy: user.id,
        }))
      );
    await logActivity({
      userId: user.id,
      action: "created",
      entityType: "task",
      entityId: newId,
      summary: `duplicó la tarea “${t.title}”`,
      areaId: t.areaId,
    });
  } catch (e) {
    return { error: errorMessage(e, "No se pudo duplicar la tarea.") };
  }
  revalidateTasks(newId);
  await flash("Copia creada: elige la fecha y las personas.", "info");
  redirect(`/tareas/${newId}/editar?copia=1`);
}

export async function deleteTask(id: string): Promise<ActionState> {
  let redirectTo = "/tareas";
  try {
    const user = await actionUser();
    const access = await taskAccess(user, uuid.parse(id));
    assert(access?.canDelete, "No puedes eliminar esta tarea.");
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
  await flash("Tarea eliminada.");
  redirect(redirectTo);
}
