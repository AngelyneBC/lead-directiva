import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { deliverEmails, syncAlertsForUser } from "@/lib/services/activity";
import { notifyMonthlyReport } from "@/lib/reports/notify";
import { notifyWeeklySummary } from "@/lib/reports/weekly";

/**
 * Genera recordatorios y alertas de tareas vencidas para todos los usuarios activos.
 * Vercel Cron lo llama con "Authorization: Bearer $CRON_SECRET" (ver vercel.json).
 * Además, cada usuario recibe sus alertas al abrir la app, así que esto es un complemento.
 * También avisa (una vez al mes) que la bitácora mensual está lista, y los lunes envía el resumen semanal
 * a la directiva.
 */
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("No autorizado", { status: 401 });
  }
  const active = await db.select({ id: users.id }).from(users).where(eq(users.isActive, true));
  for (const u of active) await syncAlertsForUser(u.id);
  let monthlyReport: string | null = null;
  try {
    monthlyReport = await notifyMonthlyReport();
  } catch (e) {
    console.error("notifyMonthlyReport", e);
  }
  let weeklySummary: string | null = null;
  try {
    weeklySummary = await notifyWeeklySummary();
  } catch (e) {
    console.error("notifyWeeklySummary", e);
  }
  const emails = await deliverEmails(); // envía pendientes, incluidos los recordatorios recién generados
  return Response.json({ ok: true, users: active.length, emails, monthlyReport, weeklySummary });
}
