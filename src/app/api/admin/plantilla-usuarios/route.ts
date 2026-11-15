import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { getActiveAreas } from "@/lib/queries/common";
import { DIRECTIVA_SLUG } from "@/lib/queries/areas";
import { peopleWorkbook, xlsxResponse } from "@/lib/people-workbook";

/** Plantilla Excel vacía para la carga masiva, con las áreas actuales y listas desplegables */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("No autorizado", { status: 401 });
  if (!can(user, "manage_users")) return new Response("No encontrado", { status: 404 });

  const areas = (await getActiveAreas()).filter((a) => a.slug !== DIRECTIVA_SLUG);
  return xlsxResponse(peopleWorkbook(areas), "plantilla-personas-lead.xlsx");
}
