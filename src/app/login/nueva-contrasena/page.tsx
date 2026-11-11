import Link from "next/link";
import { findValidToken, MIN_PASSWORD } from "@/lib/auth/password";
import { AuthShell } from "@/components/auth/auth-shell";
import { ChoosePasswordForm } from "@/components/auth/choose-password-form";

// El enlace lleva el token: que no se filtre a otros sitios
export const metadata = { title: "Elegir contraseña", referrer: "no-referrer" as const };

export default async function ChoosePasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token = "" } = await searchParams;
  const valid = await findValidToken(token);

  return (
    <AuthShell title="Elige tu contraseña">
      {valid ? (
        <>
          <p className="text-sm text-zinc-600">
            Para <span className="font-medium text-zinc-900">{valid.email}</span>
          </p>
          <ChoosePasswordForm token={token} minLength={MIN_PASSWORD} />
        </>
      ) : (
        <div className="space-y-3 text-sm text-zinc-600">
          <p className="font-medium text-zinc-900">Este enlace ya no sirve</p>
          <p>Puede que haya vencido (dura 60 minutos), que ya lo hayas usado o que hayas pedido uno más nuevo.</p>
          <Link
            href="/login/contrasena"
            className="block w-full rounded-lg bg-zinc-900 px-4 py-2.5 text-center text-sm font-medium text-white hover:bg-zinc-800"
          >
            Pedir un enlace nuevo
          </Link>
        </div>
      )}
    </AuthShell>
  );
}
