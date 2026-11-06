import Link from "next/link";
import {
  getCurrentCycle,
  getAreas,
  getDirectiveAgendaByWeek,
  getPendingDirectiveItems,
} from "@/lib/queries/seguimiento";
import { getWeekNumber } from "@/lib/utils";
import { AgendaForm } from "@/components/seguimiento/agenda-form";
import { AgendaStatusSelect } from "@/components/seguimiento/agenda-status-select";
import { AgendaStatusBadge } from "@/components/seguimiento/status-badge";

export const dynamic = "force-dynamic";

export default async function AgendaPage() {
  const cycle = await getCurrentCycle();
  const areas = await getAreas();

  if (!cycle) {
    return (
      <div className="p-8">
        <p className="text-amber-700">No hay ciclo activo configurado.</p>
      </div>
    );
  }

  const currentWeek = getWeekNumber(new Date(), new Date(cycle.startDate));
  const [agenda, pending] = await Promise.all([
    getDirectiveAgendaByWeek(cycle.id, currentWeek),
    getPendingDirectiveItems(cycle.id, currentWeek),
  ]);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              Agenda de la Directiva
            </h1>
            <p className="text-sm text-slate-500">
              Semana {currentWeek} · {cycle.name}
            </p>
          </div>
          <nav className="flex gap-2 text-sm">
            <Link
              href="/seguimiento"
              className="px-3 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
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
              className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-medium"
            >
              Agenda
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

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <AgendaForm areas={areas} currentWeek={currentWeek} />

        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="px-5 py-3 border-b border-slate-100">
            <h2 className="font-semibold text-slate-900">
              Esta semana ({agenda.length})
            </h2>
          </div>
          {agenda.length === 0 ? (
            <p className="px-5 py-6 text-sm text-slate-500">
              No hay actividades esta semana.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {agenda.map((item) => (
                <div
                  key={item.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center gap-3"
                >
                  <div className="text-sm text-slate-500 w-24 shrink-0">
                    {item.day
                      ? new Date(item.day).toLocaleDateString("es-PE", {
                          day: "2-digit",
                          month: "2-digit",
                        })
                      : "Sin día"}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900">
                      {item.activity}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.responsibleLabel}
                      {item.relatedAreaName
                        ? ` · ${item.relatedAreaName}`
                        : ""}{" "}
                      · {item.tipo}
                    </p>
                    {item.result && (
                      <p className="text-xs text-slate-600 mt-1 bg-slate-50 rounded px-2 py-1">
                        Resultado: {item.result}
                      </p>
                    )}
                  </div>
                  <AgendaStatusSelect
                    id={item.id}
                    currentStatus={item.status}
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        {pending.length > 0 && (
          <section className="bg-white border border-amber-200 rounded-xl overflow-hidden shadow-sm">
            <div className="px-5 py-3 border-b border-amber-100 bg-amber-50">
              <h2 className="font-semibold text-amber-900">
                Pendiente de semanas anteriores ({pending.length})
              </h2>
            </div>
            <div className="divide-y divide-slate-100">
              {pending.map((item) => (
                <div
                  key={item.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center gap-3"
                >
                  <div className="text-xs text-slate-400 w-16">
                    S{item.weekNumber}
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-medium text-slate-900">
                      {item.activity}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.responsibleLabel}
                    </p>
                  </div>
                  <AgendaStatusSelect
                    id={item.id}
                    currentStatus={item.status}
                  />
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
