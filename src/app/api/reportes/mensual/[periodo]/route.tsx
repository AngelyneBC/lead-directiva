import { readFile } from "node:fs/promises";
import path from "node:path";
import { renderToBuffer } from "@react-pdf/renderer";
import { getCurrentUser } from "@/lib/auth/session";
import { canSeeMonthlyReport } from "@/lib/auth/permissions";
import { getMonthlyReport, periodFromKey, reportFileName } from "@/lib/reports/monthly";
import { MonthlyReportPdf } from "@/lib/reports/monthly-pdf";
import { todayKey } from "@/lib/dates";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Logo opcional para el encabezado: public/brand/logo-lead.png */
async function loadLogo() {
  try {
    return await readFile(path.join(process.cwd(), "public", "brand", "logo-lead.png"));
  } catch {
    return null;
  }
}

/** GET /api/reportes/mensual/2026-10.pdf → descarga la bitácora mensual */
export async function GET(_req: Request, { params }: { params: Promise<{ periodo: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("No autorizado", { status: 401 });
  if (!canSeeMonthlyReport(user)) return new Response("No encontrado", { status: 404 });

  const { periodo } = await params;
  const period = periodFromKey(periodo.replace(/\.pdf$/i, ""));
  if (!period || period.startKey > todayKey()) return new Response("Periodo no válido", { status: 404 });

  let pdf: Buffer;
  try {
    const [report, logo] = await Promise.all([getMonthlyReport(period), loadLogo()]);
    pdf = await renderToBuffer(<MonthlyReportPdf r={report} logo={logo} />);
  } catch (e) {
    console.error("bitácora mensual PDF", e);
    return new Response(
      `No se pudo generar la bitácora de ${period.label}. Intenta de nuevo en unos minutos.

Detalle: ${
        e instanceof Error ? e.message : String(e)
      }`,
      { status: 500, headers: { "Content-Type": "text/plain; charset=utf-8" } }
    );
  }

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(reportFileName(period))}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
