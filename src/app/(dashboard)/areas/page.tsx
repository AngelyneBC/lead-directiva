import Link from "next/link";
import { redirect } from "next/navigation";
import { LayoutGrid } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getActiveAreas } from "@/lib/queries/common";
import { DIRECTIVA_SLUG, getAreaMembers, getAreaStats, getAreasWeekly, getDirectivaMembers } from "@/lib/queries/areas";
import { canSeeAreaDetail, canSeeAreaSummary, seesAllAreas } from "@/lib/auth/permissions";
import { AreaWeekStrip, lastAreaStatus } from "@/components/areas/area-summary";
import { StatusBadge } from "@/components/seguimiento/status-badge";
import { todayKey } from "@/lib/dates";
import { AvatarStack, Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Áreas" };

export default async function AreasPage() {
  const user = await requireUser();
  const [allAreas, members, stats, weekly] = await Promise.all([
    getActiveAreas(),
    getAreaMembers(),
    getAreaStats(todayKey()),
    getAreasWeekly(),
  ]);
  // Directiva Superior: sus integrantes son Presidencia, VP y Chief of Staff (roles sin área)
  const dirArea = allAreas.find((a) => a.slug === DIRECTIVA_SLUG);
  if (dirArea) members.push(...(await getDirectivaMembers(dirArea.id)));
  // Directiva: todo. Líderes y sublíderes: detalle de su área y resumen de las demás. Voluntarias: resumen de la suya.
  const areas = allAreas.filter((a) => canSeeAreaSummary(user, a.id));
  // Voluntaria con una sola área: directo a la vista de su área (sin la lista de una tarjeta)
  if (!seesAllAreas(user) && user.leadAreaIds.length === 0 && areas.length === 1) redirect(`/areas/${areas[0].slug}`);
  const description = seesAllAreas(user)
    ? "Equipos, pendientes y próximas actividades de cada área."
    : user.leadAreaIds.length
      ? "El detalle de tu área y el estado semanal de las demás."
      : "Resumen del estado de tu área.";

  return (
    <div>
      <PageHeader title="Áreas" description={description} />
      {areas.length === 0 ? (
        <Card>
          <EmptyState icon={<LayoutGrid className="size-10" />} title="No hay áreas configuradas" />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {areas.map((a) => {
            const team = members.filter((m) => m.areaId === a.id);
            const isDir = a.slug === DIRECTIVA_SLUG;
            const leaders = team.filter((m) => m.role === (isDir ? "presidencia" : "lider"));
            const s = stats.taskRows.find((t) => t.areaId === a.id);
            const ev = stats.eventRows.find((e) => e.areaId === a.id)?.n ?? 0;
            const mine = user.areaIds.includes(a.id);
            const detail = canSeeAreaDetail(user, a.id);
            const status = lastAreaStatus(weekly, a.id);
            return (
              <Link key={a.id} href={`/areas/${a.slug}`} className="card group overflow-hidden transition hover:border-zinc-300 hover:shadow-sm">
                <div className="h-1.5" style={{ backgroundColor: a.color }} />
                <div className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold text-zinc-900">{a.name}</h2>
                    {mine && <span className="rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700">Tu área</span>}
                  </div>
                  <p className="mt-1 truncate text-xs text-zinc-500">
                    {leaders.length ? `${isDir ? "Presidencia" : "Líder"}: ${leaders.map((l) => l.fullName).join(", ")}` : "Sin líder asignado"}
                  </p>
                  {detail ? (
                  <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-zinc-50 py-2">
                      <p className="text-lg font-semibold tabular-nums">{s?.open ?? 0}</p>
                      <p className="text-[11px] text-zinc-500">Pendientes</p>
                    </div>
                    <div className="rounded-lg bg-zinc-50 py-2">
                      <p className={`text-lg font-semibold tabular-nums ${s?.overdue ? "text-red-600" : ""}`}>{s?.overdue ?? 0}</p>
                      <p className="text-[11px] text-zinc-500">Vencidas</p>
                    </div>
                    <div className="rounded-lg bg-zinc-50 py-2">
                      <p className="text-lg font-semibold tabular-nums">{ev}</p>
                      <p className="text-[11px] text-zinc-500">Eventos</p>
                    </div>
                  </div>
                  ) : (
                    <div className="mt-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-zinc-500">Estado actual</span>
                        {status ? <StatusBadge status={status} /> : <span className="text-xs text-zinc-400">Sin registro</span>}
                      </div>
                      <AreaWeekStrip weekly={weekly} areaId={a.id} compact />
                    </div>
                  )}
                  <div className="mt-4 flex items-center justify-between">
                    <AvatarStack
                      people={team.map((m) => ({ id: m.userId, fullName: m.fullName, avatarUrl: m.avatarUrl }))}
                      max={5}
                    />
                    <span className="text-xs text-zinc-400">{team.length} integrantes</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
