import { requireUser } from "@/lib/auth/session";
import { getAreas, getRecentBitacora } from "@/lib/queries/seguimiento";
import { formatKey, todayKey } from "@/lib/dates";
import { BitacoraForm } from "@/components/seguimiento/bitacora-form";
import { StatusBadge, TipoBadge } from "@/components/seguimiento/status-badge";
import { ResolveButton } from "@/components/seguimiento/resolve-button";
import { Card, CardHeader, ColorDot, PageHeader } from "@/components/ui";

export const metadata = { title: "Bitácora" };
export const dynamic = "force-dynamic";

export default async function BitacoraPage() {
  const user = await requireUser();
  const [areas, entries] = await Promise.all([getAreas(), getRecentBitacora(50)]);
  const writableAreas = user.isDirectiva ? areas : areas.filter((a) => user.areaIds.includes(a.id));
  const writable = new Set(writableAreas.map((a) => a.id));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Bitácora" description="Registro de novedades por área." />
      {writableAreas.length > 0 && <BitacoraForm areas={writableAreas} today={todayKey()} />}

      <Card className="overflow-hidden">
        <CardHeader title="Últimas novedades" />
        {entries.length === 0 ? (
          <p className="px-4 sm:px-5 py-8 text-center text-sm text-zinc-500">
            Aún no hay registros. Usa el formulario de arriba para agregar la primera novedad.
          </p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {entries.map((entry) => {
              const isIssue = entry.tipo === "dificultad" || entry.tipo === "pedido_de_apoyo";
              return (
                <li key={entry.id} className="flex flex-col gap-3 px-4 sm:px-5 py-4 sm:flex-row">
                  <div className="shrink-0 text-sm sm:w-28">
                    <p className="font-medium text-zinc-900">
                      {formatKey(entry.date, { day: "2-digit", month: "2-digit", year: "2-digit" })}
                    </p>
                    <p className="text-xs text-zinc-400">Semana {entry.weekNumber ?? "—"}</p>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <ColorDot color={entry.areaColor} className="size-2" />
                      <span className="text-sm font-medium text-zinc-800">{entry.areaName}</span>
                      <TipoBadge tipo={entry.tipo} />
                      {entry.areaStatus && <StatusBadge status={entry.areaStatus} />}
                      {isIssue &&
                        (entry.isResolved ? (
                          <span className="text-xs text-emerald-600">✓ Resuelto</span>
                        ) : writable.has(entry.areaId) ? (
                          <ResolveButton id={entry.id} />
                        ) : (
                          <span className="text-xs text-amber-600">Abierto</span>
                        ))}
                    </div>
                    <p className="text-sm text-zinc-700">{entry.whatHappened}</p>
                    {entry.nextStep && <p className="text-xs text-zinc-500">Siguiente paso: {entry.nextStep}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
