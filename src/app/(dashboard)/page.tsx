import Link from "next/link";
import { AlarmClock, ArrowRight, CalendarDays, CheckSquare, Clock, Inbox, MapPin, Megaphone, Plus } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { atLeast, can, ROLE_LABELS } from "@/lib/auth/permissions";
import { getActiveAreas, getCalendarsForUser } from "@/lib/queries/common";
import { getUpcomingEvents } from "@/lib/queries/events";
import { getTasks, getTasksToReview } from "@/lib/queries/tasks";
import { getRequestsToAttend, getStalledRequests } from "@/lib/queries/requests";
import { activityHref, getActivity, getAnnouncements } from "@/lib/queries/collab";
import { dayKey, diffDays, formatDateLong, formatKey, formatRelative, formatTime, todayKey } from "@/lib/dates";
import { Avatar, Badge, ButtonLink, Card, CardHeader, EmptyState } from "@/components/ui";
import { RequestRow } from "@/components/collab/request-row";
import { DueBadge, TaskList } from "@/components/tasks/task-ui";
import { ReviewBox } from "@/components/tasks/review-box";
import { SubareaBoard } from "@/components/areas/subarea-board";
import { getSubareas } from "@/lib/queries/subareas";
import { cn } from "@/lib/utils";
import { richToPlain } from "@/lib/rich-text";

export default async function DashboardPage() {
  const user = await requireUser();
  const today = todayKey();

  const [events, myTasks, toAttend, activity, news, areas, cals, toReview, stalled] = await Promise.all([
    getUpcomingEvents(user, 7, 6),
    getTasks(user, { assigneeId: user.id }),
    getRequestsToAttend(user),
    getActivity(user, { limit: 8, onlyMyAreas: !user.isDirectiva && user.areaIds.length > 0 }),
    getAnnouncements(user, { limit: 3 }),
    getActiveAreas(),
    getCalendarsForUser(user),
    // Líderes (y quien creó tareas): las que esperan su aprobación
    getTasksToReview(user),
    // Directiva: solicitudes sin movimiento o vencidas
    user.isDirectiva ? getStalledRequests(user, today) : Promise.resolve([]),
  ]);
  const canCreateEvent = cals.some((c) => atLeast(c.level, "editar"));
  // Subáreas de mis áreas, con sus tareas abiertas
  const subs = await getSubareas(user.areaIds);
  const subTasks = subs.length ? await getTasks(user, { subareaIds: subs.map((s) => s.id) }) : [];

  const overdue = myTasks.filter((t) => t.dueDate && t.dueDate < today);
  const soon = myTasks.filter((t) => t.dueDate && t.dueDate >= today && diffDays(t.dueDate, today) <= 3);
  const myAreas = areas.filter((a) => user.areaIds.includes(a.id));
  const hour = Number(new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone: "America/Lima" }).format(new Date()));
  const greeting = hour < 12 ? "Buenos días" : hour < 19 ? "Buenas tardes" : "Buenas noches";

  const stats = [
    { label: "Tareas pendientes", value: myTasks.length, icon: CheckSquare, href: "/tareas", tone: "zinc" },
    { label: "Por vencer (3 días)", value: soon.length, icon: Clock, href: "/tareas", tone: "amber" },
    { label: "Vencidas", value: overdue.length, icon: AlarmClock, href: "/tareas", tone: "red" },
    { label: "Solicitudes por atender", value: toAttend.length, icon: Inbox, href: "/solicitudes?tab=atender", tone: "brand" },
  ] as const;

  return (
    <div className="space-y-6">
      {/* Saludo */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="lead-gradient mb-2 block h-1 w-10 rounded-full" aria-hidden />
          <p className="text-sm font-medium text-accent-magenta capitalize">{formatDateLong(new Date())}</p>
          <h1 className="mt-0.5 text-2xl font-semibold tracking-tight text-brand-900">
            {greeting}, {user.fullName.split(" ")[0]}
          </h1>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {user.roles.map((r, i) => {
              const area = areas.find((a) => a.id === r.areaId);
              return (
                <Badge key={i} color={area?.color}>
                  {ROLE_LABELS[r.role]}
                  {area ? ` · ${area.name}` : ""}
                </Badge>
              );
            })}
          </div>
        </div>
        <div className="flex gap-2">
          <ButtonLink href="/tareas/nueva" variant="secondary">
            <Plus className="size-4" /> Tarea
          </ButtonLink>
          {canCreateEvent && (
            <ButtonLink href="/calendario/nuevo">
              <Plus className="size-4" /> Evento
            </ButtonLink>
          )}
        </div>
      </div>

      {/* Indicadores */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s, i) => (
          <Link
            key={s.label}
            href={s.href}
            className={cn(
              "card group border-t-[3px] p-4 transition hover:border-zinc-300 hover:shadow-sm",
              ["border-t-accent-pink", "border-t-accent-magenta", "border-t-accent-purple", "border-t-brand-600"][i % 4]
            )}
          >
            <div className="flex items-center justify-between">
              <span
                className={cn(
                  "rounded-lg p-1.5",
                  s.tone === "red"
                    ? "bg-red-50 text-red-500"
                    : s.tone === "amber"
                      ? "bg-amber-50 text-amber-500"
                      : s.tone === "brand"
                        ? "bg-brand-50 text-brand-600"
                        : "bg-zinc-100 text-zinc-500"
                )}
              >
                <s.icon className="size-5" />
              </span>
              <ArrowRight className="size-4 text-zinc-300 transition group-hover:translate-x-0.5 group-hover:text-zinc-500" />
            </div>
            <p className={cn("mt-3 text-2xl font-semibold text-brand-900 tabular-nums", s.tone === "red" && s.value > 0 && "text-red-600")}>{s.value}</p>
            <p className="text-xs text-zinc-500">{s.label}</p>
          </Link>
        ))}
      </div>

      {/* Subáreas de mi área */}
      <SubareaBoard user={user} areas={myAreas} subareas={subs} tasks={subTasks} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Por revisar */}
          {toReview.length > 0 && (
            <Card className="border-amber-200">
              <CardHeader title={`Por revisar (${toReview.length})`} />
              <ul className="divide-y divide-zinc-100">
                {toReview.slice(0, 6).map((t) => (
                  <li key={t.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <Link href={`/tareas/${t.id}`} className="block truncate text-sm font-medium text-zinc-900 hover:text-brand-700">
                        {t.title}
                      </Link>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-zinc-500">
                        {t.assignees.length ? t.assignees.map((a) => a.fullName).join(", ") : "Sin asignar"}
                        {t.areaName && <span>· {t.areaName}</span>}
                        <DueBadge due={t.dueDate} status={t.status} />
                      </p>
                    </div>
                    <ReviewBox taskId={t.id} compact />
                  </li>
                ))}
              </ul>
              {toReview.length > 6 && (
                <p className="border-t border-zinc-100 px-5 py-2.5 text-xs text-zinc-500">
                  Y {toReview.length - 6} más en <Link href="/tareas?status=en_revision" className="font-medium text-brand-700 hover:underline">Tareas</Link>.
                </p>
              )}
            </Card>
          )}

          {/* Mis tareas */}
          <Card>
            <CardHeader
              title="Mis tareas"
              action={
                <Link href="/tareas" className="text-xs font-medium text-brand-700 hover:underline">
                  Ver todas
                </Link>
              }
            />
            {myTasks.length === 0 ? (
              <EmptyState icon={<CheckSquare className="size-9" />} title="No tienes tareas pendientes" />
            ) : (
              <TaskList tasks={myTasks.slice(0, 7)} />
            )}
          </Card>

          {/* Solicitudes por atender */}
          {toAttend.length > 0 && (
            <Card>
              <CardHeader
                title={can(user, "approve") ? "Solicitudes y aprobaciones pendientes" : "Solicitudes para tu área"}
                action={
                  <Link href="/solicitudes?tab=atender" className="text-xs font-medium text-brand-700 hover:underline">
                    Ver todas
                  </Link>
                }
              />
              <ul className="divide-y divide-zinc-100">
                {toAttend.slice(0, 4).map((r) => (
                  <RequestRow key={r.id} r={r} />
                ))}
              </ul>
            </Card>
          )}

          {/* Directiva: solicitudes estancadas */}
          {stalled.length > 0 && (
            <Card>
              <CardHeader
                title={`Solicitudes estancadas (${stalled.length})`}
                action={
                  <Link href="/solicitudes?tab=todas" className="text-xs font-medium text-brand-700 hover:underline">
                    Ver todas
                  </Link>
                }
              />
              <p className="border-b border-zinc-100 px-5 py-2 text-xs text-zinc-500">
                Abiertas sin movimiento hace más de 3 días, o con la fecha vencida.
              </p>
              <ul className="divide-y divide-zinc-100">
                {stalled.slice(0, 5).map((r) => (
                  <li key={r.id}>
                    <Link href={`/solicitudes/${r.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50/70 sm:px-5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-zinc-900">{r.title}</p>
                        <p className="mt-0.5 truncate text-xs text-zinc-500">
                          {r.fromAreaName ?? r.creatorName ?? "—"} → {r.recipients.map((x) => x.name).join(", ") || "—"}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1",
                          r.overdue ? "bg-red-50 text-red-700 ring-red-200" : "bg-amber-50 text-amber-800 ring-amber-200"
                        )}
                      >
                        {r.overdue ? "Vencida" : `${r.staleDays} días sin movimiento`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {/* Actividad */}
          <Card>
            <CardHeader
              title={user.isDirectiva ? "Actividad reciente" : myAreas.length ? `Actividad de ${myAreas.map((a) => a.name).join(", ")}` : "Tu actividad"}
              action={
                <Link href="/historial" className="text-xs font-medium text-brand-700 hover:underline">
                  Historial
                </Link>
              }
            />
            {activity.length === 0 ? (
              <p className="px-5 py-6 text-sm text-zinc-500">Aún no hay actividad.</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {activity.map((a) => {
                  const href = a.action === "deleted" ? null : activityHref(a.entityType, a.entityId);
                  const inner = (
                    <>
                      <Avatar name={a.fullName ?? "S"} src={a.avatarUrl} size={26} />
                      <p className="min-w-0 flex-1 text-sm text-zinc-600">
                        <span className="font-medium text-zinc-900">{a.fullName ?? "Sistema"}</span> {a.summary}
                      </p>
                      <span className="shrink-0 text-xs text-zinc-400">{formatRelative(a.createdAt)}</span>
                    </>
                  );
                  return (
                    <li key={a.id}>
                      {href ? (
                        <Link href={href} className="flex items-center gap-3 px-5 py-2.5 hover:bg-zinc-50/70">
                          {inner}
                        </Link>
                      ) : (
                        <div className="flex items-center gap-3 px-5 py-2.5">{inner}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          {/* Próximos eventos */}
          <Card>
            <CardHeader
              title="Próximos 7 días"
              action={
                <Link href="/calendario?view=week" className="text-xs font-medium text-brand-700 hover:underline">
                  Calendario
                </Link>
              }
            />
            {events.length === 0 ? (
              <EmptyState icon={<CalendarDays className="size-9" />} title="Sin eventos próximos" />
            ) : (
              <ul className="divide-y divide-zinc-100">
                {events.map((e) => {
                  const k = dayKey(e.startAt);
                  const label = k === today ? "Hoy" : diffDays(k, today) === 1 ? "Mañana" : formatKey(k, { weekday: "short", day: "numeric" });
                  return (
                    <li key={e.id}>
                      <Link href={`/calendario/eventos/${e.id}`} className="flex gap-3 px-5 py-3 hover:bg-zinc-50/70">
                        <span className="mt-1 h-9 w-1 shrink-0 rounded-full" style={{ backgroundColor: e.color }} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-zinc-900">{e.title}</span>
                          <span className="block text-xs text-zinc-500 capitalize">
                            {label}
                            {!e.allDay && ` · ${formatTime(e.startAt)}`}
                            {e.isMine && <span className="ml-1.5 normal-case text-brand-700">· participas</span>}
                          </span>
                          {e.location && (
                            <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-zinc-400">
                              <MapPin className="size-3" />
                              {e.location}
                            </span>
                          )}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* Comunicados */}
          <Card>
            <CardHeader
              title="Comunicados"
              action={
                <Link href="/comunicados" className="text-xs font-medium text-brand-700 hover:underline">
                  Ver todos
                </Link>
              }
            />
            {news.length === 0 ? (
              <EmptyState icon={<Megaphone className="size-9" />} title="Sin comunicados" />
            ) : (
              <ul className="divide-y divide-zinc-100">
                {news.map((n) => (
                  <li key={n.id}>
                    <Link href={`/comunicados#${n.id}`} className="block px-5 py-3 hover:bg-zinc-50/70">
                      <p className="truncate text-sm font-medium text-zinc-900">{n.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-zinc-500">{richToPlain(n.body)}</p>
                      <p className="mt-1 text-[11px] text-zinc-400">
                        {n.authorName} · {formatRelative(n.createdAt)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
