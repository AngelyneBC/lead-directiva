import Link from "next/link";
import { ArrowRight, CheckSquare, ClipboardCheck, Columns3, List, Plus } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getActiveAreas } from "@/lib/queries/common";
import { seesAllAreas } from "@/lib/auth/permissions";
import { getTasks, getTasksToReview } from "@/lib/queries/tasks";
import { TASK_PRIORITY, TASK_STATUS } from "@/lib/labels";
import { ButtonLink, Card, EmptyState, PageHeader, Tabs } from "@/components/ui";
import { TaskBoard, TaskList } from "@/components/tasks/task-ui";
import { ReviewQueue } from "@/components/tasks/review-queue";
import { cn } from "@/lib/utils";
import { ClearFilters, FilterButton, FilterForm } from "@/components/filter-form";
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
  const tabItems = (reviewCount: number) => [
    { key: "mine", label: "Mis tareas", href: `/tareas?scope=mine` },
    ...(myAreas.length ? [{ key: "area", label: "Mi área", href: `/tareas?scope=area&area=${myAreas[0].id}` }] : []),
    ...(seeAll ? [{ key: "all", label: "Vista general", href: `/tareas?scope=all` }] : []),
    // Solo aparece si hay algo por aprobar (o si ya se está viendo)
    ...(reviewCount > 0 || sp.scope === "review"
      ? [
          {
            key: "review",
            label: (
              <span className="inline-flex items-center gap-1.5">
                Por aprobar
                {reviewCount > 0 && (
                  <span className="min-w-5 rounded-full bg-accent-pink px-1.5 text-center text-[11px] leading-5 font-semibold text-white">
                    {reviewCount}
                  </span>
                )}
              </span>
            ),
            href: "/tareas?scope=review",
          },
        ]
      : []),
  ];
  const areas = seeAll ? allAreas : myAreas;

  // Por aprobar: tareas que otras personas marcaron como completadas y esperan mi visto bueno
  const toReview = await getTasksToReview(user);
  if (sp.scope === "review")
    return (
      <div>
        <PageHeader title="Tareas" description="Pendientes por persona, por área y vista general." />
        <div className="mb-4">
          <Tabs active="review" items={tabItems(toReview.length)} />
        </div>
        <Card>
          {toReview.length === 0 ? (
            <EmptyState icon={<CheckSquare className="size-10" />} title="Nada por aprobar">
              Cuando alguien complete una tarea que asignaste, aparecerá aquí.
            </EmptyState>
          ) : (
            <ReviewQueue tasks={toReview} />
          )}
        </Card>
      </div>
    );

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

  const filterCount = (scope !== "mine" ? 1 : 0) + (view === "list" ? 1 : 0) + 1;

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
            ...tabItems(toReview.length).filter((t) => t.key === "review"),
          ]}
        />
        <div className="flex items-center self-start rounded-lg border border-zinc-200 bg-white p-0.5 shadow-xs lg:ml-auto lg:self-auto">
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

      {/* Aviso: hay tareas que esperan tu aprobación */}
      {toReview.length > 0 && (
        <Link
          href="/tareas?scope=review"
          className="group mb-4 flex items-center gap-3 rounded-xl border border-accent-pink/30 bg-gradient-to-r from-pink-50 to-amber-50 px-4 py-3 transition hover:border-accent-pink/60 hover:shadow-sm"
        >
          <span className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-pink text-white">
            <ClipboardCheck className="size-5" />
            <span className="absolute -top-0.5 -right-0.5 flex size-3">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent-pink opacity-60 motion-reduce:hidden" />
              <span className="relative inline-flex size-3 rounded-full bg-amber-400 ring-2 ring-white" />
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-brand-900">
              {toReview.length === 1 ? "1 tarea espera tu aprobación" : `${toReview.length} tareas esperan tu aprobación`}
            </span>
            <span className="block truncate text-xs text-zinc-600">
              {toReview
                .slice(0, 2)
                .map((t) => t.title)
                .join(" · ")}
              {toReview.length > 2 ? ` y ${toReview.length - 2} más` : ""}
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-accent-pink px-3 py-1.5 text-sm font-semibold text-white group-hover:bg-accent-magenta">
            Revisar <ArrowRight className="size-4" />
          </span>
        </Link>
      )}

      {/* Filtros */}
      <FilterForm className="mb-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <input type="hidden" name="scope" value={scope} />
        <input type="hidden" name="view" value={view} />
        <input name="q" type="search" defaultValue={sp.q} placeholder="Buscar y presiona Enter…" enterKeyHint="search" className="field col-span-2 sm:w-60" />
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
        <select
          name="priority"
          defaultValue={priority ?? ""}
          // En el celular (2 columnas): si queda sola en su fila, ocupa todo el ancho
          className={cn("field sm:w-40", filterCount % 2 === 1 && "col-span-2 sm:col-auto")}
        >
          <option value="">Toda prioridad</option>
          {(Object.keys(TASK_PRIORITY) as TaskPriority[]).map((p) => (
            <option key={p} value={p}>
              {TASK_PRIORITY[p].label}
            </option>
          ))}
        </select>
        <div className="col-span-2 flex gap-2 sm:col-auto">
          <FilterButton className="flex-1 sm:flex-none" />
          <ClearFilters
            href={qs({ q: undefined, status: undefined, priority: undefined, area: undefined })}
            show={!!(sp.q || status || priority || (scope !== "mine" && sp.area))}
          />
        </div>
      </FilterForm>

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
