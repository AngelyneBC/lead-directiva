import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, CheckSquare, Plus } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { canCreateTaskIn, canManageSubareas, canSeeAreaDetail, canSeeAreaSummary, ROLE_LABELS } from "@/lib/auth/permissions";
import { getActiveAreas, getCalendarsForUser } from "@/lib/queries/common";
import { DIRECTIVA_SLUG, getAreasWeekly, getMembersOf } from "@/lib/queries/areas";
import { AreaWeekStrip, lastAreaStatus, StatusLegend } from "@/components/areas/area-summary";
import { StatusBadge } from "@/components/seguimiento/status-badge";
import { getUpcomingEvents } from "@/lib/queries/events";
import { getTasks } from "@/lib/queries/tasks";
import { getActivity } from "@/lib/queries/collab";
import { getSubareas } from "@/lib/queries/subareas";
import { Subareas } from "@/components/areas/subareas";
import { formatDateTime, formatRelative, todayKey } from "@/lib/dates";
import { Avatar, ButtonLink, Card, CardHeader, EmptyState } from "@/components/ui";
import { TaskList } from "@/components/tasks/task-ui";

export default async function AreaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await requireUser();
  const areas = await getActiveAreas();
  const area = areas.find((a) => a.slug === slug);
  if (!area || !canSeeAreaSummary(user, area.id)) notFound();
  // Sin acceso al detalle (tareas, pendientes): solo el resumen del área
  if (!canSeeAreaDetail(user, area.id)) return <AreaSummaryPage area={area} user={user} />;

  const [members, upcoming, tasks, cals, activity, subs] = await Promise.all([
    getMembersOf(area),
    getUpcomingEvents(user, 30, 50),
    getTasks(user, { areaId: area.id }),
    getCalendarsForUser(user),
    getActivity(user, { areaId: area.id, limit: 8 }),
    getSubareas(area.id),
  ]);
  const pickerMembers = [...new Map(members.map((m) => [m.userId, m])).values()].map((m) => ({
    id: m.userId,
    fullName: m.fullName,
    email: m.email,
    avatarUrl: m.avatarUrl,
    areaIds: [area.id],
  }));
  const subOf = (userId: string) =>
    subs
      .filter((s) => s.members.some((m) => m.userId === userId))
      .map((s) => s.name)
      .join(", ");
  const events = upcoming.filter((e) => e.areas.some((a) => a.id === area.id)).slice(0, 8);
  // Carga del equipo: tareas abiertas (y vencidas) del área asignadas a cada persona
  const today = todayKey();
  const load = new Map<string, { open: number; overdue: number }>();
  for (const t of tasks)
    for (const a of t.assignees) {
      const l = load.get(a.id) ?? { open: 0, overdue: 0 };
      l.open++;
      if (t.dueDate && t.dueDate < today) l.overdue++;
      load.set(a.id, l);
    }
  const areaCal = cals.find((c) => c.type === "area" && c.areaId === area.id);

  return (
    <div className="space-y-6">
      <Link href="/areas" className="inline-flex items-center gap-1.5 text-sm text-zinc-500 hover:text-zinc-800">
        <ArrowLeft className="size-4" /> Áreas
      </Link>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="size-10 rounded-xl" style={{ backgroundColor: area.color }} />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{area.name}</h1>
            <p className="text-sm text-zinc-500">{members.length} integrantes</p>
          </div>
        </div>
        <div className="flex gap-2">
          {areaCal && (
            <ButtonLink href={`/calendario?cal=${areaCal.id}`} variant="secondary">
              <CalendarDays className="size-4" /> Calendario
            </ButtonLink>
          )}
          <ButtonLink href={`/tareas?scope=area&area=${area.id}&view=board`} variant="secondary">
            <CheckSquare className="size-4" /> Tablero
          </ButtonLink>
        </div>
      </div>

      {area.slug === DIRECTIVA_SLUG ? (
        <Card>
          <CardHeader title="Conformación" action={<span className="text-xs text-zinc-400">Sin subáreas ni voluntarias</span>} />
          <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-3">
            {(["presidencia", "vicepresidencia", "chief_of_staff"] as const).map((role, i) => {
              const people = members.filter((m) => m.role === role);
              return (
                <div
                  key={role}
                  className={`rounded-lg border border-zinc-200 border-t-[3px] p-4 ${["border-t-accent-pink", "border-t-accent-magenta", "border-t-accent-purple"][i]}`}
                >
                  <p className="text-xs font-semibold tracking-wider text-brand-800 uppercase">{ROLE_LABELS[role]}</p>
                  <ul className="mt-3 space-y-2">
                    {people.map((m) => (
                      <li key={m.userId} className="flex items-center gap-2.5">
                        <Avatar name={m.fullName} src={m.avatarUrl} size={32} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-zinc-900">{m.fullName}</p>
                          {m.title && <p className="truncate text-xs text-zinc-500">{m.title}</p>}
                        </div>
                      </li>
                    ))}
                    {people.length === 0 && <li className="text-sm text-zinc-400">Sin asignar</li>}
                  </ul>
                </div>
              );
            })}
          </div>
        </Card>
      ) : (
      <Card id="subareas">
        <CardHeader title="Estructura de subáreas" />
        <div className="p-5">
          <Subareas
            areaId={area.id}
            subareas={subs}
            members={pickerMembers}
            canManage={canManageSubareas(user, area.id)}
            canTask={canCreateTaskIn(user, area.id)}
          />
        </div>
      </Card>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader
              title="Pendientes del área"
              action={
                user.areaIds.includes(area.id) || user.isDirectiva ? (
                  <Link href={`/tareas/nueva?area=${area.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
                    <Plus className="size-3.5" /> Nueva
                  </Link>
                ) : null
              }
            />
            {tasks.length === 0 ? <EmptyState title="Sin tareas pendientes" /> : <TaskList tasks={tasks} showArea={false} />}
          </Card>
          <Card>
            <CardHeader title="Actividad reciente" />
            {activity.length === 0 ? (
              <p className="px-4 sm:px-5 py-6 text-sm text-zinc-500">Sin actividad.</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {activity.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-4 sm:px-5 py-2.5 text-sm text-zinc-600">
                    <Avatar name={a.fullName ?? "S"} src={a.avatarUrl} size={24} />
                    <p className="min-w-0 flex-1">
                      <span className="font-medium text-zinc-900">{a.fullName ?? "Sistema"}</span> {a.summary}
                    </p>
                    <span className="text-xs text-zinc-400">{formatRelative(a.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Próximos eventos" />
            {events.length === 0 ? (
              <p className="px-4 sm:px-5 py-6 text-sm text-zinc-500">No hay eventos próximos.</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {events.map((e) => (
                  <li key={e.id}>
                    <Link href={`/calendario/eventos/${e.id}`} className="flex gap-3 px-4 sm:px-5 py-2.5 hover:bg-zinc-50/70">
                      <span className="mt-1 h-8 w-1 rounded-full" style={{ backgroundColor: e.color }} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-zinc-900">{e.title}</span>
                        <span className="block text-xs text-zinc-500">{formatDateTime(e.startAt)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader
              title="Equipo"
              action={<span className="text-xs text-zinc-400">Tareas abiertas del área</span>}
            />
            <ul className="divide-y divide-zinc-100">
              {members.map((m) => (
                <li key={`${m.userId}-${m.role}`} className="flex items-center gap-3 px-4 sm:px-5 py-2.5">
                  <Avatar name={m.fullName} src={m.avatarUrl} size={30} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-zinc-800">{m.fullName}</p>
                    <p className="truncate text-xs text-zinc-500">{subOf(m.userId) || m.title || m.email}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-0.5">
                    <span className="text-xs text-zinc-500">{ROLE_LABELS[m.role]}</span>
                    <span className="flex items-center gap-1 text-[11px] tabular-nums">
                      <span
                        className={(load.get(m.userId)?.open ?? 0) ? "font-medium text-zinc-700" : "text-zinc-400"}
                        title="Tareas abiertas del área asignadas"
                      >
                        {load.get(m.userId)?.open ?? 0} abiertas
                      </span>
                      {!!load.get(m.userId)?.overdue && (
                        <span className="rounded bg-red-50 px-1 font-medium text-red-700 ring-1 ring-red-200">
                          {load.get(m.userId)!.overdue} vencidas
                        </span>
                      )}
                    </span>
                  </div>
                </li>
              ))}
              {members.length === 0 && <li className="px-4 sm:px-5 py-4 text-sm text-zinc-500">Sin integrantes asignados.</li>}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

/** Resumen tipo reporte: estado semanal, próximos eventos y equipo. Sin tareas ni pendientes. */
async function AreaSummaryPage({
  area,
  user,
}: {
  area: { id: string; name: string; slug: string; color: string };
  user: Awaited<ReturnType<typeof requireUser>>;
}) {
  const [members, upcoming, weekly] = await Promise.all([getMembersOf(area), getUpcomingEvents(user, 30, 50), getAreasWeekly()]);
  const events = upcoming.filter((e) => e.areas.some((a) => a.id === area.id)).slice(0, 6);
  const status = lastAreaStatus(weekly, area.id);
  const leaders = members.filter((m) => m.role === "lider" || m.role === "sublider");
  const team = [...new Map(members.map((m) => [m.userId, m])).values()];

  // Las voluntarias llegan directo aquí: sin enlace de vuelta a una lista que no tienen
  const showBack = user.leadAreaIds.length > 0 || user.areaIds.length > 1;

  return (
    <div className="space-y-6">
      {showBack && (
        <Link href="/areas" className="inline-flex items-center gap-1.5 text-sm text-zinc-500 hover:text-zinc-800">
          <ArrowLeft className="size-4" /> Áreas
        </Link>
      )}
      <div className="flex items-center gap-3">
        <span className="size-10 rounded-xl" style={{ backgroundColor: area.color }} />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{area.name}</h1>
          <p className="text-sm text-zinc-500">
            {leaders.length ? leaders.map((l) => `${l.fullName} (${ROLE_LABELS[l.role]})`).join(" · ") : "Sin líder asignado"}
          </p>
        </div>
      </div>

      <Card>
        <CardHeader
          title={`Resumen del área${weekly ? ` · ${weekly.cycleName}` : ""}`}
          action={status ? <StatusBadge status={status} /> : <span className="text-xs text-zinc-400">Sin estado registrado</span>}
        />
        <div className="space-y-4 p-5">
          <AreaWeekStrip weekly={weekly} areaId={area.id} />
          <StatusLegend />
          <p className="text-xs text-zinc-400">
            Cada semana muestra el estado que registró el área en la Bitácora. Las tareas y pendientes del área solo los ven sus
            líderes, sublíderes y la directiva.
          </p>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Próximos eventos" />
          {events.length === 0 ? (
            <p className="px-4 sm:px-5 py-6 text-sm text-zinc-500">No hay eventos próximos.</p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {events.map((e) => (
                <li key={e.id}>
                  <Link href={`/calendario/eventos/${e.id}`} className="flex gap-3 px-4 sm:px-5 py-2.5 hover:bg-zinc-50/70">
                    <span className="mt-1 h-8 w-1 rounded-full" style={{ backgroundColor: e.color }} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-zinc-900">{e.title}</span>
                      <span className="block text-xs text-zinc-500">{formatDateTime(e.startAt)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title={`Equipo (${team.length})`} />
          <ul className="divide-y divide-zinc-100">
            {members.map((m) => (
              <li key={`${m.userId}-${m.role}`} className="flex items-center gap-3 px-4 sm:px-5 py-2.5">
                <Avatar name={m.fullName} src={m.avatarUrl} size={30} />
                <p className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-800">{m.fullName}</p>
                <span className="text-xs text-zinc-500">{ROLE_LABELS[m.role]}</span>
              </li>
            ))}
            {members.length === 0 && <li className="px-4 sm:px-5 py-4 text-sm text-zinc-500">Sin integrantes asignados.</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}
