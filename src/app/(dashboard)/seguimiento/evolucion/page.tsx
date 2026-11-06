import Link from "next/link";
import {
  getCurrentCycle,
  getAreas,
  getAreaEvolution,
} from "@/lib/queries/seguimiento";
import { StatusBadge } from "@/components/seguimiento/status-badge";

export const dynamic = "force-dynamic";

const STATUS_COLORS: Record<string, string> = {
  completado: "bg-emerald-500",
  va_bien: "bg-green-400",
  con_dificultades: "bg-amber-400",
  en_riesgo: "bg-red-500",
  sin_novedades: "bg-slate-200",
};

export default async function EvolucionPage() {
  const cycle = await getCurrentCycle();
  const areas = await getAreas();

  if (!cycle) {
    return (
      <div className="p-8">
        <p className="text-amber-700">No hay ciclo activo configurado.</p>
      </div>
    );
  }

  const evolution = await getAreaEvolution(cycle.id);

  // Construir matriz: areaId -> weekNumber -> status
  const matrix = new Map<string, Map<number, string>>();
  let maxWeek = 1;

  for (const row of evolution) {
    if (!matrix.has(row.areaId)) matrix.set(row.areaId, new Map());
    matrix.get(row.areaId)!.set(row.weekNumber, row.status);
    if (row.weekNumber > maxWeek) maxWeek = row.weekNumber;
  }

  const weeks = Array.from({ length: Math.max(maxWeek, 8) }, (_, i) => i + 1);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              Evolución por semana
            </h1>
            <p className="text-sm text-slate-500">{cycle.name}</p>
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
              className="px-3 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              Agenda
            </Link>
            <Link
              href="/seguimiento/evolucion"
              className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 font-medium"
            >
              Evolución
            </Link>
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Leyenda */}
        <div className="flex flex-wrap gap-3 text-xs">
          {[
            ["completado", "Completado"],
            ["va_bien", "Va bien"],
            ["con_dificultades", "Con dificultades"],
            ["en_riesgo", "En riesgo"],
            ["sin_novedades", "Sin novedades"],
          ].map(([key, label]) => (
            <div key={key} className="flex items-center gap-1.5">
              <span
                className={`w-3 h-3 rounded-sm ${STATUS_COLORS[key]}`}
              />
              <span className="text-slate-600">{label}</span>
            </div>
          ))}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50">
                <th className="px-4 py-3 text-left font-medium text-slate-600 sticky left-0 bg-slate-50 min-w-[160px]">
                  Área / Pilar
                </th>
                {weeks.map((w) => (
                  <th
                    key={w}
                    className="px-2 py-3 text-center font-medium text-slate-500 min-w-[48px]"
                  >
                    S{w}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {areas.map((area) => {
                const areaMap = matrix.get(area.id);
                return (
                  <tr key={area.id} className="hover:bg-slate-50/50">
                    <td className="px-4 py-2.5 sticky left-0 bg-white">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: area.color }}
                        />
                        <span className="font-medium text-slate-900 text-sm">
                          {area.name}
                        </span>
                      </div>
                    </td>
                    {weeks.map((w) => {
                      const status = areaMap?.get(w);
                      return (
                        <td key={w} className="px-2 py-2.5 text-center">
                          {status ? (
                            <span
                              className={`inline-block w-6 h-6 rounded-md ${
                                STATUS_COLORS[status] ?? "bg-slate-200"
                              }`}
                              title={status}
                            />
                          ) : (
                            <span className="inline-block w-6 h-6 rounded-md bg-slate-100" />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="text-xs text-slate-500">
          Cada celda muestra el último estado registrado para esa área en esa
          semana. Se actualiza automáticamente cuando registras una novedad con
          cambio de estado en la Bitácora.
        </p>
      </main>
    </div>
  );
}
