/**
 * Datos iniciales (se puede ejecutar varias veces sin duplicar):
 *   npm run db:seed
 *
 * - Ciclo actual (si no hay ninguno)
 * - Áreas base con su color
 * - Calendario general + uno por área + privados (Presidencia, Vicepresidencia, Reuniones internas)
 * - Administradores iniciales desde ADMIN_EMAILS
 */
import { and, eq } from "drizzle-orm";
import { db } from "./index";
import { areas, calendarAccess, calendars, cycles, userRoles, users } from "./schema";
import { emailMatches, emailValues } from "../lib/auth/email-crypto";

const AREAS = [
  { name: "Marketing", slug: "marketing", color: "#F59E0B" },
  { name: "Gestión Humana", slug: "gestion-humana", color: "#10B981" },
  { name: "Treasure", slug: "treasure", color: "#3B82F6" },
  { name: "Pilar Excelencia Femenina", slug: "pilar-excelencia-femenina", color: "#EC4899" },
  { name: "Pilar Academia", slug: "pilar-academia", color: "#8B5CF6" },
  { name: "Pilar Liderazgo", slug: "pilar-liderazgo", color: "#dbd006" },
];

const PRIVATE = [
  { name: "Presidencia", color: "#18181B", roles: ["presidencia"] as const },
  { name: "Vicepresidencia", color: "#3F3F46", roles: ["vicepresidencia"] as const },
  { name: "Reuniones internas", color: "#71717A", roles: ["presidencia", "vicepresidencia"] as const },
];

async function main() {
  const [cycle] = await db.select().from(cycles).limit(1);
  if (!cycle) {
    await db.insert(cycles).values({ name: "2026-II", startDate: "2026-11-02", isCurrent: true });
    console.log("✓ Ciclo 2026-II creado");
  }

  for (const [i, a] of AREAS.entries()) {
    await db.insert(areas).values({ ...a, sortOrder: i + 1 }).onConflictDoNothing();
  }
  const allAreas = await db.select().from(areas);
  console.log(`✓ ${allAreas.length} áreas`);

  const cals = await db.select().from(calendars);
  if (!cals.some((c) => c.type === "general")) {
    await db.insert(calendars).values({ name: "General LEAD", type: "general", color: "#4F46E5" });
    console.log("✓ Calendario general");
  }
  for (const a of allAreas) {
    if (!cals.some((c) => c.type === "area" && c.areaId === a.id)) {
      await db.insert(calendars).values({ name: a.name, type: "area", areaId: a.id });
      console.log(`✓ Calendario de ${a.name}`);
    }
  }
  for (const p of PRIVATE) {
    if (cals.some((c) => c.type === "private" && c.name === p.name)) continue;
    const [c] = await db.insert(calendars).values({ name: p.name, type: "private", color: p.color }).returning();
    await db.insert(calendarAccess).values(p.roles.map((role) => ({ calendarId: c.id, role, level: "editar" as const })));
    console.log(`✓ Calendario privado ${p.name}`);
  }

  const admins = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  for (const email of admins) {
    let [u] = await db.select({ id: users.id }).from(users).where(emailMatches(email)).limit(1);
    if (!u)
      [u] = await db
        .insert(users)
        .values({ ...emailValues(email), fullName: email.split("@")[0] })
        .returning({ id: users.id });
    const has = await db
      .select()
      .from(userRoles)
      .where(and(eq(userRoles.userId, u.id), eq(userRoles.role, "admin")))
      .limit(1);
    if (!has.length) await db.insert(userRoles).values({ userId: u.id, role: "admin" });
    console.log(`✓ Admin ${email}`);
  }
  if (!admins.length) console.log("ℹ Define ADMIN_EMAILS en .env.local para crear el primer administrador.");
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
