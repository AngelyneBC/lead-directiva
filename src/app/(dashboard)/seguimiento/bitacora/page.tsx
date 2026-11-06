import Link from "next/link";
import { getAreas, getRecentBitacora } from "@/lib/queries/seguimiento";
import { BitacoraForm } from "@/components/seguimiento/bitacora-form";
import { StatusBadge, TipoBadge } from "@/components/seguimiento/status-badge";
import { ResolveButton } from "@/components/seguimiento/resolve-button";

export const dynamic = "force-dynamic";

export default async function BitacoraPage() {
  const [areas, entries] = await Promise.all([
    getAreas(),
    getRecentBitacora(50),
  ]);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Bitácora</h1>
            <p className="text-sm text-slate-500">
              Registro de novedades por área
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
              className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-medium"
            >
              Bitácora
            </Link>
            <Link
              href="/seguimiento/agenda"
              className="px-3 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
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
        <BitacoraForm areas={areas} />

        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="px-5 py-3 border-b border-slate-100">
            <h2 className="font-semibold text-slate-900">
              Últimas novedades
            </h2>
          </div>

          {entries.length === 0 ? (
            <p className="px-5 py-8 text-sm text-slate-500 text-center">
              Aún no hay registros. Usa el formulario de arriba para agregar la
              primera novedad.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {entries.map((entry) => (
                <div
                  key={entry.id}
                  className="px-5 py-4 flex flex-col sm:flex-row gap-3"
                >
                  <div className="sm:w-28 shrink-0 text-sm">
                    <p className="font-medium text-slate-900">
                      {new Date(entry.date).toLocaleDateString("es-PE", {
                        day: "2-digit",
                        month: "2-digit",
                        year: "2-digit",
                      })}
                    </p>
                    <p className="text-xs text-slate-400">
                      Semana {entry.weekNumber ?? "—"}
                    </p>
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: entry.areaColor }}
                      />
                      <span className="text-sm font-medium text-slate-800">
                        {entry.areaName}
                      </span>
                      <TipoBadge tipo={entry.tipo} />
                      {entry.areaStatus && (
                        <StatusBadge status={entry.areaStatus} />
                      )}
                      {entry.tipo === "dificultad" ||
                      entry.tipo === "pedido_de_apoyo" ? (
                        entry.isResolved ? (
                          <span className="text-xs text-emerald-600">
                            ✓ Resuelto
                          </span>
                        ) : (
                          <ResolveButton id={entry.id} />
                        )
                      ) : null}
                    </div>
                    <p className="text-sm text-slate-700">{entry.whatHappened}</p>
                    {entry.nextStep && (
                      <p className="text-xs text-slate-500">
                        Siguiente paso: {entry.nextStep}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
