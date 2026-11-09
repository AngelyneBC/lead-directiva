import { AREA_STATUS } from "@/lib/labels";
import type { AreasWeekly } from "@/lib/queries/areas";
import { cn } from "@/lib/utils";
import type { AreaStatus } from "@/types";

type Status = keyof typeof AREA_STATUS;

/** Último estado registrado del área hasta la semana actual */
export function lastAreaStatus(weekly: AreasWeekly | null, areaId: string): AreaStatus | null {
  const map = weekly?.byArea.get(areaId);
  if (!map) return null;
  for (let w = weekly!.currentWeek; w >= 1; w--) if (map.get(w)) return map.get(w)!;
  return null;
}

export function StatusLegend({ className }: { className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-3 text-xs", className)} aria-label="Leyenda">
      {(Object.keys(AREA_STATUS) as Status[]).map((k) => (
        <li key={k} className="flex items-center gap-1.5">
          <span className={cn("size-3 rounded-sm", AREA_STATUS[k].cell)} />
          <span className="text-zinc-600">{AREA_STATUS[k].label}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Fila de semanas del ciclo con el estado del área (como "Evolución por semana").
 * `compact`: versión pequeña para las tarjetas.
 */
export function AreaWeekStrip({ weekly, areaId, compact }: { weekly: AreasWeekly | null; areaId: string; compact?: boolean }) {
  if (!weekly) return <p className="text-xs text-zinc-400">No hay un ciclo activo.</p>;
  const map = weekly.byArea.get(areaId);
  const weeks = compact ? weekly.weeks.filter((w) => w <= Math.max(weekly.currentWeek, 1)).slice(-8) : weekly.weeks;
  return (
    <div className="overflow-x-auto">
      <div className="flex gap-1.5">
        {weeks.map((w) => {
          const st = map?.get(w);
          return (
            <div key={w} className="flex flex-col items-center gap-1">
              <span
                title={`Semana ${w}: ${st ? AREA_STATUS[st].label : "Sin registro"}`}
                className={cn(
                  "rounded-md",
                  compact ? "size-5" : "size-8",
                  st ? AREA_STATUS[st].cell : "bg-zinc-100",
                  w === weekly.currentWeek && "ring-2 ring-brand-500 ring-offset-1"
                )}
              />
              <span className={cn("text-[10px] tabular-nums", w === weekly.currentWeek ? "font-semibold text-brand-700" : "text-zinc-400")}>
                S{w}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
