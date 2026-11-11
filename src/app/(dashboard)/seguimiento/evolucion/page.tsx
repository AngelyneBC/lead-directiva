import { requireCapability } from "@/lib/auth/session";
import { getAreaEvolution, getAreas, getCurrentCycle } from "@/lib/queries/seguimiento";
import { cycleWeek, todayKey } from "@/lib/dates";
import { AREA_STATUS } from "@/lib/labels";
import { NoCycle } from "@/components/seguimiento/no-cycle";
import { Card, ColorDot, PageHeader } from "@/components/ui";
import { cn } from "@/lib/utils";

export const metadata = { title: "Evolución por semana" };
export const dynamic = "force-dynamic";

type Status = keyof typeof AREA_STATUS;

export default async function EvolucionPage() {
  await requireCapability("seguimiento");
  const [cycle, areas] = await Promise.all([getCurrentCycle(), getAreas()]);
  if (!cycle) return <NoCycle />;

  const evolution = await getAreaEvolution(cycle.id);
  const currentWeek = cycleWeek(todayKey(), cycle.startDate);

  // Matriz: área → semana → estado
  const matrix = new Map<string, Map<number, Status>>();
  let maxWeek = Math.max(1, currentWeek);
  for (const row of evolution) {
    if (!matrix.has(row.areaId)) matrix.set(row.areaId, new Map());
    matrix.get(row.areaId)!.set(row.weekNumber, row.status);
    maxWeek = Math.max(maxWeek, row.weekNumber);
  }
  const weeks = Array.from({ length: Math.max(maxWeek, 8) }, (_, i) => i + 1);

  return (
    <div className="space-y-6">
      <PageHeader title="Evolución por semana" description={cycle.name} />

      <ul className="flex flex-wrap gap-3 text-xs" aria-label="Leyenda">
        {(Object.keys(AREA_STATUS) as Status[]).map((k) => (
          <li key={k} className="flex items-center gap-1.5">
            <span className={cn("size-3 rounded-sm", AREA_STATUS[k].cell)} />
            <span className="text-zinc-600">{AREA_STATUS[k].label}</span>
          </li>
        ))}
      </ul>

      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-zinc-50">
              <th className="sticky left-0 min-w-[160px] bg-zinc-50 px-4 py-3 text-left font-medium text-zinc-600">Área / Pilar</th>
              {weeks.map((w) => (
                <th
                  key={w}
                  className={cn("min-w-[48px] px-2 py-3 text-center font-medium text-zinc-500", w === currentWeek && "text-brand-700")}
                >
                  S{w}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {areas.map((area) => {
              const areaMap = matrix.get(area.id);
              return (
                <tr key={area.id} className="hover:bg-zinc-50/50">
                  <td className="sticky left-0 bg-white px-4 py-2.5">
                    <span className="flex items-center gap-2 text-sm font-medium text-zinc-900">
                      <ColorDot color={area.color} />
                      {area.name}
                    </span>
                  </td>
                  {weeks.map((w) => {
                    const status = areaMap?.get(w);
                    return (
                      <td key={w} className="px-2 py-2.5 text-center">
                        <span
                          className={cn("inline-block size-6 rounded-md", status ? AREA_STATUS[status].cell : "bg-zinc-100")}
                          title={`S${w}: ${status ? AREA_STATUS[status].label : "Sin registro"}`}
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      <p className="text-xs text-zinc-500">
        Cada celda muestra el último estado registrado para esa área en esa semana. Se actualiza al registrar una novedad con
        estado en la Bitácora.
      </p>
    </div>
  );
}
