import Link from "next/link";
import { CheckSquare, Columns3, List, Plus } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getActiveAreas } from "@/lib/queries/common";
import { seesAllAreas } from "@/lib/auth/permissions";
import { getTasks } from "@/lib/queries/tasks";
import { TASK_PRIORITY, TASK_STATUS } from "@/lib/labels";
import { ButtonLink, Card, EmptyState, PageHeader, Tabs } from "@/components/ui";
import { TaskBoard, TaskList } from "@/components/tasks/task-ui";
import { cn } from "@/lib/utils";
import type { TaskPriority, TaskStatus } from "@/types";

export const metadata = { title: "Tareas" };

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ scope?: string; view?: string; area?: string; status?: string; priority?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const user = await requireUser();
  const allAreas = await getActiveAreas();

  // Directiva: todas las áreas. Líderes y sublíderes: solo las suyas. Voluntarias: solo sus tareas.
  const seeAll = seesAllAreas(user);
  const myAreas = allAreas.filter((a) => (seeAll ? user.areaIds : user.leadAreaIds).includes(a.id));
  const areas = seeAll ? allAreas : myAreas;

  const requested = sp.scope === "all" || sp.scope === "area" ? sp.scope : "mine";
  const scope = requested === "all" && !seeAll ? (myAreas.length ? "area" : "mine") : requested === "area" && !myAreas.length && !seeAll ? "mine" : requested;
  const view = sp.view === "board" ? "board" : "list";
  const areaId = areas.some((a) => a.id === sp.area) ? sp.area : scope === "area" ? myAreas[0]?.id : undefined;
  const status = sp.status && sp.status in TASK_STATUS ? (sp.status as TaskStatus) : undefined;
  const priority = sp.priority && sp.priority in TASK_PRIORITY ? (sp.priority as TaskPriority) : undefined;

  const tasks = await getTasks(user, {
    assigneeId: scope === "mine" ? user.id : undefined,
    areaId: scope === "mine" ? undefined : areaId,
    status,
    priority,
    q: sp.q?.trim() || undefined,
    includeClosed: view === "board" || !!status,
  });

  const qs = (o: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { scope, view, area: sp.area, status: sp.status, priority: sp.priority, q: sp.q, ...o };
    Object.entries(merged).forEach(([k, v]) => v && p.set(k, v));
    return `/tareas?${p}`;
  };


  return (
    <div>
      <PageHeader
        title="Tareas"
        description="Pendientes por persona, por área y vista general."
        actions={
          <ButtonLink href={`/tareas/nueva${areaId ? `?area=${areaId}` : ""}`}>
            <Plus className="size-4" /> Nueva tarea
          </ButtonLink>
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <Tabs
          active={scope}
          items={[
            { key: "mine", label: "Mis tareas", href: qs({ scope: "mine", area: undefined }) },
            ...(myAreas.length ? [{ key: "area", label: "Mi área", href: qs({ scope: "area", area: myAreas[0].id }) }] : []),
            ...(seeAll ? [{ key: "all", label: "Vista general", href: qs({ scope: "all", area: undefined }) }] : []),
          ]}
        />
        <div className="flex items-center rounded-lg border border-zinc-200 bg-white p-0.5 shadow-xs lg:ml-auto">
          {[
            { key: "list", label: "Lista", icon: List },
            { key: "board", label: "Tablero", icon: Columns3 },
          ].map(({ key, label, icon: Icon }) => (
            <Link
              key={key}
              href={qs({ view: key })}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-sm font-medium",
                view === key ? "bg-brand-800 text-white" : "text-zinc-600 hover:bg-zinc-100"
              )}
            >
              <Icon className="size-4" /> {label}
            </Link>
          ))}
        </div>
      </div>

      {/* Filtros */}
      <form className="mb-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <input type="hidden" name="scope" value={scope} />
        <input type="hidden" name="view" value={view} />
        <input name="q" defaultValue={sp.q} placeholder="Buscar…" className="field col-span-2 sm:w-56" />
        {scope !== "mine" && (
          <select name="area" defaultValue={areaId ?? ""} className="field sm:w-48">
            <option value="">{seeAll ? "Todas las áreas" : "Todas mis áreas"}</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        )}
        {view === "list" && (
          <select name="status" defaultValue={status ?? ""} className="field sm:w-40">
            <option value="">Abiertas</option>
            {(Object.keys(TASK_STATUS) as TaskStatus[]).map((s) => (
              <option key={s} value={s}>
                {TASK_STATUS[s].label}
              </option>
            ))}
          </select>
        )}
        <select name="priority" defaultValue={priority ?? ""} className="field sm:w-40">
          <option value="">Toda prioridad</option>
          {(Object.keys(TASK_PRIORITY) as TaskPriority[]).map((p) => (
            <option key={p} value={p}>
              {TASK_PRIORITY[p].label}
            </option>
          ))}
        </select>
        <button className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium shadow-xs hover:bg-zinc-50">
          Filtrar
        </button>
      </form>

      {view === "board" ? (
        <TaskBoard tasks={tasks.filter((t) => t.status !== "cancelado")} />
      ) : (
        <Card>
          {tasks.length === 0 ? (
            <EmptyState icon={<CheckSquare className="size-10" />} title="No hay tareas aquí">
              {scope === "mine" ? "No tienes tareas pendientes asignadas. ¡Bien!" : "Prueba con otros filtros."}
            </EmptyState>
          ) : (
            <TaskList tasks={tasks} showArea={!areaId || scope === "mine"} />
          )}
        </Card>
      )}
    </div>
  );
}
