import { requireUser } from "@/lib/auth/session";
import {
  getAreas,
  getCurrentCycle,
  getDirectiveAgendaByWeek,
  getPendingDirectiveItems,
} from "@/lib/queries/seguimiento";
import { cycleWeek, formatKey, todayKey } from "@/lib/dates";
import { AGENDA_TIPO } from "@/lib/labels";
import { AgendaForm } from "@/components/seguimiento/agenda-form";
import { AgendaStatusSelect } from "@/components/seguimiento/agenda-status-select";
import { AgendaStatusBadge } from "@/components/seguimiento/status-badge";
import { NoCycle } from "@/components/seguimiento/no-cycle";
import { Card, CardHeader, PageHeader } from "@/components/ui";

export const metadata = { title: "Agenda de la directiva" };
export const dynamic = "force-dynamic";

export default async function AgendaPage() {
  const user = await requireUser();
  const [cycle, areas] = await Promise.all([getCurrentCycle(), getAreas()]);
  if (!cycle) return <NoCycle />;

  const currentWeek = Math.max(1, cycleWeek(todayKey(), cycle.startDate));
  const [agenda, pending] = await Promise.all([
    getDirectiveAgendaByWeek(cycle.id, currentWeek),
    getPendingDirectiveItems(cycle.id, currentWeek),
  ]);
  const canEdit = user.isDirectiva;

  const status = (item: { id: string; status: string }) =>
    canEdit ? <AgendaStatusSelect id={item.id} currentStatus={item.status} /> : <AgendaStatusBadge status={item.status} />;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Agenda de la directiva" description={`Semana ${currentWeek} · ${cycle.name}`} />
      {canEdit && <AgendaForm areas={areas} currentWeek={currentWeek} />}

      <Card className="overflow-hidden">
        <CardHeader title={`Esta semana (${agenda.length})`} />
        {agenda.length === 0 ? (
          <p className="px-4 sm:px-5 py-6 text-sm text-zinc-500">No hay actividades esta semana.</p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {agenda.map((item) => (
              <li key={item.id} className="flex flex-col gap-3 px-4 sm:px-5 py-3 sm:flex-row sm:items-center">
                <span className="w-24 shrink-0 text-sm text-zinc-500">
                  {item.day ? formatKey(item.day, { weekday: "short", day: "2-digit", month: "2-digit" }) : "Sin día"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-zinc-900">{item.activity}</p>
                  <p className="text-xs text-zinc-500">
                    {[item.responsibleLabel, item.relatedAreaName, AGENDA_TIPO[item.tipo]].filter(Boolean).join(" · ")}
                  </p>
                  {item.result && (
                    <p className="mt-1 rounded bg-zinc-50 px-2 py-1 text-xs text-zinc-600">Resultado: {item.result}</p>
                  )}
                </div>
                {status(item)}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {pending.length > 0 && (
        <Card className="overflow-hidden border-amber-200">
          <CardHeader title={`Pendiente de semanas anteriores (${pending.length})`} className="bg-amber-50" />
          <ul className="divide-y divide-zinc-100">
            {pending.map((item) => (
              <li key={item.id} className="flex flex-col gap-3 px-4 sm:px-5 py-3 sm:flex-row sm:items-center">
                <span className="w-16 text-xs text-zinc-400">S{item.weekNumber}</span>
                <div className="flex-1">
                  <p className="text-sm font-medium text-zinc-900">{item.activity}</p>
                  <p className="text-xs text-zinc-500">{item.responsibleLabel}</p>
                </div>
                {status(item)}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
