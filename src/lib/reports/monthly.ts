/**
 * Bitácora mensual de la directiva: reúne lo que pasó en un mes calendario (hora de Lima).
 *
 * Todo se calcula con fechas (creación, cierre, vencimiento, decisión), así que el reporte de un mes
 * ya cerrado sale igual cada vez que se descarga, salvo que alguien edite o borre registros antiguos.
 */
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { addDays, addMonths, cycleWeek, cycleWeekStart, startOfDay, todayKey } from "@/lib/dates";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import type { AgendaEstado, AgendaTipo, AreaStatus, NovedadTipo, UserRole } from "@/types";

/* ───────────── Periodo ───────────── */

const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** "presidencia,chief_of_staff" → "Presidencia, Chief of Staff" (sin repetidos) */
function roleNames(list: string | null) {
  if (!list) return "";
  return [...new Set(list.split(",").filter(Boolean))].map((r) => ROLE_LABELS[r as UserRole] ?? r).join(", ");
}

export type Period = {
  /** "2026-10" */
  key: string;
  /** Primer día (YYYY-MM-DD) */
  startKey: string;
  /** Primer día del mes siguiente (exclusivo) */
  endKey: string;
  /** Último día del mes */
  lastKey: string;
  start: Date;
  end: Date;
  /** "octubre de 2026" */
  label: string;
  /** "Octubre 2026" */
  title: string;
};

export function periodFromKey(key: string): Period | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(key);
  if (!m) return null;
  const startKey = `${key}-01`;
  const endKey = addMonths(startKey, 1);
  const month = MONTHS[Number(m[2]) - 1];
  return {
    key,
    startKey,
    endKey,
    lastKey: addDays(endKey, -1),
    start: startOfDay(startKey),
    end: startOfDay(endKey),
    label: `${month} de ${m[1]}`,
    title: `${month[0].toUpperCase()}${month.slice(1)} ${m[1]}`,
  };
}

export const periodOfDay = (dayKey: string) => periodFromKey(dayKey.slice(0, 7))!;
export const shiftPeriod = (p: Period, n: number) => periodOfDay(addMonths(p.startKey, n));
/** Mes anterior al de hoy: el que se reporta el día 1 */
export const lastClosedPeriod = () => shiftPeriod(periodOfDay(todayKey()), -1);

/** Nombre del archivo según los lineamientos: [Tipo] [Nombre] [Periodo] */
export const reportFileName = (p: Period) => `Bitácora Mensual Directiva ${p.key}.pdf`;
export const reportLink = (p: Period) => `/api/reportes/mensual/${p.key}.pdf`;

/* ───────────── Tipos del reporte ───────────── */

export type Kpis = {
  tasksCompleted: number;
  tasksCreated: number;
  dueInMonth: number;
  dueOnTime: number;
  overdueAtEnd: number;
  events: number;
  attendance: number | null;
  requestsCreated: number;
  requestsResolved: number;
  bitacora: number;
  announcements: number;
  activeUsers: number;
};

export type AreaRow = {
  id: string;
  name: string;
  completed: number;
  dueInMonth: number;
  dueOnTime: number;
  overdueAtEnd: number;
  events: number;
  attendance: number | null;
  /** Estado por semana del ciclo (null = sin registro) */
  weeks: (AreaStatus | null)[];
};

export type MonthlyReport = {
  period: Period;
  previous: Period;
  next: Period;
  generatedAt: Date;
  /** El mes todavía no termina */
  partial: boolean;
  cycle: { name: string; weeks: { n: number; startKey: string }[] } | null;
  kpis: Kpis;
  prevKpis: Kpis;
  avgResponseDays: number | null;
  areas: AreaRow[];
  avances: { areaName: string; date: string; text: string }[];
  highlights: { areaName: string | null; title: string; priority: string; date: string }[];
  issues: {
    areaName: string;
    date: string;
    tipo: NovedadTipo;
    text: string;
    nextStep: string | null;
    resolved: boolean;
    carried: boolean;
  }[];
  acuerdos: { areaName: string; date: string; text: string }[];
  agenda: {
    day: string | null;
    week: number;
    activity: string;
    tipo: AgendaTipo;
    responsible: string | null;
    status: AgendaEstado;
    result: string | null;
  }[];
  events: { date: Date; allDay: boolean; title: string; areas: string; present: number; recorded: number }[];
  requests: {
    date: Date;
    title: string;
    type: string;
    from: string | null;
    to: string | null;
    toRole: string | null;
    status: string;
  }[];
  announcements: { date: Date; title: string; audience: string }[];
  upcomingEvents: { date: Date; allDay: boolean; title: string; areas: string }[];
  upcomingTasks: { areaName: string; total: number; highPriority: number }[];
  upcomingKeyTasks: { areaName: string | null; title: string; due: string; priority: string }[];
};

/* ───────────── Consultas ───────────── */

type Row = Record<string, unknown>;
const q = async <T extends Row>(query: ReturnType<typeof sql>) => (await db.execute(query)).rows as T[];
const ts = (d: Date) => sql`${d.toISOString()}::timestamptz`;
const dk = (k: string) => sql`${k}::date`;
const num = (v: unknown) => Number(v ?? 0);
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : null);

async function taskStats(p: Period) {
  return q<{
    area_id: string | null;
    completed: number;
    created: number;
    due: number;
    due_on_time: number;
    overdue_at_end: number;
  }>(sql`
    select area_id,
      count(*) filter (where status = 'completado' and completed_at >= ${ts(p.start)} and completed_at < ${ts(p.end)})::int as completed,
      count(*) filter (where created_at >= ${ts(p.start)} and created_at < ${ts(p.end)})::int as created,
      count(*) filter (where status <> 'cancelado' and due_date >= ${dk(p.startKey)} and due_date < ${dk(p.endKey)})::int as due,
      count(*) filter (where status = 'completado' and due_date >= ${dk(p.startKey)} and due_date < ${dk(p.endKey)}
        and completed_at is not null and (completed_at at time zone 'America/Lima')::date <= due_date)::int as due_on_time,
      count(*) filter (where status <> 'cancelado' and due_date < ${dk(p.endKey)} and created_at < ${ts(p.end)}
        and (case when status = 'completado' then completed_at >= ${ts(p.end)} else true end))::int as overdue_at_end
    from tasks
    where parent_task_id is null
    group by area_id
  `);
}

/** Eventos realizados en el mes (sin calendarios ni eventos privados) */
async function heldEvents(p: Period) {
  const until = new Date(Math.min(p.end.getTime(), Date.now()));
  return q<{
    id: string;
    title: string;
    start_at: string;
    all_day: boolean;
    areas: string | null;
    n_areas: number;
    area_ids: (string | null)[];
    recorded: number;
    present: number;
  }>(sql`
    select e.id, e.title, e.start_at, e.all_day,
      string_agg(distinct a.name, ', ') as areas,
      count(distinct a.id)::int as n_areas,
      array_agg(distinct coalesce(ea.area_id, c.area_id)) as area_ids,
      (select count(*) from event_participants p where p.event_id = e.id and p.attendance is not null)::int as recorded,
      (select count(*) from event_participants p where p.event_id = e.id and p.attendance in ('presente','tarde'))::int as present
    from events e
    join calendars c on c.id = e.calendar_id
    left join event_areas ea on ea.event_id = e.id
    left join areas a on a.id = coalesce(ea.area_id, c.area_id)
    where c.type <> 'private' and e.visibility <> 'privado'
      and e.start_at >= ${ts(p.start)} and e.start_at < ${ts(until)}
    group by e.id
    order by e.start_at
  `);
}

async function simpleCounts(p: Period) {
  const [r] = await q<{
    requests_created: number;
    requests_resolved: number;
    avg_response: number | null;
    bitacora: number;
    announcements: number;
    active_users: number;
  }>(sql`
    select
      (select count(*) from requests where created_at >= ${ts(p.start)} and created_at < ${ts(p.end)})::int as requests_created,
      (select count(*) from requests where status in ('aprobada','rechazada','completada')
         and decided_at >= ${ts(p.start)} and decided_at < ${ts(p.end)})::int as requests_resolved,
      (select avg(extract(epoch from decided_at - created_at) / 86400) from requests
         where decided_at >= ${ts(p.start)} and decided_at < ${ts(p.end)})::float as avg_response,
      (select count(*) from bitacora_entries where date >= ${dk(p.startKey)} and date < ${dk(p.endKey)})::int as bitacora,
      (select count(*) from announcements where created_at >= ${ts(p.start)} and created_at < ${ts(p.end)})::int as announcements,
      (select count(distinct user_id) from activity_log where user_id is not null
         and created_at >= ${ts(p.start)} and created_at < ${ts(p.end)})::int as active_users
  `);
  return r;
}

async function kpisFor(p: Period) {
  const [tasks, events, counts] = await Promise.all([taskStats(p), heldEvents(p), simpleCounts(p)]);
  const sum = (k: keyof (typeof tasks)[number]) => tasks.reduce((a, r) => a + num(r[k]), 0);
  const recorded = events.reduce((a, e) => a + num(e.recorded), 0);
  const present = events.reduce((a, e) => a + num(e.present), 0);
  const kpis: Kpis = {
    tasksCompleted: sum("completed"),
    tasksCreated: sum("created"),
    dueInMonth: sum("due"),
    dueOnTime: sum("due_on_time"),
    overdueAtEnd: sum("overdue_at_end"),
    events: events.length,
    attendance: pct(present, recorded),
    requestsCreated: num(counts?.requests_created),
    requestsResolved: num(counts?.requests_resolved),
    bitacora: num(counts?.bitacora),
    announcements: num(counts?.announcements),
    activeUsers: num(counts?.active_users),
  };
  return { kpis, tasks, events, avgResponse: counts?.avg_response == null ? null : Number(counts.avg_response) };
}

/** ¿Hubo algún movimiento en la plataforma ese mes? (para no enviar reportes vacíos) */
export async function periodHasActivity(p: Period) {
  const [r] = await q<{ n: number }>(sql`
    select count(*)::int as n from activity_log where created_at >= ${ts(p.start)} and created_at < ${ts(p.end)}
  `);
  return num(r?.n) > 0;
}

/* ───────────── Reporte completo ───────────── */

export async function getMonthlyReport(p: Period): Promise<MonthlyReport> {
  const prev = shiftPeriod(p, -1);
  const next = shiftPeriod(p, 1);

  const [
    cur,
    prevData,
    areaList,
    cycles,
    bitacora,
    carried,
    agenda,
    requestRows,
    announcementRows,
    highlightRows,
    upcomingEventRows,
    upcomingTaskRows,
    upcomingKeyRows,
  ] = await Promise.all([
    kpisFor(p),
    kpisFor(prev),
    q<{ id: string; name: string }>(sql`select id, name from areas where is_active = true order by sort_order, name`),
    q<{ id: string; name: string; start_date: string; end_date: string | null; is_current: boolean }>(sql`
      select id, name, start_date::text, end_date::text, is_current from cycles
      where start_date < ${dk(p.endKey)} and (end_date is null or end_date >= ${dk(p.startKey)})
      order by is_current desc, start_date desc limit 1
    `),
    q<{
      area_name: string;
      date: string;
      tipo: NovedadTipo;
      what_happened: string;
      next_step: string | null;
      resolved: boolean;
    }>(sql`
      select a.name as area_name, b.date::text, b.tipo, b.what_happened, b.next_step,
        (coalesce(b.is_resolved, false) and (b.resolved_at is null or b.resolved_at < ${ts(p.end)})) as resolved
      from bitacora_entries b join areas a on a.id = b.area_id
      where b.date >= ${dk(p.startKey)} and b.date < ${dk(p.endKey)}
      order by a.sort_order, a.name, b.date, b.created_at
    `),
    // Dificultades y pedidos de apoyo de meses anteriores que seguían abiertos al cierre
    q<{ area_name: string; date: string; tipo: NovedadTipo; what_happened: string; next_step: string | null }>(sql`
      select a.name as area_name, b.date::text, b.tipo, b.what_happened, b.next_step
      from bitacora_entries b join areas a on a.id = b.area_id
      where b.date < ${dk(p.startKey)} and b.tipo in ('dificultad','pedido_de_apoyo')
        and (coalesce(b.is_resolved, false) = false or b.resolved_at >= ${ts(p.end)})
      order by b.date
    `),
    q<{
      day: string | null;
      week_number: number;
      activity: string;
      tipo: AgendaTipo;
      responsible: string | null;
      status: AgendaEstado;
      result: string | null;
    }>(sql`
      select d.day::text, d.week_number, d.activity, d.tipo, coalesce(u.full_name, d.responsible_label) as responsible,
        d.status, d.result
      from directive_agenda d left join users u on u.id = d.responsible_id
      where (d.day >= ${dk(p.startKey)} and d.day < ${dk(p.endKey)})
         or (d.day is null and d.created_at >= ${ts(p.start)} and d.created_at < ${ts(p.end)})
      order by coalesce(d.day, d.created_at::date), d.created_at
    `),
    q<{
      created_at: string;
      title: string;
      type: string;
      status: string;
      to_roles: string | null;
      from_area: string | null;
      to_area: string | null;
    }>(sql`
      select r.created_at, r.title, r.type, r.status, fa.name as from_area,
        array_to_string(array_append(r.to_roles, r.to_role), ',') as to_roles,
        coalesce(
          (select string_agg(ta.name, ', ' order by ta.sort_order, ta.name) from areas ta
            where ta.id = r.to_area_id or ta.id = any(r.to_area_ids)),
          tu.full_name
        ) as to_area
      from requests r
      left join users tu on tu.id = r.to_user_id
      left join areas fa on fa.id = r.from_area_id
      where r.created_at >= ${ts(p.start)} and r.created_at < ${ts(p.end)}
      order by r.created_at
    `),
    q<{ created_at: string; title: string; area: string | null; roles: string | null }>(sql`
      select n.created_at, n.title, array_to_string(n.roles, ',') as roles,
        (select string_agg(a.name, ', ' order by a.sort_order, a.name) from areas a
          where a.id = n.area_id or a.id = any(n.area_ids)) as area
      from announcements n
      where n.created_at >= ${ts(p.start)} and n.created_at < ${ts(p.end)}
      order by n.created_at
    `),
    q<{ area_name: string | null; title: string; priority: string; completed_at: string }>(sql`
      select a.name as area_name, t.title, t.priority, t.completed_at
      from tasks t left join areas a on a.id = t.area_id
      where t.parent_task_id is null and t.status = 'completado' and t.priority in ('alta','urgente')
        and t.completed_at >= ${ts(p.start)} and t.completed_at < ${ts(p.end)}
      order by a.sort_order nulls last, a.name, t.completed_at
      limit 40
    `),
    q<{ start_at: string; all_day: boolean; title: string; areas: string | null; n_areas: number }>(sql`
      select e.start_at, e.all_day, e.title, string_agg(distinct a.name, ', ') as areas,
        count(distinct a.id)::int as n_areas
      from events e
      join calendars c on c.id = e.calendar_id
      left join event_areas ea on ea.event_id = e.id
      left join areas a on a.id = coalesce(ea.area_id, c.area_id)
      where c.type <> 'private' and e.visibility <> 'privado'
        and e.start_at >= ${ts(next.start)} and e.start_at < ${ts(next.end)}
      group by e.id
      order by e.start_at
      limit 40
    `),
    q<{ area_name: string; total: number; high: number }>(sql`
      select coalesce(a.name, 'Sin área') as area_name, count(*)::int as total,
        count(*) filter (where t.priority in ('alta','urgente'))::int as high
      from tasks t left join areas a on a.id = t.area_id
      where t.parent_task_id is null and t.status not in ('completado','cancelado')
        and t.due_date >= ${dk(next.startKey)} and t.due_date < ${dk(next.endKey)}
      group by a.name, a.sort_order
      order by a.sort_order nulls last, a.name
    `),
    q<{ area_name: string | null; title: string; due_date: string; priority: string }>(sql`
      select a.name as area_name, t.title, t.due_date::text, t.priority
      from tasks t left join areas a on a.id = t.area_id
      where t.parent_task_id is null and t.status not in ('completado','cancelado') and t.priority in ('alta','urgente')
        and t.due_date >= ${dk(next.startKey)} and t.due_date < ${dk(next.endKey)}
      order by t.due_date, t.priority desc
      limit 25
    `),
  ]);

  // Semanas del ciclo que caen en el mes
  const cycleRow = cycles[0];
  let cycle: MonthlyReport["cycle"] = null;
  let weekStatus = new Map<string, AreaStatus>();
  if (cycleRow) {
    const from = Math.max(1, cycleWeek(p.startKey, cycleRow.start_date));
    let to = cycleWeek(p.lastKey, cycleRow.start_date);
    if (cycleRow.end_date && cycleRow.end_date < p.lastKey) to = cycleWeek(cycleRow.end_date, cycleRow.start_date);
    const weeks = [];
    for (let n = from; n <= to; n++) weeks.push({ n, startKey: cycleWeekStart(cycleRow.start_date, n) });
    cycle = { name: cycleRow.name, weeks };
    if (weeks.length) {
      const rows = await q<{ area_id: string; week_number: number; status: AreaStatus }>(sql`
        select area_id, week_number, status from area_weekly_status
        where cycle_id = ${cycleRow.id} and week_number between ${from} and ${to}
      `);
      weekStatus = new Map(rows.map((r) => [`${r.area_id}:${r.week_number}`, r.status]));
    }
  }

  const areas: AreaRow[] = areaList.map((a) => {
    const t = cur.tasks.find((r) => r.area_id === a.id);
    const evs = cur.events.filter((e) => (e.area_ids ?? []).includes(a.id));
    return {
      id: a.id,
      name: a.name,
      completed: num(t?.completed),
      dueInMonth: num(t?.due),
      dueOnTime: num(t?.due_on_time),
      overdueAtEnd: num(t?.overdue_at_end),
      events: evs.length,
      attendance: pct(
        evs.reduce((s, e) => s + num(e.present), 0),
        evs.reduce((s, e) => s + num(e.recorded), 0)
      ),
      weeks: (cycle?.weeks ?? []).map((w) => weekStatus.get(`${a.id}:${w.n}`) ?? null),
    };
  });

  // Evento de todas las áreas → "Todas las áreas" en vez de la lista completa
  const areasLabel = (names: string | null, n: unknown) =>
    areaList.length > 1 && num(n) >= areaList.length ? "Todas las áreas" : (names ?? "General");

  const today = todayKey();
  return {
    period: p,
    previous: prev,
    next,
    generatedAt: new Date(),
    partial: today < p.endKey,
    cycle,
    kpis: cur.kpis,
    prevKpis: prevData.kpis,
    avgResponseDays: cur.avgResponse,
    areas,
    avances: bitacora
      .filter((b) => b.tipo === "avance")
      .map((b) => ({ areaName: b.area_name, date: b.date, text: b.what_happened })),
    highlights: highlightRows.map((h) => ({
      areaName: h.area_name,
      title: h.title,
      priority: h.priority,
      date: String(h.completed_at),
    })),
    issues: [
      ...carried.map((b) => ({
        areaName: b.area_name,
        date: b.date,
        tipo: b.tipo,
        text: b.what_happened,
        nextStep: b.next_step,
        resolved: false,
        carried: true,
      })),
      ...bitacora
        .filter((b) => b.tipo === "dificultad" || b.tipo === "pedido_de_apoyo")
        .map((b) => ({
          areaName: b.area_name,
          date: b.date,
          tipo: b.tipo,
          text: b.what_happened,
          nextStep: b.next_step,
          resolved: !!b.resolved,
          carried: false,
        })),
    ],
    acuerdos: bitacora
      .filter((b) => b.tipo === "acuerdo")
      .map((b) => ({ areaName: b.area_name, date: b.date, text: b.what_happened })),
    agenda: agenda.map((d) => ({
      day: d.day,
      week: num(d.week_number),
      activity: d.activity,
      tipo: d.tipo,
      responsible: d.responsible,
      status: d.status,
      result: d.result,
    })),
    events: cur.events.map((e) => ({
      date: new Date(e.start_at),
      allDay: !!e.all_day,
      title: e.title,
      areas: areasLabel(e.areas, e.n_areas),
      present: num(e.present),
      recorded: num(e.recorded),
    })),
    requests: requestRows.map((r) => ({
      date: new Date(r.created_at),
      title: r.title,
      type: r.type,
      from: r.from_area,
      to: [roleNames(r.to_roles), r.to_area].filter(Boolean).join(", ") || null,
      toRole: null,
      status: r.status,
    })),
    announcements: announcementRows.map((a) => ({
      date: new Date(a.created_at),
      title: a.title,
      audience: [roleNames(a.roles), a.area].filter(Boolean).join(", ") || "Toda la organización",
    })),
    upcomingEvents: upcomingEventRows.map((e) => ({
      date: new Date(e.start_at),
      allDay: !!e.all_day,
      title: e.title,
      areas: areasLabel(e.areas, e.n_areas),
    })),
    upcomingTasks: upcomingTaskRows.map((r) => ({ areaName: r.area_name, total: num(r.total), highPriority: num(r.high) })),
    upcomingKeyTasks: upcomingKeyRows.map((r) => ({
      areaName: r.area_name,
      title: r.title,
      due: r.due_date,
      priority: r.priority,
    })),
  };
}
