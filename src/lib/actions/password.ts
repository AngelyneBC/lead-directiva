"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { actionUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { sendPasswordLink, setPasswordWithToken } from "@/lib/auth/password";
import { logActivity } from "@/lib/services/activity";
import { assert, errorMessage, str, uuid, type ActionState } from "./_shared";

/** Guarda la contraseña nueva desde el enlace del correo */
export async function choosePassword(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const token = str(fd, "token");
  const password = String(fd.get("password") ?? "");
  if (password !== String(fd.get("confirm") ?? "")) return { error: "Las dos contraseñas no coinciden." };
  const res = await setPasswordWithToken(token, password);
  if (res.error) return { error: res.error };
  redirect("/login?ok=password");
}

/** Admin: envía a una persona el enlace para crear (o restablecer) su contraseña */
export async function adminSendPasswordLink(userId: string): Promise<ActionState> {
  try {
    const me = await actionUser();
    assert(can(me, "manage_users"), "Solo el administrador puede hacer esto.");
    const id = uuid.parse(userId);
    const [u] = await db
      .select({ id: users.id, email: users.email, fullName: users.fullName, isActive: users.isActive, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    if (!u) return { error: "La persona ya no existe." };
    if (!u.isActive) return { error: "La cuenta está desactivada." };
    const sent = await sendPasswordLink({ id: u.id, email: u.email, fullName: u.fullName, hasPassword: !!u.passwordHash });
    if (!sent.ok) return { error: "No se pudo enviar el correo. Revisa la configuración de correos." };
    await logActivity({
      userId: me.id,
      action: "updated",
      entityType: "user",
      entityId: id,
      summary: `envió a ${u.fullName} un enlace para crear su contraseña`,
    });
    return { ok: true, message: `Enlace enviado a ${u.email}.` };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo enviar el enlace.") };
  }
}

/** Admin: quita la contraseña (solo podrá entrar con Google) y cierra sus sesiones abiertas */
export async function adminRemovePassword(userId: string): Promise<ActionState> {
  try {
    const me = await actionUser();
    assert(can(me, "manage_users"), "Solo el administrador puede hacer esto.");
    const id = uuid.parse(userId);
    const [u] = await db
      .update(users)
      .set({ passwordHash: null, passwordChangedAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning({ fullName: users.fullName });
    if (!u) return { error: "La persona ya no existe." };
    await logActivity({ userId: me.id, action: "updated", entityType: "user", entityId: id, summary: `quitó la contraseña de ${u.fullName}` });
    revalidatePath(`/admin/usuarios/${id}`);
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo quitar la contraseña.") };
  }
}
