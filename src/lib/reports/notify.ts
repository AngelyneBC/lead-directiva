import { directivaIds, notify } from "@/lib/services/activity";
import { minutesOfDay, todayKey } from "@/lib/dates";
import { lastClosedPeriod, periodHasActivity, reportLink } from "./monthly";

/**
 * Aviso de la bitácora mensual a Presidencia, Vicepresidencia y Chief of Staff.
 * Se llama desde /api/cron/reminders: desde el día 1 a las 8:00 (hora de Lima) avisa del mes anterior.
 * Cada persona lo recibe una sola vez por mes (dedupe), y no se avisa de meses sin actividad.
 * Solo se avisa del 1 al 7 del mes: así, si el admin limpia notificaciones, el aviso no se vuelve a crear.
 */
export async function notifyMonthlyReport() {
  const today = todayKey();
  if (today.endsWith("-01") && minutesOfDay(new Date()) < 8 * 60) return null;
  if (Number(today.slice(8, 10)) > 7) return null;

  const period = lastClosedPeriod();
  if (!(await periodHasActivity(period))) return null;

  await notify(await directivaIds(), {
    type: "monthly_report",
    title: `Bitácora mensual de ${period.label} disponible`,
    body: `El reporte de ${period.label} ya está listo para descargar.`,
    link: reportLink(period),
    dedupe: `monthly-report:${period.key}`,
  });
  return period.key;
}
