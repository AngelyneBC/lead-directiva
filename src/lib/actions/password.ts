"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { AuthError } from "next-auth";
import { auth, signIn } from "@/auth";
import { actionUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { emailColumns, readEmail } from "@/lib/auth/email-crypto";
import { sendPasswordLink, setOwnPassword, setPasswordWithToken } from "@/lib/auth/password";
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

/** Crear o cambiar la contraseña propia (desde "Mi cuenta") */
export async function changeMyPassword(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let relogin: { email: string; password: string; short: boolean } | null = null;
  try {
    const user = await actionUser();
    const password = String(fd.get("password") ?? "");
    if (password !== String(fd.get("confirm") ?? "")) return { error: "Las dos contraseñas no coinciden." };
    const res = await setOwnPassword(user.id, String(fd.get("current") ?? ""), password);
    if (res.error) return { error: res.error };
    await logActivity({ userId: user.id, action: "updated", entityType: "user", entityId: user.id, summary: "actualizó su contraseña" });
    if (res.relogin && res.email) {
      const session = await auth();
      relogin = { email: res.email, password, short: !!(session as { short?: boolean } | null)?.short };
    }
  } catch (e) {
    return { error: errorMessage(e, "No se pudo guardar la contraseña.") };
  }
  // Cambió una contraseña existente: sus otras sesiones se cerraron; esta se renueva con la nueva
  if (relogin) {
    try {
      await signIn("password", {
        email: relogin.email,
        password: relogin.password,
        shared: relogin.short ? "on" : "",
        redirectTo: "/cuenta?ok=1",
      });
    } catch (e) {
      // Si no se pudo renovar, que entre de nuevo con su contraseña nueva
      if (e instanceof AuthError) redirect("/login?ok=password");
      throw e;
    }
  }
  revalidatePath("/", "layout");
  redirect("/cuenta?ok=1");
}

/** Admin: envía a una persona el enlace para crear (o restablecer) su contraseña */
export async function adminSendPasswordLink(userId: string): Promise<ActionState> {
  try {
    const me = await actionUser();
    assert(can(me, "manage_users"), "Solo el administrador puede hacer esto.");
    const id = uuid.parse(userId);
    const [u] = await db
      .select({ id: users.id, ...emailColumns, fullName: users.fullName, isActive: users.isActive, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    if (!u) return { error: "La persona ya no existe." };
    if (!u.isActive) return { error: "La cuenta está desactivada." };
    const email = readEmail(u);
    const sent = await sendPasswordLink({ id: u.id, email, fullName: u.fullName, hasPassword: !!u.passwordHash });
    if (!sent.ok) return { error: "No se pudo enviar el correo. Revisa la configuración de correos." };
    await logActivity({
      userId: me.id,
      action: "updated",
      entityType: "user",
      entityId: id,
      summary: `envió a ${u.fullName} un enlace para crear su contraseña`,
    });
    return { ok: true, message: `Enlace enviado a ${email}.` };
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
