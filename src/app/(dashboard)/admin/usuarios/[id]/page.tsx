import { notFound } from "next/navigation";
import { Mail, Trash2 } from "lucide-react";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { permissions, userRoles, users } from "@/db/schema";
import { requireCapability } from "@/lib/auth/session";
import { readEmail } from "@/lib/auth/email-crypto";
import { getActiveAreas } from "@/lib/queries/common";
import { DIRECTIVA_SLUG } from "@/lib/queries/areas";
import { deleteUser, resendWelcome, setUserActive } from "@/lib/actions/admin";
import { formatDateTime } from "@/lib/dates";
import { UserForm } from "@/components/admin/admin-forms";
import { PasswordAdminCard } from "@/components/admin/password-admin";
import { ActionButton } from "@/components/forms";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "Editar acceso" };

export default async function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const me = await requireCapability("manage_users");
  const [u] = await db.select().from(users).where(eq(users.id, id)).limit(1);
  if (!u) notFound();
  const [roles, perms, areas] = await Promise.all([
    db.select().from(userRoles).where(eq(userRoles.userId, id)),
    db
      .select()
      .from(permissions)
      .where(and(eq(permissions.userId, id), eq(permissions.resourceType, "global"), isNull(permissions.resourceId))),
    getActiveAreas(),
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={u.fullName}
        description={u.lastLoginAt ? `Último ingreso: ${formatDateTime(u.lastLoginAt)}` : "Aún no ha iniciado sesión"}
      />
      {!u.lastLoginAt && u.isActive && (
        <Card className="flex flex-col gap-3 border-amber-200 bg-amber-50/60 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="min-w-0">
            <p className="text-sm font-medium text-zinc-900">Aún no ha entrado a la plataforma</p>
            <p className="text-xs text-zinc-600">
              Reenvíale el correo de bienvenida con el enlace para entrar. Cuenta creada el {formatDateTime(u.createdAt)}.
            </p>
          </div>
          <ActionButton
            action={resendWelcome.bind(null, id)}
            className="justify-center rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium whitespace-nowrap text-zinc-800 shadow-xs hover:bg-zinc-50"
          >
            <Mail className="size-4" /> Reenviar bienvenida
          </ActionButton>
        </Card>
      )}
      <UserForm
        areas={areas.filter((a) => a.slug !== DIRECTIVA_SLUG)}
        values={{
          id,
          email: readEmail({ emailEnc: u.emailEnc, emailPlain: u.email }),
          fullName: u.fullName,
          title: u.title ?? "",
          roles: roles.map((r) => ({ role: r.role, areaId: r.areaId })),
          overrides: Object.fromEntries(perms.map((p) => [p.action, p.granted ? "grant" : "revoke"])),
        }}
      />
      <PasswordAdminCard userId={id} name={u.fullName} hasPassword={!!u.passwordHash} isActive={u.isActive} />
      {id !== me.id && (
        <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-zinc-900">{u.isActive ? "Desactivar acceso" : "Cuenta desactivada"}</p>
            <p className="text-xs text-zinc-500">
              {u.isActive
                ? "La persona no podrá entrar. Su historial, tareas y comentarios se conservan."
                : "Reactívala para que pueda volver a entrar."}
            </p>
          </div>
          <ActionButton
            action={setUserActive.bind(null, id, !u.isActive)}
            success={u.isActive ? "Acceso desactivado." : "Acceso reactivado ✓"}
            confirm={u.isActive ? `¿Desactivar el acceso de ${u.fullName}?` : undefined}
            className={
              u.isActive
                ? "rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
                : "rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800"
            }
          >
            {u.isActive ? "Desactivar" : "Reactivar"}
          </ActionButton>
        </Card>
      )}
      {id !== me.id && me.isAdmin && (
        <Card className="flex flex-col gap-3 border-red-200 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-red-700">Eliminar cuenta</p>
            <p className="text-xs text-zinc-500">
              Se borra de la base de datos con sus roles, permisos, notificaciones y comentarios en tareas. Lo que creó (tareas,
              eventos, comunicados, solicitudes) se conserva sin autor. No se puede deshacer.
            </p>
          </div>
          <ActionButton
            action={deleteUser.bind(null, id)}
            confirm={`¿Eliminar definitivamente la cuenta de ${u.fullName}? No se puede deshacer.`}
            className="shrink-0 rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700"
          >
            <Trash2 className="size-4" /> Eliminar cuenta
          </ActionButton>
        </Card>
      )}
    </div>
  );
}
