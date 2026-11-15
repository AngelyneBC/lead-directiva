"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, inArray, isNotNull, isNull, lt, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { passwordProblem, setTemporaryPassword } from "@/lib/auth/password";
import { emailMatches, emailValues } from "@/lib/auth/email-crypto";
import { db } from "@/db";
import {
  announcements,
  areas,
  attachments,
  bitacoraEntries,
  calendarAccess,
  calendars,
  directiveAgenda,
  events,
  notifications,
  permissions,
  requestComments,
  requests,
  subareas,
  taskComments,
  tasks,
  userRoles,
  users,
} from "@/db/schema";
import { actionUser } from "@/lib/auth/session";
import { AREA_ROLES, ASSIGNABLE_ROLES, CAPABILITIES, can, ROLE_LABELS } from "@/lib/auth/permissions";
import { logActivity } from "@/lib/services/activity";
import { sendWelcome } from "@/lib/services/welcome";
import { emailEnabled } from "@/lib/services/email";
import { readEmail } from "@/lib/auth/email-crypto";
import { flash } from "@/lib/flash";
import { DIRECTIVA_SLUG } from "@/lib/queries/areas";
import { PURGE_WEEKS } from "@/lib/labels";
import type { UserRole } from "@/types";
import { assert, errorMessage, list, str, strOrNull, uuid, type ActionState } from "./_shared";

async function adminUser() {
  const user = await actionUser();
  assert(can(user, "manage_users"), "Solo administradores.");
  return user;
}

/* ───────────── Usuarios ───────────── */

const userSchema = z.object({
  email: z.string().email("Correo inválido.").transform((v) => v.toLowerCase()),
  fullName: z.string().min(2, "Escribe el nombre completo.").max(120),
});

export async function saveUser(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let id = str(fd, "id") || null;
  try {
    const admin = await adminUser();
    const data = userSchema.parse({ email: str(fd, "email"), fullName: str(fd, "fullName") });
    const title = strOrNull(fd, "title");

    // Roles: filas paralelas role[] / roleArea[]
    const roleNames = fd.getAll("role").map(String);
    const roleAreas = fd.getAll("roleArea").map(String);
    const roles: { role: UserRole; areaId: string | null }[] = [];
    roleNames.forEach((r, i) => {
      if (!r) return;
      if (!ASSIGNABLE_ROLES.includes(r as UserRole)) throw new z.ZodError([{ code: "custom", message: "Rol inválido.", path: [] }]);
      const areaId = roleAreas[i] || null;
      if (AREA_ROLES.includes(r as UserRole) && !areaId)
        throw new z.ZodError([{ code: "custom", message: `El rol ${ROLE_LABELS[r as UserRole]} necesita un área.`, path: [] }]);
      if (areaId) uuid.parse(areaId);
      const key = `${r}:${areaId ?? ""}`;
      if (!roles.some((x) => `${x.role}:${x.areaId ?? ""}` === key))
        roles.push({ role: r as UserRole, areaId: AREA_ROLES.includes(r as UserRole) ? areaId : null });
    });
    if (roles.length === 0) return { error: "Asigna al menos un rol." };
    // Directiva Superior no tiene líderes ni voluntarias: la forman Presidencia, VP y Chief of Staff
    const areaIdsInRoles = roles.map((r) => r.areaId).filter((x): x is string => !!x);
    if (areaIdsInRoles.length) {
      const blocked = await db
        .select({ id: areas.id })
        .from(areas)
        .where(and(eq(areas.slug, DIRECTIVA_SLUG), inArray(areas.id, areaIdsInRoles)));
      if (blocked.length)
        return { error: "Directiva Superior no lleva líderes ni voluntarias: asigna el rol de Presidencia, Vicepresidencia o Chief of Staff." };
    }

    // Contraseña temporal (opcional): se revisa antes de guardar nada
    const tempPassword = String(fd.get("tempPassword") ?? "");
    const tempProblem = tempPassword ? passwordProblem(tempPassword, data.email) : null;
    if (tempProblem) return { error: `Contraseña temporal: ${tempProblem}` };

    const dup = await db
      .select({ id: users.id })
      .from(users)
      .where(and(emailMatches(data.email), id ? ne(users.id, id) : undefined))
      .limit(1);
    if (dup.length) return { error: "Ya existe una persona con ese correo." };

    if (id === admin.id && !roles.some((r) => r.role === "admin") && admin.isAdmin)
      return { error: "No puedes quitarte tu propio rol de administrador." };

    if (id) {
      await db
        .update(users)
        .set({ ...emailValues(data.email), fullName: data.fullName, title, updatedAt: new Date() })
        .where(eq(users.id, id));
    } else {
      const [u] = await db
        .insert(users)
        .values({ ...emailValues(data.email), fullName: data.fullName, title })
        .returning({ id: users.id });
      id = u.id;
    }
    const userId = id!;

    // Deberá cambiarla al entrar
    if (tempPassword) await setTemporaryPassword(userId, data.email, tempPassword);

    await db.delete(userRoles).where(eq(userRoles.userId, userId));
    await db.insert(userRoles).values(roles.map((r) => ({ userId, role: r.role, areaId: r.areaId })));

    // Permisos personalizados: default | grant | revoke
    await db
      .delete(permissions)
      .where(and(eq(permissions.userId, userId), eq(permissions.resourceType, "global"), isNull(permissions.resourceId)));
    const overrides = CAPABILITIES.map((c) => ({ action: c.key, v: str(fd, `cap_${c.key}`) })).filter(
      (o) => o.v === "grant" || o.v === "revoke"
    );
    if (overrides.length)
      await db.insert(permissions).values(
        overrides.map((o) => ({ userId, resourceType: "global", action: o.action, granted: o.v === "grant" }))
      );

    // Cuenta nueva: aviso de bienvenida (y correo, si está configurado)
    if (!str(fd, "id") && fd.get("sendWelcome") === "on") {
      const areaNames = new Map(
        (await db.select({ id: areas.id, name: areas.name }).from(areas)).map((a) => [a.id, a.name] as const)
      );
      await sendWelcome(userId, {
        fullName: data.fullName,
        access: roles.map((r) => ROLE_LABELS[r.role] + (r.areaId ? ` · ${areaNames.get(r.areaId) ?? ""}` : "")).join(", "),
        invitedBy: admin.fullName,
        hasTempPassword: !!tempPassword,
      });
    }

    await logActivity({
      userId: admin.id,
      action: str(fd, "id") ? "updated" : "created",
      entityType: "user",
      entityId: userId,
      summary: `${str(fd, "id") ? "actualizó el acceso de" : "dio acceso a"} ${data.fullName}`,
    });
  } catch (e) {
    return { error: errorMessage(e, "No se pudo guardar.") };
  }
  revalidatePath("/admin/usuarios");
  await flash(
    str(fd, "id")
      ? "Cambios guardados ✓"
      : fd.get("sendWelcome") === "on" && emailEnabled()
        ? "Acceso creado ✓ Le enviamos un correo de bienvenida."
        : "Acceso creado ✓"
  );
  redirect("/admin/usuarios");
}

/** Reenviar el aviso de bienvenida (para quien aún no entra) */
export async function resendWelcome(id: string): Promise<ActionState> {
  try {
    const admin = await adminUser();
    const userId = uuid.parse(id);
    const [u] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    assert(u, "La cuenta ya no existe.");
    assert(u.isActive, "La cuenta está desactivada: reactívala primero.");
    assert(readEmail({ emailEnc: u.emailEnc, emailPlain: u.email }), "La cuenta no tiene correo.");
    const roles = await db
      .select({ role: userRoles.role, area: areas.name })
      .from(userRoles)
      .leftJoin(areas, eq(areas.id, userRoles.areaId))
      .where(eq(userRoles.userId, userId));
    await sendWelcome(userId, {
      fullName: u.fullName,
      access: roles.map((r) => ROLE_LABELS[r.role] + (r.area ? ` · ${r.area}` : "")).join(", ") || "integrante",
      invitedBy: admin.fullName,
      hasTempPassword: u.mustChangePassword,
    });
    await logActivity({ userId: admin.id, action: "updated", entityType: "user", entityId: userId, summary: `reenvió la bienvenida a ${u.fullName}` });
    return {
      ok: true,
      message: emailEnabled()
        ? `Bienvenida reenviada a ${u.fullName.split(" ")[0]} ✓`
        : "Aviso creado. El envío de correos no está configurado: lo verá al entrar.",
    };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo reenviar la bienvenida.") };
  }
}

export async function setUserActive(id: string, active: boolean): Promise<ActionState> {
  try {
    const admin = await adminUser();
    assert(uuid.parse(id) !== admin.id, "No puedes desactivar tu propia cuenta.");
    const [u] = await db.update(users).set({ isActive: active, updatedAt: new Date() }).where(eq(users.id, id)).returning();
    await logActivity({
      userId: admin.id,
      action: "updated",
      entityType: "user",
      entityId: id,
      summary: `${active ? "reactivó" : "desactivó"} la cuenta de ${u?.fullName}`,
    });
    revalidatePath("/admin/usuarios");
    revalidatePath(`/admin/usuarios/${id}`);
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo actualizar.") };
  }
}

/**
 * Elimina la cuenta de la base de datos (solo admin).
 * Lo que la persona creó (tareas, eventos, comunicados, solicitudes, bitácora) se conserva sin autor;
 * se borran sus roles, permisos, asignaciones, notificaciones y comentarios en tareas.
 */
export async function deleteUser(id: string): Promise<ActionState> {
  try {
    const admin = await adminUser();
    assert(admin.isAdmin, "Solo el administrador puede eliminar cuentas.");
    const userId = uuid.parse(id);
    assert(userId !== admin.id, "No puedes eliminar tu propia cuenta.");
    const [u] = await db.select({ fullName: users.fullName }).from(users).where(eq(users.id, userId)).limit(1);
    if (!u) return { error: "La cuenta ya no existe." };

    // Todo o nada: si algo falla, no queda la cuenta a medio borrar
    await db.batch([
      db.update(tasks).set({ createdBy: null }).where(eq(tasks.createdBy, userId)),
      db.update(tasks).set({ assignedTo: null }).where(eq(tasks.assignedTo, userId)),
      db.delete(taskComments).where(eq(taskComments.userId, userId)),
      db.update(events).set({ createdBy: null }).where(eq(events.createdBy, userId)),
      db.update(events).set({ updatedBy: null }).where(eq(events.updatedBy, userId)),
      db.update(announcements).set({ createdBy: null }).where(eq(announcements.createdBy, userId)),
      db.update(requests).set({ createdBy: null }).where(eq(requests.createdBy, userId)),
      db.update(requests).set({ decidedBy: null }).where(eq(requests.decidedBy, userId)),
      db.update(requestComments).set({ userId: null }).where(eq(requestComments.userId, userId)),
      db.update(attachments).set({ uploadedBy: null }).where(eq(attachments.uploadedBy, userId)),
      db.update(subareas).set({ createdBy: null }).where(eq(subareas.createdBy, userId)),
      db.update(bitacoraEntries).set({ createdBy: null }).where(eq(bitacoraEntries.createdBy, userId)),
      db.update(directiveAgenda).set({ createdBy: null }).where(eq(directiveAgenda.createdBy, userId)),
      // En la agenda se deja el nombre escrito como responsable
      db
        .update(directiveAgenda)
        .set({ responsibleId: null, responsibleLabel: sql`coalesce(${directiveAgenda.responsibleLabel}, ${u.fullName})` })
        .where(eq(directiveAgenda.responsibleId, userId)),
      // Roles, permisos, notificaciones, asignaciones, participaciones y subáreas se borran en cascada
      db.delete(users).where(eq(users.id, userId)),
    ]);

    await logActivity({
      userId: admin.id,
      action: "deleted",
      entityType: "user",
      entityId: userId,
      summary: `eliminó la cuenta de ${u.fullName}`,
    });
  } catch (e) {
    return { error: errorMessage(e, "No se pudo eliminar la cuenta.") };
  }
  revalidatePath("/admin/usuarios");
  await flash("Cuenta eliminada.");
  redirect("/admin/usuarios");
}

/* ───────────── Notificaciones ───────────── */

/** Borra de la base de datos las notificaciones (de todas las personas) más antiguas que N semanas */
export async function purgeNotifications(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const admin = await adminUser();
    assert(admin.isAdmin, "Solo el administrador puede limpiar notificaciones.");
    const weeks = z.coerce
      .number()
      .refine((n) => (PURGE_WEEKS as readonly number[]).includes(n), "Elige una antigüedad válida.")
      .parse(str(fd, "weeks"));
    const onlyRead = str(fd, "scope") !== "all";
    const before = new Date(Date.now() - weeks * 7 * 86400000);
    const deleted = await db
      .delete(notifications)
      .where(and(lt(notifications.createdAt, before), onlyRead ? isNotNull(notifications.readAt) : undefined))
      .returning({ id: notifications.id });
    await logActivity({
      userId: admin.id,
      action: "deleted",
      entityType: "notification",
      summary: `limpió ${deleted.length} notificaciones ${onlyRead ? "leídas " : ""}de más de ${weeks} semana${weeks > 1 ? "s" : ""}`,
    });
    revalidatePath("/admin/notificaciones");
    revalidatePath("/", "layout");
    return {
      ok: true,
      message: deleted.length ? `Se eliminaron ${deleted.length} notificaciones.` : "No había notificaciones para eliminar con ese filtro.",
    };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo limpiar las notificaciones.") };
  }
}

/* ───────────── Áreas ───────────── */

function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** "marketing", "marketing-2"… (el slug es único y se usa en la URL del área) */
async function uniqueSlug(base: string) {
  const taken = new Set(
    (await db.select({ slug: areas.slug }).from(areas).where(sql`${areas.slug} like ${base + "%"}`)).map((r) => r.slug)
  );
  let slug = base;
  for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
  return slug;
}

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color inválido.");

export async function saveArea(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const admin = await adminUser();
    const id = str(fd, "id") || null;
    const name = z.string().min(2, "Escribe el nombre.").max(80).parse(str(fd, "name"));
    const color = hex.parse(str(fd, "color") || "#6366F1");
    const values = {
      name,
      color,
      description: strOrNull(fd, "description"),
      sortOrder: Number(str(fd, "sortOrder")) || 0,
      isActive: fd.get("hasActive") ? fd.get("isActive") === "on" : true,
      updatedAt: new Date(),
    };
    const dup = await db
      .select({ id: areas.id })
      .from(areas)
      .where(and(eq(areas.name, name), id ? ne(areas.id, id) : undefined))
      .limit(1);
    if (dup.length) return { error: "Ya existe un área con ese nombre." };

    let areaId = id;
    if (id) {
      await db.update(areas).set(values).where(eq(areas.id, id));
      await db.update(calendars).set({ name }).where(and(eq(calendars.areaId, id), eq(calendars.type, "area")));
    } else {
      const [a] = await db.insert(areas).values({ ...values, slug: await uniqueSlug(slugify(name) || "area") }).returning({ id: areas.id });
      areaId = a.id;
    }
    // Cada área tiene su calendario
    const existing = await db
      .select({ id: calendars.id })
      .from(calendars)
      .where(and(eq(calendars.areaId, areaId!), eq(calendars.type, "area")))
      .limit(1);
    if (!existing.length) await db.insert(calendars).values({ name, type: "area", areaId: areaId! });

    await logActivity({ userId: admin.id, action: id ? "updated" : "created", entityType: "area", entityId: areaId, summary: `${id ? "editó" : "creó"} el área ${name}` });
    revalidatePath("/admin/areas");
    revalidatePath("/areas");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo guardar el área.") };
  }
}

/* ───────────── Calendarios ───────────── */

export async function createPrivateCalendar(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const admin = await adminUser();
    const name = z.string().min(2, "Escribe el nombre.").max(80).parse(str(fd, "name"));
    const color = hex.parse(str(fd, "color") || "#18181B");
    const [c] = await db.insert(calendars).values({ name, color, type: "private" }).returning({ id: calendars.id });
    const roles = list(fd, "roles").filter((r) => ASSIGNABLE_ROLES.includes(r as UserRole)) as UserRole[];
    if (roles.length)
      await db.insert(calendarAccess).values(roles.map((role) => ({ calendarId: c.id, role, level: "editar" as const })));
    await logActivity({ userId: admin.id, action: "created", entityType: "calendar", entityId: c.id, summary: `creó el calendario privado ${name}` });
    revalidatePath("/admin/calendarios");
    revalidatePath("/calendario");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo crear el calendario.") };
  }
}

export async function updateCalendar(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    await adminUser();
    const id = uuid.parse(str(fd, "id"));
    const name = z.string().min(2).max(80).parse(str(fd, "name"));
    const colorRaw = str(fd, "color");
    await db
      .update(calendars)
      .set({ name, color: colorRaw ? hex.parse(colorRaw) : null, isActive: fd.get("isActive") === "on" })
      .where(eq(calendars.id, id));
    revalidatePath("/admin/calendarios");
    revalidatePath("/calendario");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo guardar.") };
  }
}

export async function addCalendarAccess(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const admin = await adminUser();
    const calendarId = uuid.parse(str(fd, "calendarId"));
    const subject = str(fd, "subject");
    const level = z.enum(["ver", "editar", "administrar"]).parse(str(fd, "level"));
    let userId: string | null = null;
    let role: UserRole | null = null;
    if (subject.startsWith("user:")) userId = uuid.parse(subject.slice(5));
    else if (subject.startsWith("role:") && ASSIGNABLE_ROLES.includes(subject.slice(5) as UserRole)) role = subject.slice(5) as UserRole;
    else return { error: "Elige una persona o un rol." };

    await db
      .delete(calendarAccess)
      .where(
        and(
          eq(calendarAccess.calendarId, calendarId),
          userId ? eq(calendarAccess.userId, userId) : eq(calendarAccess.role, role!)
        )
      );
    await db.insert(calendarAccess).values({ calendarId, userId, role, level });
    await logActivity({ userId: admin.id, action: "updated", entityType: "calendar", entityId: calendarId, summary: "cambió los accesos de un calendario" });
    revalidatePath("/admin/calendarios");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo dar acceso.") };
  }
}

export async function removeCalendarAccess(id: string): Promise<ActionState> {
  try {
    await adminUser();
    await db.delete(calendarAccess).where(eq(calendarAccess.id, uuid.parse(id)));
    revalidatePath("/admin/calendarios");
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo quitar el acceso.") };
  }
}
