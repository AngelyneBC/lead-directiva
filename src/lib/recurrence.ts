/** Repetición de eventos (como en Google Calendar) */

export const RECURRENCE = {
  none: "No se repite",
  daily: "Todos los días",
  weekdays: "De lunes a viernes",
  weekly: "Cada semana",
  biweekly: "Cada 2 semanas",
  monthly: "Cada mes",
} as const;

export type Recurrence = keyof typeof RECURRENCE;

export const MAX_OCCURRENCES = 100;
const DAY = 86400000;
const LIMA = -5 * 3600000; // Lima no tiene horario de verano

/**
 * Fechas de una serie, desde el primer evento hasta `untilKey` (YYYY-MM-DD, inclusive).
 * Mantiene la misma hora y duración. Máximo 100 fechas y 1 año.
 */
export function occurrences(startAt: Date, endAt: Date, rule: Recurrence, untilKey: string) {
  const out: { startAt: Date; endAt: Date }[] = [];
  const duration = endAt.getTime() - startAt.getTime();
  const limit = Math.min(
    new Date(`${untilKey}T23:59:59-05:00`).getTime(),
    startAt.getTime() + 366 * DAY
  );
  const local = new Date(startAt.getTime() + LIMA); // componentes "de Lima" en UTC
  const day = local.getUTCDate();

  for (let i = 0; out.length < MAX_OCCURRENCES; i++) {
    let s: number;
    if (rule === "monthly") {
      const d = new Date(local);
      d.setUTCDate(1);
      d.setUTCMonth(local.getUTCMonth() + i);
      const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
      if (day > lastDay) continue; // ej. día 31 en meses cortos: se salta
      d.setUTCDate(day);
      s = d.getTime() - LIMA;
    } else {
      const step = rule === "weekly" ? 7 : rule === "biweekly" ? 14 : 1;
      s = startAt.getTime() + i * step * DAY;
      if (rule === "weekdays") {
        const wd = new Date(s + LIMA).getUTCDay();
        if (wd === 0 || wd === 6) {
          if (s > limit) break;
          continue;
        }
      }
    }
    if (s > limit) break;
    out.push({ startAt: new Date(s), endAt: new Date(s + duration) });
    if (rule === "none") break;
  }
  return out;
}
