import { eq } from "drizzle-orm";
import { KeyRound } from "lucide-react";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireUser } from "@/lib/auth/session";
import { enabledProviders } from "@/auth";
import { MIN_PASSWORD } from "@/lib/auth/password";
import { MyPasswordForm } from "@/components/auth/my-password-form";
import { Card, CardHeader, PageHeader } from "@/components/ui";

export const metadata = { title: "Mi cuenta" };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const { ok } = await searchParams;
  const user = await requireUser();
  const [u] = await db
    .select({ passwordHash: users.passwordHash, mustChangePassword: users.mustChangePassword })
    .from(users)
    .where(eq(users.id, user.id))
    .limit(1);
  const hasPassword = !!u?.passwordHash;
  const hasGoogle = enabledProviders.includes("google");

  return (
    <div className="mx-auto max-w-xl space-y-5">
      <PageHeader title="Mi cuenta" description={`${user.fullName} · ${user.email}`} />

      {u?.mustChangePassword && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Entraste con una contraseña temporal que te dio el administrador. Elige una nueva para seguir usando la plataforma.
        </p>
      )}
      {ok && !u?.mustChangePassword && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Listo, tu contraseña quedó guardada.
        </p>
      )}

      <Card>
        <CardHeader title="Formas de entrar" className="px-4 sm:px-5" />
        <ul className="divide-y divide-zinc-100 text-sm">
          {hasGoogle && (
            <li className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
              <span className="text-zinc-700">Con Google</span>
              <span className="text-xs text-zinc-500">Con la cuenta de {user.email}</span>
            </li>
          )}
          <li className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <span className="text-zinc-700">Con correo y contraseña</span>
            <span className={`text-xs font-medium ${hasPassword ? "text-emerald-700" : "text-zinc-500"}`}>
              {hasPassword ? "Activado" : "Aún no tienes contraseña"}
            </span>
          </li>
        </ul>
      </Card>

      <Card>
        <CardHeader
          title={
            <span className="inline-flex items-center gap-2">
              <KeyRound className="size-4 text-zinc-400" /> {hasPassword ? "Cambiar contraseña" : "Crear contraseña"}
            </span>
          }
          className="px-4 sm:px-5"
        />
        <div className="p-4 sm:p-5">
          {!hasPassword && (
            <p className="mb-4 text-sm text-zinc-600">
              Así podrás entrar desde cualquier dispositivo con <span className="font-medium">{user.email}</span> y tu
              contraseña, sin iniciar sesión en Google.
            </p>
          )}
          <MyPasswordForm hasPassword={hasPassword} minLength={MIN_PASSWORD} />
        </div>
      </Card>
    </div>
  );
}
