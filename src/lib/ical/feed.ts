import { createHmac, timingSafeEqual } from "node:crypto";
import { and, eq, inArray, isNotNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { areas, eventReminders, taskAssignees, tasks } from "@/db/schema";
import { canViewTask, type SessionUser } from "@/lib/auth/permissions";
import { getEventsInRange } from "@/lib/queries/events";
import { VISIBILITY } from "@/lib/labels";

/* ───────────── Enlace firmado ───────────── */

function sign(userId: string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("Falta AUTH_SECRET");
  return createHmac("sha256", secret).update(`ical:${userId}`).digest("base64url").slice(0, 32);
}

export function verifyFeedToken(userId: string, token: string) {
  const a = Buffer.from(sign(userId));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** URL pública (con token) para suscribirse desde Google Calendar */
export function feedUrl(userId: string) {
  const base = (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "");
  return `${base}/api/calendar/${userId}.ics?t=${sign(userId)}`;
}

/* ───────────── Formato iCalendar ───────────── */

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const utc = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const ymd = (s: string) => s.replace(/-/g, "");
const nextDay = (s: string) => {
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
/** Fecha local de Lima (para eventos de día completo) */
const limaDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(d);

/** Las líneas iCal no deben pasar de 75 bytes */
function fold(line: string) {
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch) > 74) {
      out.push(cur);
      cur = " " + ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n");
}

function alarm(minutes: number, title: string) {
  return ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(title)}`, `TRIGGER:-PT${minutes}M`, "END:VALARM"];
}

const PRIORITY_LABEL = { baja: "Baja", media: "Media", alta: "Alta", urgente: "Urgente" } as const;
const STATUS_LABEL = {
  pendiente: "Pendiente",
  en_proceso: "En proceso",
  en_revision: "En revisión",
  completado: "Completado",
  cancelado: "Cancelado",
} as const;

/**
 * Feed con:
 * - las mismas actividades que la persona ve en el calendario web (mismos permisos)
 * - tareas con fecha límite de sus áreas o asignadas a ella
 */
export async function buildFeed(user: SessionUser) {
  const base = (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "");
  const now = new Date();
  const from = new Date(now.getTime() - 60 * 86400000);
  const to = new Date(now.getTime() + 365 * 86400000);

  // Mismas reglas que la web: si lo ve en /calendario, lo ve en Google
  const myEvents = await getEventsInRange(user, from, to);

  const reminders = myEvents.length
    ? await db
        .select()
        .from(eventReminders)
        .where(inArray(eventReminders.eventId, myEvents.map((e) => e.id)))
    : [];

  // Tareas con fecha: las de sus áreas y las asignadas (las privadas solo si puede verlas)
  const assigned = db.select({ id: taskAssignees.taskId }).from(taskAssignees).where(eq(taskAssignees.userId, user.id));
  const taskRows = await db
    .select({
      id: tasks.id,
      title: tasks.title,
      description: tasks.description,
      dueDate: tasks.dueDate,
      status: tasks.status,
      priority: tasks.priority,
      isPrivate: tasks.isPrivate,
      areaId: tasks.areaId,
      createdBy: tasks.createdBy,
      area: areas.name,
    })
    .from(tasks)
    .leftJoin(areas, eq(areas.id, tasks.areaId))
    .where(
      and(
        isNotNull(tasks.dueDate),
        ne(tasks.status, "cancelado"),
        or(inArray(tasks.id, assigned), user.areaIds.length ? inArray(tasks.areaId, user.areaIds) : sql`false`)
      )
    );
  const taskAssigneeRows = taskRows.length
    ? await db.select().from(taskAssignees).where(inArray(taskAssignees.taskId, taskRows.map((t) => t.id)))
    : [];
  const allTasks = taskRows.filter((t) =>
    canViewTask(user, t, taskAssigneeRows.filter((a) => a.taskId === t.id).map((a) => a.userId))
  );

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//LEAD ULima//Directiva//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(`LEAD – ${user.fullName}`)}`,
    "X-WR-TIMEZONE:America/Lima",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];

  for (const e of myEvents) {
    const desc = [e.description, `Calendario: ${e.calendarName} · Lo ven: ${VISIBILITY[e.visibility].label}`, `${base}/calendario/eventos/${e.id}`]
      .filter(Boolean)
      .join("\n\n");
    lines.push("BEGIN:VEVENT", `UID:event-${e.id}@lead-ulima`, `DTSTAMP:${utc(now)}`);
    if (e.allDay) {
      const s = limaDate(e.startAt);
      let end = limaDate(e.endAt);
      if (end <= s) end = nextDay(s);
      lines.push(`DTSTART;VALUE=DATE:${ymd(s)}`, `DTEND;VALUE=DATE:${ymd(end)}`);
    } else {
      lines.push(`DTSTART:${utc(e.startAt)}`, `DTEND:${utc(e.endAt)}`);
    }
    lines.push(`SUMMARY:${esc(e.title)}`, `DESCRIPTION:${esc(desc)}`, `URL:${base}/calendario/eventos/${e.id}`);
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    lines.push(`CATEGORIES:${esc(e.calendarName)}`);
    for (const r of reminders.filter((x) => x.eventId === e.id)) lines.push(...alarm(r.minutesBefore, e.title));
    lines.push("END:VEVENT");
  }

  for (const t of allTasks) {
    const done = t.status === "completado";
    const desc = [
      t.description,
      `Estado: ${STATUS_LABEL[t.status]} · Prioridad: ${PRIORITY_LABEL[t.priority]}`,
      t.area ? `Área: ${t.area}` : null,
      `${base}/tareas/${t.id}`,
    ]
      .filter(Boolean)
      .join("\n\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:task-${t.id}@lead-ulima`,
      `DTSTAMP:${utc(now)}`,
      `DTSTART;VALUE=DATE:${ymd(t.dueDate!)}`,
      `DTEND;VALUE=DATE:${ymd(nextDay(t.dueDate!))}`,
      `SUMMARY:${esc(`${done ? "✅" : "📌"} Tarea: ${t.title}`)}`,
      `DESCRIPTION:${esc(desc)}`,
      `URL:${base}/tareas/${t.id}`,
      "TRANSP:TRANSPARENT",
      "CATEGORIES:Tareas"
    );
    // Aviso el día anterior a las 9:00 (Lima) para tareas abiertas
    if (!done) lines.push(...alarm(15 * 60, `Vence mañana: ${t.title}`));
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
