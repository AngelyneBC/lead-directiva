import { and, eq, gte, isNotNull, lt, sql } from "drizzle-orm";
import { AlertTriangle, CheckCircle2, Clock, Download, FileText, Inbox } from "lucide-react";
import { db } from "@/db";
import { calendars, eventAreas, eventParticipants, events, requests } from "@/db/schema";
import { requireCapability } from "@/lib/auth/session";
import { canSeeMonthlyReport, seesAllAreas } from "@/lib/auth/permissions";
import { periodOfDay, reportLink, shiftPeriod } from "@/lib/reports/monthly";
import { getActiveAreas } from "@/lib/queries/common";
import { getAreaStats } from "@/lib/queries/areas";
import { addDays, startOfDay, todayKey } from "@/lib/dates";
import { REQUEST_STATUS } from "@/lib/labels";
import { Card, CardHeader, PageHeader, Tabs } from "@/components/ui";

export const metadata = { title: "Reportes" };

// Estados (paleta de estado, siempre con etiqueta + número)
const SEG = {
  done: { label: "Completadas", color: "#0ca30c" },
  progress: { label: "En proceso / revisión", color: "#6366f1" },
  pending: { label: "Pendientes", color: "#a1a1aa" },
  overdue: { label: "Vencidas", color: "#d03b3b" },
} as const;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const { range: r } = await searchParams;
  const user = await requireCapability("reports");
  const range = r === "90" || r === "365" ? r : "30";
  const today = todayKey();
  const from = startOfDay(addDays(today, -Number(range)));
  const now = new Date();

  const [allAreas, stats, attendance, reqStatus] = await Promise.all([
    getActiveAreas(),
    getAreaStats(today),
    db
      .select({
        areaId: sql<string>`coalesce(${eventAreas.areaId}, ${calendars.areaId})`,
        events: sql<number>`count(distinct ${events.id})::int`,
        recorded: sql<number>`count(${eventParticipants.attendance})::int`,
        present: sql<number>`count(*) filter (where ${eventParticipants.attendance} in ('presente','tarde'))::int`,
      })
      .from(events)
      .innerJoin(calendars, eq(calendars.id, events.calendarId))
      .leftJoin(eventAreas, eq(eventAreas.eventId, events.id))
      .leftJoin(eventParticipants, eq(eventParticipants.eventId, events.id))
      .where(and(gte(events.startAt, from), lt(events.startAt, now), isNotNull(sql`coalesce(${eventAreas.areaId}, ${calendars.areaId})`)))
      .groupBy(sql`coalesce(${eventAreas.areaId}, ${calendars.areaId})`),
    db
      .select({ status: requests.status, n: sql<number>`count(*)::int` })
      .from(requests)
      .where(gte(requests.createdAt, from))
      .groupBy(requests.status),
  ]);

  // Líderes y sublíderes: solo sus áreas. La directiva ve todas.
  const areas = seesAllAreas(user) ? allAreas : allAreas.filter((a) => user.leadAreaIds.includes(a.id));
  const rows = areas.map((a) => {
    const s = stats.taskRows.find((t) => t.areaId === a.id);
    const total = s?.total ?? 0;
    const done = s?.done ?? 0;
    const overdue = s?.overdue ?? 0;
    const progress = s?.inProgress ?? 0;
    const pending = Math.max(0, total - done - progress - overdue);
    const att = attendance.find((x) => x.areaId === a.id);
    return {
      ...a,
      total,
      seg: { done, progress, pending, overdue },
      pct: total ? Math.round((done / total) * 100) : 0,
      events: att?.events ?? 0,
      attendance: att && att.recorded ? Math.round((att.present / att.recorded) * 100) : null,
    };
  });
  const totals = rows.reduce(
    (acc, r) => ({
      total: acc.total + r.total,
      done: acc.done + r.seg.done,
      overdue: acc.overdue + r.seg.overdue,
    }),
    { total: 0, done: 0, overdue: 0 }
  );
  const openReq = reqStatus.filter((x) => x.status === "pendiente" || x.status === "en_proceso").reduce((a, b) => a + b.n, 0);
  const max = Math.max(1, ...rows.map((r) => r.total));

  return (
    <div className="space-y-6">
      <PageHeader title="Reportes" description="Avance de las áreas: tareas, asistencia y solicitudes.">
        <div className="mt-4">
          <Tabs
            active={range}
            items={[
              { key: "30", label: "Últimos 30 días", href: "/reportes?range=30" },
              { key: "90", label: "90 días", href: "/reportes?range=90" },
              { key: "365", label: "Año", href: "/reportes?range=365" },
            ]}
          />
        </div>
      </PageHeader>

      {canSeeMonthlyReport(user) && <MonthlyReports today={today} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<CheckCircle2 className="size-5 text-[#0ca30c]" />} label="Avance general" value={`${totals.total ? Math.round((totals.done / totals.total) * 100) : 0}%`} hint={`${totals.done} de ${totals.total} tareas`} />
        <Stat icon={<AlertTriangle className="size-5 text-[#d03b3b]" />} label="Tareas vencidas" value={String(totals.overdue)} hint="en todas las áreas" />
        <Stat icon={<Clock className="size-5 text-brand-600" />} label="Eventos realizados" value={String(rows.reduce((a, r) => a + r.events, 0))} hint={`últimos ${range} días`} />
        <Stat icon={<Inbox className="size-5 text-zinc-400" />} label="Solicitudes abiertas" value={String(openReq)} hint={`creadas en ${range} días`} />
      </div>

      <Card>
        <CardHeader title="Tareas por área" />
        <div className="p-5">
          <ul className="mb-5 flex flex-wrap gap-x-5 gap-y-2" aria-label="Leyenda">
            {Object.values(SEG).map((s) => (
              <li key={s.label} className="flex items-center gap-1.5 text-xs text-zinc-600">
                <span className="size-2.5 rounded-sm" style={{ backgroundColor: s.color }} />
                {s.label}
              </li>
            ))}
          </ul>
          <div className="space-y-4">
            {rows.map((r) => (
              <div key={r.id} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 sm:grid-cols-[12rem_1fr_7rem]">
                <span className="flex items-center gap-2 truncate text-sm text-zinc-700">
                  <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: r.color }} />
                  <span className="truncate">{r.name}</span>
                </span>
                <div className="h-5">
                  {r.total === 0 ? (
                    <span className="text-xs text-zinc-400">Sin tareas</span>
                  ) : (
                    <div className="flex h-5 gap-[2px]" style={{ width: `${Math.max(8, (r.total / max) * 100)}%` }}>
                      {(Object.keys(SEG) as (keyof typeof SEG)[]).map((k) =>
                        r.seg[k] > 0 ? (
                          <div
                            key={k}
                            title={`${r.name} · ${SEG[k].label}: ${r.seg[k]}`}
                            className="h-full first:rounded-l last:rounded-r hover:opacity-80"
                            style={{ width: `${(r.seg[k] / r.total) * 100}%`, backgroundColor: SEG[k].color }}
                          />
                        ) : null
                      )}
                    </div>
                  )}
                </div>
                <span className="text-right text-xs text-zinc-500 tabular-nums">
                  <span className="font-semibold text-zinc-900">{r.pct}%</span> · {r.seg.done}/{r.total}
                  {r.seg.overdue > 0 && <span className="block text-[#b42f2f]">{r.seg.overdue} vencidas</span>}
                </span>
              </div>
            ))}
          </div>
        </div>
        <details className="border-t border-zinc-100">
          <summary className="cursor-pointer px-4 sm:px-5 py-3 text-xs font-medium text-zinc-500 hover:text-zinc-800">Ver como tabla</summary>
          <div className="overflow-x-auto px-4 sm:px-5 pb-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-zinc-500">
                  <th className="py-2 font-medium">Área</th>
                  <th className="py-2 text-right font-medium">Total</th>
                  <th className="py-2 text-right font-medium">Completadas</th>
                  <th className="py-2 text-right font-medium">En proceso</th>
                  <th className="py-2 text-right font-medium">Pendientes</th>
                  <th className="py-2 text-right font-medium">Vencidas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 tabular-nums">
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2">{r.name}</td>
                    <td className="py-2 text-right">{r.total}</td>
                    <td className="py-2 text-right">{r.seg.done}</td>
                    <td className="py-2 text-right">{r.seg.progress}</td>
                    <td className="py-2 text-right">{r.seg.pending}</td>
                    <td className="py-2 text-right">{r.seg.overdue}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={`Asistencia a eventos (${range} días)`} />
          <div className="space-y-3 p-5">
            {rows.map((r) => (
              <div key={r.id} className="grid grid-cols-[minmax(0,9rem)_1fr_5.5rem] items-center gap-3">
                <span className="truncate text-sm text-zinc-700">{r.name}</span>
                <div className="h-2.5 rounded-full bg-zinc-100">
                  {r.attendance !== null && (
                    <div
                      className="h-2.5 rounded-full bg-brand-600"
                      style={{ width: `${Math.max(2, r.attendance)}%` }}
                      title={`${r.name}: ${r.attendance}% de asistencia`}
                    />
                  )}
                </div>
                <span className="text-right text-xs text-zinc-500 tabular-nums">
                  {r.attendance === null ? "sin registro" : <span className="font-semibold text-zinc-900">{r.attendance}%</span>}
                  <span className="block text-[11px] text-zinc-400">{r.events} eventos</span>
                </span>
              </div>
            ))}
            <p className="pt-1 text-xs text-zinc-400">Porcentaje de personas presentes o que llegaron tarde, sobre la asistencia registrada.</p>
          </div>
        </Card>

        <Card>
          <CardHeader title={`Solicitudes por estado (${range} días)`} />
          <ul className="divide-y divide-zinc-100">
            {(Object.keys(REQUEST_STATUS) as (keyof typeof REQUEST_STATUS)[]).map((s) => {
              const n = reqStatus.find((x) => x.status === s)?.n ?? 0;
              return (
                <li key={s} className="flex items-center justify-between px-4 sm:px-5 py-2.5">
                  <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${REQUEST_STATUS[s].cls}`}>{REQUEST_STATUS[s].label}</span>
                  <span className="text-sm font-semibold tabular-nums">{n}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function Stat({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: string; hint: string }) {
  return (
    <div className="card p-4">
      {icon}
      <p className="mt-3 text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs font-medium text-zinc-600">{label}</p>
      <p className="text-[11px] text-zinc-400">{hint}</p>
    </div>
  );
}

/** Descarga de la bitácora mensual en PDF (Presidencia, Vicepresidencia, Chief of Staff) */
function MonthlyReports({ today }: { today: string }) {
  const current = periodOfDay(today);
  const months = Array.from({ length: 7 }, (_, i) => shiftPeriod(current, -i));
  return (
    <Card id="bitacora-mensual" className="scroll-mt-20">
      <CardHeader title="Bitácora mensual (PDF)" />
      <p className="px-4 sm:px-5 pt-3 text-xs text-zinc-500">
        El día 1 de cada mes llega un correo a Presidencia, Vicepresidencia y Chief of Staff con el enlace al reporte del mes
        anterior.
      </p>
      <ul className="divide-y divide-zinc-100">
        {months.map((p, i) => (
          <li key={p.key} className="flex items-center justify-between gap-3 px-4 sm:px-5 py-2.5">
            <span className="flex min-w-0 items-center gap-2 text-sm text-zinc-800">
              <FileText className="size-4 shrink-0 text-zinc-400" />
              <span className="truncate">{p.title}</span>
              {i === 0 && <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[11px] text-zinc-500">En curso</span>}
            </span>
            <a
              href={reportLink(p)}
              target="_blank"
              rel="noopener"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium shadow-xs hover:bg-zinc-50"
            >
              <Download className="size-3.5" />
              Descargar
            </a>
          </li>
        ))}
      </ul>
    </Card>
  );
}
