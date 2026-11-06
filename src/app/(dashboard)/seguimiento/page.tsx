import Link from "next/link";
import {
  getCurrentCycle,
  getWeeklySummary,
  getAreas,
} from "@/lib/queries/seguimiento";
import { getWeekNumber } from "@/lib/utils";
import { StatusBadge, TipoBadge, AgendaStatusBadge } from "@/components/seguimiento/status-badge";
import { BitacoraForm } from "@/components/seguimiento/bitacora-form";
import { ResolveButton } from "@/components/seguimiento/resolve-button";

export const dynamic = "force-dynamic";

export default async function SeguimientoPage() {
  const cycle = await getCurrentCycle();
  const areas = await getAreas();

  if (!cycle) {
    return (
      <div className="p-8 max-w-3xl mx-auto">
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 text-amber-900">
          <h2 className="font-semibold text-lg mb-2">No hay ciclo activo</h2>
          <p className="text-sm">
            Configura un ciclo en la base de datos (tabla <code>cycles</code>) y
            márcalo como <code>is_current = true</code>.
          </p>
        </div>
      </div>
    );
  }

  const today = new Date();
  const currentWeek = getWeekNumber(today, new Date(cycle.startDate));
  const summary = await getWeeklySummary(cycle.id, currentWeek);

  // Fechas de la semana
  const weekStart = new Date(cycle.startDate);
  weekStart.setDate(weekStart.getDate() + (currentWeek - 1) * 7);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);

  const formatShort = (d: Date) =>
    d.toLocaleDateString("es-PE", { day: "2-digit", month: "2-digit" });

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              Seguimiento · LEAD at ULima
            </h1>
            <p className="text-sm text-slate-500">
              {cycle.name} · Semana {currentWeek} ({formatShort(weekStart)} –{" "}
              {formatShort(weekEnd)})
            </p>
          </div>
          <nav className="flex gap-2 text-sm">
            <Link
              href="/seguimiento"
              className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-medium"
            >
              Resumen
            </Link>
            <Link
              href="/seguimiento/bitacora"
              className="px-3 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              Bitácora
            </Link>
            <Link
              href="/seguimiento/agenda"
              className="px-3 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              Agenda Directiva
            </Link>
            <Link
              href="/seguimiento/evolucion"
              className="px-3 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              Evolución
            </Link>
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Stats rápidas */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard
            label="Áreas con novedades"
            value={`${summary.stats.areasWithNews} de ${summary.stats.totalAreas}`}
          />
          <StatCard
            label="Completado / Va bien"
            value={String(summary.stats.completadoOVaBien)}
            accent="emerald"
          />
          <StatCard
            label="Con dificultades"
            value={String(summary.stats.conDificultades)}
            accent="amber"
          />
          <StatCard
            label="En riesgo"
            value={String(summary.stats.enRiesgo)}
            accent="red"
          />
        </div>

        {/* Formulario rápida */}
        <BitacoraForm areas={areas} />

        {/* Agenda de la directiva */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">
              Agenda de la directiva · Semana {currentWeek}
              <span className="ml-2 text-sm font-normal text-slate-500">
                ({summary.stats.agendaDone} de {summary.stats.agendaTotal}{" "}
                hechas)
              </span>
            </h2>
            <Link
              href="/seguimiento/agenda"
              className="text-sm text-blue-600 hover:underline"
            >
              Ver / agregar →
            </Link>
          </div>
          {summary.agenda.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500">
              No hay actividades registradas esta semana.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {summary.agenda.map((item) => (
                <div
                  key={item.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4"
                >
                  <div className="text-sm text-slate-500 w-24 shrink-0">
                    {item.day
                      ? new Date(item.day).toLocaleDateString("es-PE", {
                          day: "2-digit",
                          month: "2-digit",
                        })
                      : "—"}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900">
                      {item.activity}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.responsibleLabel}
                      {item.relatedAreaName
                        ? ` · ${item.relatedAreaName}`
                        : ""}
                    </p>
                  </div>
                  <AgendaStatusBadge status={item.status} />
                </div>
              ))}
            </div>
          )}

          {summary.pending.length > 0 && (
            <div className="border-t border-slate-100 bg-amber-50/50 px-5 py-3">
              <p className="text-xs font-medium text-amber-800 mb-2">
                Pendiente de semanas anteriores ({summary.pending.length})
              </p>
              {summary.pending.map((item) => (
                <div
                  key={item.id}
                  className="text-sm text-slate-700 py-1 flex items-center gap-2"
                >
                  <span className="text-xs text-slate-400">
                    S{item.weekNumber}
                  </span>
                  <span>{item.activity}</span>
                  <AgendaStatusBadge status={item.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Estado de las áreas */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="px-5 py-3 border-b border-slate-100">
            <h2 className="font-semibold text-slate-900">
              Estado de las áreas · Semana {currentWeek}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Último estado registrado. Las novedades de la semana aparecen
              abajo.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-left text-xs text-slate-500">
                  <th className="px-5 py-2.5 font-medium">Área / Pilar</th>
                  <th className="px-5 py-2.5 font-medium">¿Cómo va?</th>
                  <th className="px-5 py-2.5 font-medium">Novedades de la semana</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {areas.map((area) => {
                  const status = summary.statuses.find(
                    (s) => s.area_id === area.id
                  );
                  const areaEntries = summary.entries.filter(
                    (e) => e.areaId === area.id
                  );
                  return (
                    <tr key={area.id} className="hover:bg-slate-50/50">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: area.color }}
                          />
                          <span className="font-medium text-slate-900">
                            {area.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        {status ? (
                          <StatusBadge status={status.area_status} />
                        ) : (
                          <StatusBadge status="sin_novedades" />
                        )}
                      </td>
                      <td className="px-5 py-3">
                        {areaEntries.length === 0 ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <ul className="space-y-1.5">
                            {areaEntries.map((e) => (
                              <li key={e.id} className="flex items-start gap-2">
                                <TipoBadge tipo={e.tipo} />
                                <span className="text-slate-700">
                                  <span className="text-slate-400 text-xs">
                                    {new Date(e.date).toLocaleDateString(
                                      "es-PE",
                                      { day: "2-digit", month: "2-digit" }
                                    )}{" "}
                                  </span>
                                  {e.whatHappened}
                                  {e.nextStep && (
                                    <span className="block text-xs text-slate-500 mt-0.5">
                                      → {e.nextStep}
                                    </span>
                                  )}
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
        </section>

        {/* Temas abiertos */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="px-5 py-3 border-b border-slate-100">
            <h2 className="font-semibold text-slate-900">
              Temas abiertos
              <span className="ml-2 text-sm font-normal text-slate-500">
                ({summary.openIssues.length})
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Dificultades y pedidos de apoyo que aún no están resueltos.
            </p>
          </div>
          {summary.openIssues.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500">
              No hay temas abiertos. ¡Todo al día!
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {summary.openIssues.map((issue) => {
                const daysOpen = Math.floor(
                  (Date.now() - new Date(issue.date).getTime()) /
                    (1000 * 60 * 60 * 24)
                );
                return (
                  <div
                    key={issue.id}
                    className="px-5 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4"
                  >
                    <div className="text-xs text-slate-400 w-20 shrink-0">
                      {new Date(issue.date).toLocaleDateString("es-PE", {
                        day: "2-digit",
                        month: "2-digit",
                      })}
                      <br />
                      <span className="text-amber-600">{daysOpen}d abierto</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <TipoBadge tipo={issue.tipo} />
                        <span className="text-xs text-slate-500">
                          {issue.areaName}
                        </span>
                      </div>
                      <p className="text-sm text-slate-800">
                        {issue.whatHappened}
                      </p>
                      {issue.nextStep && (
                        <p className="text-xs text-slate-500 mt-0.5">
                          → {issue.nextStep}
                        </p>
                      )}
                    </div>
                    <ResolveButton id={issue.id} />
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

function StatCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: "emerald" | "amber" | "red";
}) {
  const colors = {
    emerald: "text-emerald-700",
    amber: "text-amber-700",
    red: "text-red-700",
  };
  return (
    <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-sm">
      <p className="text-xs text-slate-500 mb-0.5">{label}</p>
      <p
        className={`text-xl font-semibold ${
          accent ? colors[accent] : "text-slate-900"
        }`}
      >
        {value}
      </p>
    </div>
  );
}
