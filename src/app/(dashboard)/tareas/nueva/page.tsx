import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { getActiveAreas, getActiveUsers, teamAreasFor, teamFor } from "@/lib/queries/common";
import { TaskForm } from "@/components/tasks/task-form";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Nueva tarea" };

export default async function NewTaskPage({ searchParams }: { searchParams: Promise<{ area?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const [areas, users] = await Promise.all([getActiveAreas(), getActiveUsers()]);
  const allowed = can(user, "manage_all_tasks") ? areas : areas.filter((a) => user.areaIds.includes(a.id));
  const areaId = allowed.find((a) => a.id === sp.area)?.id ?? allowed.find((a) => user.areaIds.includes(a.id))?.id ?? "";

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Nueva tarea" />
      <TaskForm
        cancelHref="/tareas"
        areas={allowed}
        users={teamFor(user, users, [])}
        teams={teamAreasFor(user, areas)}
        values={{
          title: "",
          description: "",
          areaId,
          status: "pendiente",
          priority: "media",
          dueDate: "",
          isPrivate: false,
          assignees: [],
        }}
      />
    </div>
  );
}
