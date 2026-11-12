import { cache } from "react";
import { redirect, notFound } from "next/navigation";
import { headers } from "next/headers";
import { and, eq, isNull } from "drizzle-orm";
import { auth } from "@/auth";
import { db } from "@/db";
import { permissions, userRoles, users } from "@/db/schema";
import { buildSessionUser, can, type Capability, type SessionUser } from "./permissions";
import { emailColumns, readEmail } from "./email-crypto";

/** Usuario actual (cacheado por request). null si no hay sesión válida o está desactivado. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth();
  const id = (session?.user as { id?: string } | undefined)?.id;
  if (!id) return null;
  // Sesiones antiguas (sin authAt) se toman como iniciadas hace mucho
  return loadSessionUser(id, (session as { authAt?: number } | null)?.authAt ?? 0);
});

/**
 * Arma el usuario con roles y permisos a partir de su id (null si no existe o está desactivado).
 * `authAt`: cuándo inició sesión; si su contraseña cambió después, la sesión ya no vale.
 */
export async function loadSessionUser(id: string, authAt?: number): Promise<SessionUser | null> {
  const [u] = await db
    .select({
      id: users.id,
      ...emailColumns,
      fullName: users.fullName,
      title: users.title,
      avatarUrl: users.avatarUrl,
      isActive: users.isActive,
      passwordChangedAt: users.passwordChangedAt,
      mustChangePassword: users.mustChangePassword,
    })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);
  if (!u || !u.isActive) return null;
  if (authAt !== undefined && u.passwordChangedAt && u.passwordChangedAt.getTime() > authAt) return null;

  const [roles, overrides] = await Promise.all([
    db.select({ role: userRoles.role, areaId: userRoles.areaId }).from(userRoles).where(eq(userRoles.userId, id)),
    db
      .select({ action: permissions.action, granted: permissions.granted })
      .from(permissions)
      .where(and(eq(permissions.userId, id), eq(permissions.resourceType, "global"), isNull(permissions.resourceId))),
  ]);

  return buildSessionUser(
    {
      id: u.id,
      email: readEmail(u),
      fullName: u.fullName,
      title: u.title,
      avatarUrl: u.avatarUrl,
      mustChangePassword: u.mustChangePassword,
    },
    roles,
    overrides
  );
}

/** Para páginas: redirige a /login si no hay sesión */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  // Contraseña temporal del admin: hasta cambiarla solo puede estar en "Mi cuenta"
  if (user.mustChangePassword && (await headers()).get("x-pathname") !== "/cuenta") redirect("/cuenta");
  return user;
}

/** Para páginas: 404 si no tiene el permiso */
export async function requireCapability(cap: Capability): Promise<SessionUser> {
  const user = await requireUser();
  if (!can(user, cap)) notFound();
  return user;
}

export class AuthError extends Error {}

/** Para server actions: lanza error si no hay sesión */
export async function actionUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("Tu sesión expiró. Vuelve a iniciar sesión.");
  return user;
}
