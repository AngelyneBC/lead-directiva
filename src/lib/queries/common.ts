import { cache } from "react";
import { and, asc, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/db";
import { areas, calendarAccess, calendars, userRoles, users } from "@/db/schema";
import { calendarLevel, can, seesRestrictedArea, ROLE_LABELS, type AccessLevel, type SessionUser } from "@/lib/auth/permissions";
import type { UserRole } from "@/types";
import { emailColumns, readEmail } from "@/lib/auth/email-crypto";

export const DEFAULT_COLOR = "#6366F1";

export type AreaLite = { id: string; name: string; slug: string; color: string };

/** ¿La persona en sesión puede ver áreas reservadas (Directiva Superior)? Admin, Presidencia, VP y Chief of Staff */
export const seesRestrictedAreas = cache(async () => {
  const u = await getCurrentUser();
  return !!u && seesRestrictedArea(u);
});

export const getActiveAreas = cache(async (): Promise<AreaLite[]> => {
  const showRestricted = await seesRestrictedAreas();
  return db
    .select({ id: areas.id, name: areas.name, slug: areas.slug, color: areas.color })
    .from(areas)
    .where(showRestricted ? eq(areas.isActive, true) : and(eq(areas.isActive, true), eq(areas.restricted, false)))
    .orderBy(asc(areas.sortOrder), asc(areas.name));
});

/** Todas las áreas (también las inactivas) por id: para mostrar destinatarios guardados */
export const getAreaLookup = cache(async () => {
  const rows = await db
    .select({ id: areas.id, name: areas.name, color: areas.color, sortOrder: areas.sortOrder })
    .from(areas)
    .where((await seesRestrictedAreas()) ? undefined : eq(areas.restricted, false));
  return new Map(rows.map((a) => [a.id, a]));
});

export type Recipient = { key: string; name: string; color: string | null };

/** Etiquetas de destinatarios (áreas en su orden y luego roles de la directiva) */
export function recipientLabels(
  lookup: Awaited<ReturnType<typeof getAreaLookup>>,
  areaIds: string[],
  roles: UserRole[]
): Recipient[] {
  const areaItems = areaIds
    .map((id) => lookup.get(id))
    .filter((a): a is NonNullable<typeof a> => !!a)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    .map((a) => ({ key: a.id, name: a.name, color: a.color }));
  const order: UserRole[] = ["presidencia", "vicepresidencia", "chief_of_staff", "lider", "sublider"];
  const plural: Partial<Record<UserRole, string>> = { lider: "Líderes", sublider: "Sublíderes" };
  const roleItems = [...roles]
    .sort((a, b) => order.indexOf(a) - order.indexOf(b))
    .map((r) => ({ key: r, name: plural[r] ?? ROLE_LABELS[r], color: null }));
  return [...roleItems, ...areaItems];
}

export type UserLite = {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  title: string | null;
  areaIds: string[];
  /** Es líder o sublíder de algún área */
  leads?: boolean;
  /** Áreas donde es líder o sublíder */
  leadAreaIds?: string[];
  /** Rol en Directiva Superior, si tiene */
  dsRole?: "presidencia" | "vicepresidencia" | "chief_of_staff";
};

/** Personas activas (para selectores de responsables / asignados) */
export const getActiveUsers = cache(async (): Promise<UserLite[]> => {
  const [rows, roles] = await Promise.all([
    db
      .select({
        id: users.id,
        fullName: users.fullName,
        ...emailColumns,
        avatarUrl: users.avatarUrl,
        title: users.title,
      })
      .from(users)
      .where(eq(users.isActive, true))
      .orderBy(asc(users.fullName)),
    db.select({ userId: userRoles.userId, areaId: userRoles.areaId, role: userRoles.role }).from(userRoles),
  ]);
  return rows.map(({ emailEnc, emailPlain, ...u }) => ({
    ...u,
    email: readEmail({ emailEnc, emailPlain }),
    areaIds: [...new Set(roles.filter((r) => r.userId === u.id && r.areaId).map((r) => r.areaId as string))],
    leads: roles.some((r) => r.userId === u.id && (r.role === "lider" || r.role === "sublider")),
    leadAreaIds: [
      ...new Set(
        roles
          .filter((r) => r.userId === u.id && r.areaId && (r.role === "lider" || r.role === "sublider"))
          .map((r) => r.areaId as string)
      ),
    ],
    dsRole: (["presidencia", "vicepresidencia", "chief_of_staff"] as const).find((ds) =>
      roles.some((r) => r.userId === u.id && r.role === ds)
    ),
  }));
});

/**
 * Personas que el usuario puede elegir en los selectores (asignar tareas, invitar a eventos):
 * la directiva ve a todos; líderes, sublíderes y miembros solo a su equipo (sus áreas).
 * `keep` conserva a quienes ya estaban elegidos para no perderlos al editar.
 */
export function teamFor(user: SessionUser, all: UserLite[], keep: string[] = []) {
  if (user.isDirectiva || can(user, "manage_all_tasks")) return all;
  return all.filter((u) => u.id === user.id || keep.includes(u.id) || u.areaIds.some((a) => user.areaIds.includes(a)));
}

/** Áreas cuyo equipo completo puede agregar de un clic */
export function teamAreasFor<T extends { id: string }>(user: SessionUser, areas: T[]) {
  return user.isDirectiva || can(user, "manage_all_tasks") ? areas : areas.filter((a) => user.areaIds.includes(a.id));
}

export type CalendarWithLevel = {
  id: string;
  name: string;
  type: "general" | "area" | "private";
  areaId: string | null;
  ownerId: string | null;
  color: string;
  level: AccessLevel;
};

/** Calendarios que el usuario puede ver, con su nivel de acceso */
export const getCalendarsForUser = cache(async (user: SessionUser): Promise<CalendarWithLevel[]> => {
  return (await getAllCalendarsWithLevel(user)).filter((c) => c.level !== "none");
});

/** Todos los calendarios activos con el nivel del usuario (incluye "none": sirve para eventos donde participa) */
export const getAllCalendarsWithLevel = cache(async (user: SessionUser): Promise<CalendarWithLevel[]> => {
  const [cals, access, areaRows] = await Promise.all([
    db.select().from(calendars).where(eq(calendars.isActive, true)),
    db.select().from(calendarAccess),
    getActiveAreas(),
  ]);
  const areaById = new Map(areaRows.map((a) => [a.id, a]));
  const typeOrder = { general: 0, area: 1, private: 2 } as const;

  return cals
    .filter((c) => c.type !== "area" || !c.areaId || areaById.has(c.areaId))
    .map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
      areaId: c.areaId,
      ownerId: c.ownerId,
      color: c.color || (c.areaId ? areaById.get(c.areaId)?.color : null) || DEFAULT_COLOR,
      level: calendarLevel(user, c, access),
    }))
    .sort((a, b) => typeOrder[a.type] - typeOrder[b.type] || a.name.localeCompare(b.name));
});

export { initials } from "@/lib/utils";
