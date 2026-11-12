/**
 * Resumen semanal para Presidencia, Vicepresidencia y Chief of Staff.
 * Se llama desde /api/cron/reminders. Solo los lunes desde las 7:00 (hora de Lima); cada persona lo recibe
 * una vez por semana (dedupe). Llega como notificación en la app y por correo.
 */
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { directivaIds, notify } from "@/lib/services/activity";
import { addDays, formatKey, minutesOfDay, todayKey, weekdayMon } from "@/lib/dates";

type Stats = {
  open_tasks: number;
  overdue_tasks: number;
  due_week: number;
  in_review: number;
  open_requests: number;
  stalled_requests: number;
  events_week: number;
};

export async function notifyWeeklySummary(): Promise<string | null> {
  const today = todayKey();
  if (weekdayMon(today) !== 0 || minutesOfDay(new Date()) < 7 * 60) return null;
  const weekEnd = addDays(today, 6);

  const [stats] = (
    await db.execute(sql`
      select
        (select count(*) from tasks where parent_task_id is null and status not in ('completado','cancelado'))::int as open_tasks,
        (select count(*) from tasks where parent_task_id is null and status not in ('completado','cancelado')
           and due_date < ${today}::date)::int as overdue_tasks,
        (select count(*) from tasks where status not in ('completado','cancelado')
           and due_date between ${today}::date and ${weekEnd}::date)::int as due_week,
        (select count(*) from tasks where status = 'en_revision')::int as in_review,
        (select count(*) from requests where status in ('pendiente','en_proceso'))::int as open_requests,
        (select count(*) from requests where status in ('pendiente','en_proceso')
           and (updated_at < now() - interval '3 days' or due_date < ${today}::date))::int as stalled_requests,
        (select count(*) from events e join calendars c on c.id = e.calendar_id
           where c.type <> 'private' and e.start_at >= now() and e.start_at < now() + interval '7 days')::int as events_week
    `)
  ).rows as Stats[];

  // Lo más urgente, con nombre (sin tareas privadas)
  const overdue = (
    await db.execute(sql`
      select t.title, t.due_date, a.name as area
      from tasks t left join areas a on a.id = t.area_id
      where t.parent_task_id is null and not t.is_private and t.status not in ('completado','cancelado')
        and t.due_date < ${today}::date
      order by t.due_date asc limit 3
    `)
  ).rows as { title: string; due_date: string; area: string | null }[];
  const stalled = (
    await db.execute(sql`
      select title from requests
      where status in ('pendiente','en_proceso') and (updated_at < now() - interval '3 days' or due_date < ${today}::date)
      order by coalesce(due_date, updated_at::date) asc limit 3
    `)
  ).rows as { title: string }[];

  const n = (v: unknown) => Number(v ?? 0);
  const lines = [
    `Tareas abiertas: ${n(stats.open_tasks)} · vencidas: ${n(stats.overdue_tasks)} · vencen esta semana: ${n(stats.due_week)}`,
    `Tareas esperando aprobación: ${n(stats.in_review)}`,
    `Solicitudes abiertas: ${n(stats.open_requests)} · estancadas o vencidas: ${n(stats.stalled_requests)}`,
    `Eventos en los próximos 7 días: ${n(stats.events_week)}`,
  ];
  if (overdue.length)
    lines.push(
      "",
      "Tareas más atrasadas:",
      ...overdue.map((t) => `• ${t.title}${t.area ? ` (${t.area})` : ""} — vencía el ${formatKey(String(t.due_date).slice(0, 10))}`)
    );
  if (stalled.length) lines.push("", "Solicitudes sin movimiento:", ...stalled.map((r) => `• ${r.title}`));

  await notify(await directivaIds(), {
    type: "weekly_summary",
    title: `Resumen de la semana · ${formatKey(today, { day: "numeric", month: "long" })}`,
    body: lines.join("\n"),
    link: "/",
    dedupe: `weekly:${today}`,
  });
  return today;
}
