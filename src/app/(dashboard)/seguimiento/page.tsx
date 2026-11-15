import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { getAreas, getCurrentCycle, getWeeklySummary } from "@/lib/queries/seguimiento";
import { addDays, cycleWeek, cycleWeekStart, diffDays, formatKey, todayKey } from "@/lib/dates";
import { AgendaStatusBadge, StatusBadge, TipoBadge } from "@/components/seguimiento/status-badge";
import { BitacoraForm } from "@/components/seguimiento/bitacora-form";
import { ResolveButton } from "@/components/seguimiento/resolve-button";
import { NoCycle } from "@/components/seguimiento/no-cycle";
import { Card, CardHeader, ColorDot, PageHeader } from "@/components/ui";
import { cn } from "@/lib/utils";

export const metadata = { title: "Seguimiento" };
export const dynamic = "force-dynamic";

const short = (k: string) => formatKey(k, { day: "2-digit", month: "2-digit" });

export default async function SeguimientoPage() {
  const user = await requireUser();
  const [cycle, areas] = await Promise.all([getCurrentCycle(), getAreas()]);
  if (!cycle) return <NoCycle />;

  const today = todayKey();
  const rawWeek = cycleWeek(today, cycle.startDate);
  const currentWeek = Math.max(1, rawWeek);
  const summary = await getWeeklySummary(cycle.id, currentWeek);
  const weekStart = cycleWeekStart(cycle.startDate, currentWeek);
  const weekEnd = addDays(weekStart, 6);
  const writableAreas = user.isDirectiva ? areas : areas.filter((a) => user.areaIds.includes(a.id));
  const writable = new Set(writableAreas.map((a) => a.id));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Seguimiento"
        description={
          rawWeek === 0
            ? `${cycle.name} · el ciclo empieza el ${formatKey(cycle.startDate, { day: "numeric", month: "long" })}`
            : `${cycle.name} · Semana ${currentWeek} (${short(weekStart)} – ${short(weekEnd)})`
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Áreas con novedades" value={`${summary.stats.areasWithNews} de ${summary.stats.totalAreas}`} />
        <StatCard label="Completado / Va bien" value={summary.stats.completadoOVaBien} tone="text-emerald-700" />
        <StatCard label="Con dificultades" value={summary.stats.conDificultades} tone="text-amber-700" />
        <StatCard label="En riesgo" value={summary.stats.enRiesgo} tone="text-red-700" />
      </div>

      {writableAreas.length > 0 && <BitacoraForm areas={writableAreas} today={today} />}

      <Card className="overflow-hidden">
        <CardHeader
          title={
            <>
              Agenda de la directiva · Semana {currentWeek}
              <span className="ml-2 font-normal text-zinc-500">
                ({summary.stats.agendaDone} de {summary.stats.agendaTotal} hechas)
              </span>
            </>
          }
          action={
            <Link href="/seguimiento/agenda" className="text-xs font-medium text-brand-700 hover:underline">
              {user.isDirectiva ? "Ver / agregar" : "Ver agenda"}
            </Link>
          }
        />
        {summary.agenda.length === 0 ? (
          <p className="px-4 sm:px-5 py-6 text-sm text-zinc-500">No hay actividades registradas esta semana.</p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {summary.agenda.map((item) => (
              <li key={item.id} className="flex flex-col gap-2 px-4 sm:px-5 py-3 sm:flex-row sm:items-center sm:gap-4">
                <span className="w-24 shrink-0 text-sm text-zinc-500">{item.day ? short(item.day) : "—"}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-zinc-900">{item.activity}</p>
                  <p className="text-xs text-zinc-500">
                    {[item.responsibleLabel, item.relatedAreaName].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <AgendaStatusBadge status={item.status} />
              </li>
            ))}
          </ul>
        )}
        {summary.pending.length > 0 && (
          <div className="border-t border-zinc-100 bg-amber-50/50 px-4 sm:px-5 py-3">
            <p className="mb-2 text-xs font-medium text-amber-800">Pendiente de semanas anteriores ({summary.pending.length})</p>
            {summary.pending.map((item) => (
              <div key={item.id} className="flex items-center gap-2 py-1 text-sm text-zinc-700">
                <span className="text-xs text-zinc-400">S{item.weekNumber}</span>
                <span>{item.activity}</span>
                <AgendaStatusBadge status={item.status} />
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        <CardHeader title={`Estado de las áreas · Semana ${currentWeek}`} />
        <p className="px-4 sm:px-5 pt-3 text-xs text-zinc-500">Último estado registrado en el ciclo. Abajo, las novedades de esta semana.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-zinc-500">
                <th className="px-4 sm:px-5 py-2.5 font-medium">Área / Pilar</th>
                <th className="px-4 sm:px-5 py-2.5 font-medium">¿Cómo va?</th>
                <th className="px-4 sm:px-5 py-2.5 font-medium">Novedades de la semana</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {areas.map((area) => {
                const status = summary.statuses.find((s) => s.area_id === area.id);
                const areaEntries = summary.entries.filter((e) => e.areaId === area.id);
                return (
                  <tr key={area.id} className="hover:bg-zinc-50/50">
                    <td className="px-4 sm:px-5 py-3">
                      <span className="flex items-center gap-2 font-medium text-zinc-900">
                        <ColorDot color={area.color} />
                        {area.name}
                      </span>
                    </td>
                    <td className="px-4 sm:px-5 py-3">
                      <StatusBadge status={status?.area_status ?? "sin_novedades"} />
                    </td>
                    <td className="px-4 sm:px-5 py-3">
                      {areaEntries.length === 0 ? (
                        <span className="text-zinc-400">—</span>
                      ) : (
                        <ul className="space-y-1.5">
                          {areaEntries.map((e) => (
                            <li key={e.id} className="flex items-start gap-2">
                              <TipoBadge tipo={e.tipo} />
                              <span className="text-zinc-700">
                                <span className="text-xs text-zinc-400">{short(e.date)} </span>
                                {e.whatHappened}
                                {e.nextStep && <span className="mt-0.5 block text-xs text-zinc-500">→ {e.nextStep}</span>}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader title={`Temas abiertos (${summary.openIssues.length})`} />
        <p className="px-4 sm:px-5 pt-3 text-xs text-zinc-500">Dificultades y pedidos de apoyo que aún no están resueltos.</p>
        {summary.openIssues.length === 0 ? (
          <p className="px-4 sm:px-5 py-6 text-sm text-zinc-500">No hay temas abiertos. ¡Todo al día!</p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {summary.openIssues.map((issue) => {
              const daysOpen = Math.max(0, diffDays(today, issue.date));
              return (
                <li key={issue.id} className="flex flex-col gap-2 px-4 sm:px-5 py-3 sm:flex-row sm:items-center sm:gap-4">
                  <div className="w-20 shrink-0 text-xs text-zinc-400">
                    {short(issue.date)}
                    <br />
                    <span className="text-amber-600">{daysOpen === 0 ? "hoy" : `${daysOpen} d abierto`}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="mb-0.5 flex items-center gap-2">
                      <TipoBadge tipo={issue.tipo} />
                      <span className="text-xs text-zinc-500">{issue.areaName}</span>
                    </div>
                    <p className="text-sm text-zinc-800">{issue.whatHappened}</p>
                    {issue.nextStep && <p className="mt-0.5 text-xs text-zinc-500">→ {issue.nextStep}</p>}
                  </div>
                  {writable.has(issue.areaId) && <ResolveButton id={issue.id} />}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

function StatCard({ label, value, tone }: { label: string; value: string | number; tone?: string }) {
  return (
    <div className="card px-4 py-3">
      <p className="mb-0.5 text-xs text-zinc-500">{label}</p>
      <p className={cn("text-xl font-semibold tabular-nums", tone ?? "text-zinc-900")}>{value}</p>
    </div>
  );
}
