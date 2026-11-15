"use server";

import { revalidatePath } from "next/cache";
import { eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { areas, userRoles, users } from "@/db/schema";
import { actionUser } from "@/lib/auth/session";
import { AREA_ROLES, can, ROLE_LABELS } from "@/lib/auth/permissions";
import { emailHash, emailValues, normalizeEmail } from "@/lib/auth/email-crypto";
import { logActivity } from "@/lib/services/activity";
import { sendWelcome } from "@/lib/services/welcome";
import { DIRECTIVA_SLUG } from "@/lib/queries/areas";
import { IMPORT_MAX_ROWS, norm, parseRole, type ImportResult, type ImportRow } from "@/lib/user-import";
import type { UserRole } from "@/types";
import { assert, errorMessage } from "./_shared";

const rowSchema = z.object({
  line: z.number().int(),
  fullName: z.string().max(200),
  email: z.string().max(200),
  role: z.string().max(80),
  area: z.string().max(120),
  title: z.string().max(120),
});

const emailOk = z.string().email();

type Plan = {
  email: string;
  fullName: string;
  title: string | null;
  lines: number[];
  roles: { role: UserRole; areaId: string | null; label: string }[];
  error?: string;
};

/**
 * Carga masiva de personas desde la plantilla.
 *  - dryRun: solo revisa y devuelve qué pasará con cada fila (vista previa).
 *  - Si no: crea las cuentas nuevas (las que ya existen se omiten) y, si se pide, envía la bienvenida.
 * Varias filas con el mismo correo = una persona con varios roles (ej. líder de un área y miembro de otra).
 */
export async function importUsers(
  input: ImportRow[],
  opts: { dryRun: boolean; sendWelcome: boolean }
): Promise<{ results?: ImportResult[]; created?: number; error?: string }> {
  try {
    const admin = await actionUser();
    assert(can(admin, "manage_users"), "Solo administradores.");
    const rows = z.array(rowSchema).max(IMPORT_MAX_ROWS, `Máximo ${IMPORT_MAX_ROWS} filas por carga.`).parse(input);
    if (rows.length === 0) return { error: "No hay filas para importar." };

    // Áreas: se aceptan el código (ej. "marketing") o el nombre (ej. "Marketing")
    const allAreas = await db.select({ id: areas.id, name: areas.name, slug: areas.slug, isActive: areas.isActive }).from(areas);
    const findArea = (text: string) => {
      const t = norm(text);
      return allAreas.find((a) => norm(a.slug) === t || norm(a.name) === t) ?? null;
    };

    // Agrupar por correo
    const plans = new Map<string, Plan>();
    const rowError = new Map<number, string>();
    for (const r of rows) {
      const email = normalizeEmail(r.email);
      const key = email || `__fila${r.line}`;
      const plan =
        plans.get(key) ??
        ({ email, fullName: "", title: null, lines: [], roles: [] } as Plan);
      plans.set(key, plan);
      plan.lines.push(r.line);
      if (!plan.fullName && r.fullName) plan.fullName = r.fullName;
      if (!plan.title && r.title) plan.title = r.title;

      const fail = (msg: string) => {
        rowError.set(r.line, msg);
        plan.error ??= `Fila ${r.line}: ${msg}`;
      };
      if (!email) {
        fail("falta el correo.");
        continue;
      }
      if (!emailOk.safeParse(email).success) {
        fail(`el correo “${r.email}” no es válido.`);
        continue;
      }
      const role = parseRole(r.role || "miembro");
      if (!role) {
        fail(`no reconozco el rol “${r.role}”. Usa: miembro, sublider, lider, chief_of_staff, vicepresidencia, presidencia o admin.`);
        continue;
      }
      let areaId: string | null = null;
      let label: string = ROLE_LABELS[role];
      if (AREA_ROLES.includes(role)) {
        if (!r.area) {
          fail(`el rol ${ROLE_LABELS[role]} necesita un área.`);
          continue;
        }
        const area = findArea(r.area);
        if (!area) {
          fail(`no existe el área “${r.area}”. Revisa la hoja de códigos.`);
          continue;
        }
        if (!area.isActive) {
          fail(`el área ${area.name} está desactivada.`);
          continue;
        }
        if (area.slug === DIRECTIVA_SLUG) {
          fail("Directiva Superior no lleva líderes ni miembros: usa presidencia, vicepresidencia o chief_of_staff.");
          continue;
        }
        areaId = area.id;
        label = `${ROLE_LABELS[role]} · ${area.name}`;
      }
      if (!plan.roles.some((x) => x.role === role && x.areaId === areaId)) plan.roles.push({ role, areaId, label });
    }
    for (const p of plans.values()) {
      if (!p.error && p.fullName.length < 2) p.error = `Fila ${p.lines[0]}: falta el nombre.`;
    }

    // ¿Quiénes ya tienen cuenta?
    const emails = [...plans.values()].map((p) => p.email).filter(Boolean);
    const hashes = emails.map((e) => emailHash(e)).filter((h): h is string => !!h);
    const existing = emails.length
      ? await db
          .select({ email: users.email, hash: users.emailHash })
          .from(users)
          .where(
            or(
              inArray(sql`lower(${users.email})`, emails),
              ...(hashes.length ? [inArray(users.emailHash, hashes)] : [])
            )
          )
      : [];
    const taken = new Set<string>();
    for (const e of emails) {
      const h = emailHash(e);
      if (existing.some((x) => x.email?.toLowerCase() === e || (h && x.hash === h))) taken.add(e);
    }

    // Crear
    let created = 0;
    if (!opts.dryRun) {
      for (const p of plans.values()) {
        if (p.error || taken.has(p.email) || p.roles.length === 0) continue;
        const [u] = await db
          .insert(users)
          .values({ ...emailValues(p.email), fullName: p.fullName, title: p.title })
          .returning({ id: users.id });
        try {
          await db.insert(userRoles).values(p.roles.map((r) => ({ userId: u.id, role: r.role, areaId: r.areaId })));
        } catch (e) {
          // Sin roles la cuenta no sirve: se deshace
          await db.delete(users).where(eq(users.id, u.id));
          throw e;
        }
        created++;
        if (opts.sendWelcome)
          await sendWelcome(u.id, { fullName: p.fullName, access: p.roles.map((r) => r.label).join(", "), invitedBy: admin.fullName });
      }
      if (created) {
        await logActivity({
          userId: admin.id,
          action: "created",
          entityType: "user",
          summary: `dio acceso a ${created} persona${created === 1 ? "" : "s"} con la carga masiva`,
        });
        revalidatePath("/admin/usuarios");
      }
    }

    // Resultado por fila (en el orden del archivo)
    const results: ImportResult[] = rows.map((r) => {
      const p = plans.get(normalizeEmail(r.email) || `__fila${r.line}`)!;
      const base = { line: r.line, fullName: r.fullName || p.fullName, email: r.email, access: p.roles.map((x) => x.label).join(", ") };
      const own = rowError.get(r.line);
      if (own) return { ...base, status: "error", message: own };
      if (p.error) return { ...base, status: "error", message: `${p.error} (misma persona)` };
      if (taken.has(p.email))
        return { ...base, status: "existe", message: "Ya tiene cuenta: se omite. Cambia sus roles desde Usuarios." };
      return { ...base, status: "nuevo", message: opts.dryRun ? undefined : "Cuenta creada." };
    });
    return { results, created };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo procesar la carga.") };
  }
}
