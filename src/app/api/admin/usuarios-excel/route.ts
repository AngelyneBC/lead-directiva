import { asc } from "drizzle-orm";
import { db } from "@/db";
import { areas, userRoles, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { emailColumns, readEmail } from "@/lib/auth/email-crypto";
import { getActiveAreas } from "@/lib/queries/common";
import { DIRECTIVA_SLUG } from "@/lib/queries/areas";
import { dayKey, todayKey } from "@/lib/dates";
import { peopleWorkbook, xlsxResponse } from "@/lib/people-workbook";

/**
 * Exporta las personas a Excel, con las mismas columnas de la plantilla (una fila por rol)
 * más Estado y Último ingreso. Se puede usar como respaldo o como base para una nueva carga.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("No autorizado", { status: 401 });
  if (!can(user, "manage_users")) return new Response("No encontrado", { status: 404 });

  const [people, roles, allAreas, activeAreas] = await Promise.all([
    db
      .select({
        id: users.id,
        fullName: users.fullName,
        title: users.title,
        isActive: users.isActive,
        lastLoginAt: users.lastLoginAt,
        ...emailColumns,
      })
      .from(users)
      .orderBy(asc(users.fullName)),
    db.select({ userId: userRoles.userId, role: userRoles.role, areaId: userRoles.areaId }).from(userRoles),
    db.select({ id: areas.id, slug: areas.slug }).from(areas),
    getActiveAreas(),
  ]);
  const slug = new Map(allAreas.map((a) => [a.id, a.slug] as const));

  const rows = people.flatMap((p) => {
    const email = readEmail({ emailEnc: p.emailEnc, emailPlain: p.emailPlain });
    const extra = [p.isActive ? "Activa" : "Desactivada", p.lastLoginAt ? dayKey(p.lastLoginAt) : "Nunca ha entrado"];
    const mine = roles.filter((r) => r.userId === p.id);
    if (mine.length === 0) return [[p.fullName, email, "", "", p.title ?? "", ...extra]];
    return mine.map((r) => [p.fullName, email, r.role, r.areaId ? (slug.get(r.areaId) ?? "") : "", p.title ?? "", ...extra]);
  });

  const file = peopleWorkbook(
    activeAreas.filter((a) => a.slug !== DIRECTIVA_SLUG),
    rows,
    ["Estado", "Último ingreso"]
  );
  return xlsxResponse(file, `personas-lead-${todayKey()}.xlsx`);
}
