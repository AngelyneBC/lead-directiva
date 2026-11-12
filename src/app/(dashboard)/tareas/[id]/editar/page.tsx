import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { getActiveAreas, getActiveUsers, teamAreasFor, teamFor } from "@/lib/queries/common";
import { getTaskDetail } from "@/lib/queries/tasks";
import { getSubareaOptions } from "@/lib/queries/subareas";
import { DIRECTIVA_SLUG } from "@/lib/queries/areas";
import { TaskForm } from "@/components/tasks/task-form";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Editar tarea" };

export default async function EditTaskPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ copia?: string }>;
}) {
  const { id } = await params;
  const { copia } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await requireUser();
  const task = await getTaskDetail(user, id);
  if (!task || !task.canManage) notFound();
  const [areas, users] = await Promise.all([getActiveAreas(), getActiveUsers()]);
  const allowed = can(user, "manage_all_tasks")
    ? areas
    : areas.filter((a) => user.areaIds.includes(a.id) || a.id === task.areaId);

  const subs = await getSubareaOptions(allowed.map((a) => a.id));

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={copia ? "Tarea duplicada" : "Editar tarea"}
        description={copia ? "Es una copia nueva, con sus subtareas. Ajusta el título y ponle fecha y personas asignadas." : undefined}
      />
      <TaskForm
        cancelHref={`/tareas/${id}`}
        areas={allowed}
        users={teamFor(user, users, task.assignees.map((a) => a.id))}
        teams={teamAreasFor(user, areas.filter((a) => a.slug !== DIRECTIVA_SLUG))}
        lockArea={!!task.areaId && !can(user, "manage_all_tasks") && allowed.length === 1}
        directivaAreaId={areas.find((a) => a.slug === DIRECTIVA_SLUG)?.id}
        subareas={subs}
        values={{
          id,
          parentTaskId: task.parentTaskId ?? undefined,
          title: task.title,
          description: task.description ?? "",
          areaId: task.areaId ?? "",
          subareaId: task.subareaId ?? "",
          status: task.status,
          priority: task.priority,
          dueDate: task.dueDate ?? "",
          isPrivate: task.isPrivate,
          assignees: task.assignees.map((a) => a.id),
        }}
      />
    </div>
  );
}
