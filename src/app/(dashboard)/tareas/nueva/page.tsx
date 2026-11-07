import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { getActiveAreas, getActiveUsers, teamAreasFor, teamFor } from "@/lib/queries/common";
import { getSubareaOptions } from "@/lib/queries/subareas";
import { TaskForm } from "@/components/tasks/task-form";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Nueva tarea" };

export default async function NewTaskPage({ searchParams }: { searchParams: Promise<{ area?: string; subarea?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const [areas, users] = await Promise.all([getActiveAreas(), getActiveUsers()]);
  const allowed = can(user, "manage_all_tasks") ? areas : areas.filter((a) => user.areaIds.includes(a.id));
  const subs = await getSubareaOptions(allowed.map((a) => a.id));
  const preSub = subs.find((s) => s.id === sp.subarea);
  const areaId =
    preSub?.areaId ?? allowed.find((a) => a.id === sp.area)?.id ?? allowed.find((a) => user.areaIds.includes(a.id))?.id ?? "";
  const team = teamFor(user, users, []);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Nueva tarea" />
      <TaskForm
        cancelHref="/tareas"
        areas={allowed}
        users={team}
        subareas={subs}
        teams={teamAreasFor(user, areas)}
        values={{
          title: "",
          description: "",
          areaId,
          subareaId: preSub?.id ?? "",
          status: "pendiente",
          priority: "media",
          dueDate: "",
          isPrivate: false,
          // Desde "+ Tarea" de una subárea: llega con sus integrantes ya elegidos
          assignees: preSub ? preSub.memberIds.filter((id) => team.some((u) => u.id === id)) : [],
        }}
      />
    </div>
  );
}
