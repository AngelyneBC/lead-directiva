/**
 * Utilidades de fecha en hora de Lima (UTC-5, sin horario de verano).
 * Trabajamos con "claves de día" YYYY-MM-DD para no depender de la zona del servidor.
 */
export const TZ = "America/Lima";
const OFFSET = "-05:00";

const partsFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function parts(d: Date) {
  const p = Object.fromEntries(partsFmt.formatToParts(d).map((x) => [x.type, x.value]));
  return { y: p.year, m: p.month, d: p.day, h: p.hour, min: p.minute };
}

/** Clave YYYY-MM-DD del día (en Lima) de una fecha */
export function dayKey(d: Date): string {
  const p = parts(d);
  return `${p.y}-${p.m}-${p.d}`;
}

export function todayKey(): string {
  return dayKey(new Date());
}

/** Minutos desde la medianoche (Lima) */
export function minutesOfDay(d: Date): number {
  const p = parts(d);
  return Number(p.h) * 60 + Number(p.min);
}

/** Valor para <input type="datetime-local"> */
export function toLocalInput(d: Date): string {
  const p = parts(d);
  return `${p.y}-${p.m}-${p.d}T${p.h}:${p.min}`;
}

/** "YYYY-MM-DDTHH:mm" (hora de Lima) → Date */
export function fromLocalInput(v: string): Date {
  return new Date(`${v.length === 16 ? v + ":00" : v}${OFFSET}`);
}

/** Inicio del día (Lima) como Date */
export function startOfDay(key: string): Date {
  return new Date(`${key}T00:00:00${OFFSET}`);
}

export function addDays(key: string, n: number): string {
  const d = new Date(`${key}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function addMonths(key: string, n: number): string {
  const d = new Date(`${key.slice(0, 7)}-01T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 = lunes … 6 = domingo */
export function weekdayMon(key: string): number {
  return (new Date(`${key}T12:00:00Z`).getUTCDay() + 6) % 7;
}

export function startOfWeek(key: string): string {
  return addDays(key, -weekdayMon(key));
}

export function startOfMonth(key: string): string {
  return `${key.slice(0, 7)}-01`;
}

export function diffDays(a: string, b: string): number {
  return Math.round(
    (new Date(`${a}T12:00:00Z`).getTime() - new Date(`${b}T12:00:00Z`).getTime()) / 86400000
  );
}

/**
 * Semana del ciclo para un día: semana 1 = los 7 días desde el inicio del ciclo.
 * Devuelve 0 si el día es anterior al inicio.
 */
export function cycleWeek(key: string, cycleStartKey: string): number {
  const d = diffDays(key, cycleStartKey);
  return d < 0 ? 0 : Math.floor(d / 7) + 1;
}

/** Primer día (clave) de una semana del ciclo */
export function cycleWeekStart(cycleStartKey: string, week: number): string {
  return addDays(cycleStartKey, (Math.max(1, week) - 1) * 7);
}

export function isValidKey(v: string | undefined | null): v is string {
  return !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(`${v}T12:00:00Z`).getTime());
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(opts: Intl.DateTimeFormatOptions) {
  const k = JSON.stringify(opts);
  let f = fmtCache.get(k);
  if (!f) {
    f = new Intl.DateTimeFormat("es-PE", { timeZone: TZ, ...opts });
    fmtCache.set(k, f);
  }
  return f;
}

export const formatTime = (d: Date) => fmt({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
export const formatDate = (d: Date) => fmt({ day: "numeric", month: "short", year: "numeric" }).format(d);
export const formatDateLong = (d: Date) => fmt({ weekday: "long", day: "numeric", month: "long" }).format(d);
export const formatDateTime = (d: Date) =>
  fmt({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);

/** Formatea una clave de día (YYYY-MM-DD) */
export function formatKey(key: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  return new Intl.DateTimeFormat("es-PE", { timeZone: "UTC", ...opts }).format(new Date(`${key}T12:00:00Z`));
}

export function formatRelative(d: Date): string {
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 60) return "hace un momento";
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  if (s < 86400 * 7) return `hace ${Math.floor(s / 86400)} d`;
  return formatDate(d);
}

/** Texto para una fecha límite: "Vence hoy", "Venció hace 2 días", "En 3 días"… */
export function dueLabel(due: string, today = todayKey()): { text: string; tone: "overdue" | "soon" | "normal" } {
  const d = diffDays(due, today);
  if (d < 0) return { text: d === -1 ? "Venció ayer" : `Venció hace ${-d} días`, tone: "overdue" };
  if (d === 0) return { text: "Vence hoy", tone: "soon" };
  if (d === 1) return { text: "Vence mañana", tone: "soon" };
  if (d <= 3) return { text: `En ${d} días`, tone: "soon" };
  return { text: formatKey(due), tone: "normal" };
}
