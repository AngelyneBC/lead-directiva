import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthError, CredentialsSignin } from "next-auth";
import { signIn, devLoginEnabled, enabledProviders, passwordLoginEnabled } from "@/auth";
import { getCurrentUser } from "@/lib/auth/session";
import { SHORT_SESSION_HOURS } from "@/lib/auth/password";
import { PasswordField } from "@/components/auth/password-field";

export const metadata = { title: "Iniciar sesión" };

const ERRORS: Record<string, string> = {
  AccessDenied:
    "Este correo no tiene acceso. Pide al administrador que registre tu correo en la plataforma.",
  CredentialsSignin: "No se pudo iniciar sesión con ese correo.",
  BadPassword: "Correo o contraseña incorrectos.",
  TooMany: "Demasiados intentos fallidos. Espera 15 minutos o recupera tu contraseña.",
  Configuration: "Error de configuración del inicio de sesión. Avisa al administrador.",
};

function safeCallback(v?: string) {
  return v && v.startsWith("/") && !v.startsWith("//") ? v : "/";
}

function backUrl(err: string, redirectTo: string) {
  return `/login?error=${err}${redirectTo !== "/" ? `&callbackUrl=${encodeURIComponent(redirectTo)}` : ""}`;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; callbackUrl?: string; ok?: string }>;
}) {
  const { error, callbackUrl, ok } = await searchParams;
  if (await getCurrentUser()) redirect("/");
  const redirectTo = safeCallback(callbackUrl);

  async function oauth(formData: FormData) {
    "use server";
    await signIn(String(formData.get("provider")), { redirectTo });
  }

  async function passwordLogin(formData: FormData) {
    "use server";
    try {
      await signIn("password", {
        email: formData.get("email"),
        password: formData.get("password"),
        shared: formData.get("shared") === "on" ? "on" : "",
        redirectTo,
      });
    } catch (e) {
      if (e instanceof CredentialsSignin) redirect(backUrl(e.code === "too_many" ? "TooMany" : "BadPassword", redirectTo));
      if (e instanceof AuthError) redirect(backUrl(e.type === "AccessDenied" ? "AccessDenied" : "BadPassword", redirectTo));
      throw e;
    }
  }

  async function devLogin(formData: FormData) {
    "use server";
    try {
      await signIn("dev", { email: formData.get("email"), redirectTo });
    } catch (e) {
      if (e instanceof AuthError) redirect(`/login?error=${e.type === "AccessDenied" ? "AccessDenied" : "CredentialsSignin"}`);
      throw e;
    }
  }

  const hasGoogle = enabledProviders.includes("google");
  const hasMicrosoft = enabledProviders.includes("microsoft-entra-id");

  return (
    <main className="flex min-h-dvh items-center justify-center bg-zinc-50 p-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-lead.png" alt="LeadSpace" className="mb-4 size-14 object-contain" />
          <h1 className="text-xl font-semibold tracking-tight">LeadSpace</h1>
          <p className="mt-1 text-sm text-zinc-500">Plataforma interna de LEAD at ULima</p>
        </div>

        <div className="card space-y-4 p-6">
          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {ERRORS[error] ?? "No se pudo iniciar sesión. Intenta de nuevo."}
            </p>
          )}

          {ok === "password" && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              Listo, tu contraseña quedó guardada. Ya puedes entrar con ella.
            </p>
          )}

          <p className="text-sm text-zinc-600">
            Entra con el correo que registraste en LEAD. Si aún no tienes acceso, pídeselo al administrador.
          </p>

          {passwordLoginEnabled && (
            <form action={passwordLogin} className="space-y-3">
              <div>
                <label className="label" htmlFor="email">Correo</label>
                <input id="email" name="email" type="email" required autoComplete="username" className="field" placeholder="tu-correo@gmail.com" />
              </div>
              <div>
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <label className="text-sm font-medium text-zinc-700" htmlFor="password">Contraseña</label>
                  <Link href="/login/contrasena" className="text-xs font-medium text-brand-600 hover:underline">
                    ¿La olvidaste?
                  </Link>
                </div>
                <PasswordField id="password" name="password" autoComplete="current-password" />
              </div>
              <label className="flex items-start gap-2 text-sm text-zinc-700">
                <input type="checkbox" name="shared" className="mt-0.5 size-4 shrink-0 accent-brand-600" />
                <span>
                  Es un dispositivo prestado o compartido
                  <span className="block text-xs text-zinc-500">
                    La sesión se cierra sola en {SHORT_SESSION_HOURS} horas. No guardes la contraseña en el navegador.
                  </span>
                </span>
              </label>
              <button className="w-full rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800">
                Entrar
              </button>
              <p className="text-center text-xs leading-relaxed text-zinc-500">
                ¿Aún no tienes contraseña?{" "}
                {hasGoogle ? "Entra con Google y créala en “Mi cuenta”, o pídele una temporal al administrador." : "Pídele una temporal al administrador."}
              </p>
            </form>
          )}

          {passwordLoginEnabled && (hasGoogle || hasMicrosoft) && (
            <div className="flex items-center gap-3 text-xs text-zinc-400">
              <span className="h-px flex-1 bg-zinc-200" /> o <span className="h-px flex-1 bg-zinc-200" />
            </div>
          )}

          {hasGoogle && (
            <form action={oauth}>
              <input type="hidden" name="provider" value="google" />
              <button className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium shadow-xs hover:bg-zinc-50">
                <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
                  <path fill="#4285F4" d="M22.6 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z" />
                  <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1-3.7 1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z" />
                  <path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.8l3.7-2.8z" />
                  <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z" />
                </svg>
                Continuar con Google
              </button>
            </form>
          )}

          {hasMicrosoft && (
            <form action={oauth}>
              <input type="hidden" name="provider" value="microsoft-entra-id" />
              <button className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium shadow-xs hover:bg-zinc-50">
                <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
                  <path fill="#F25022" d="M2 2h9.5v9.5H2z" />
                  <path fill="#7FBA00" d="M12.5 2H22v9.5h-9.5z" />
                  <path fill="#00A4EF" d="M2 12.5h9.5V22H2z" />
                  <path fill="#FFB900" d="M12.5 12.5H22V22h-9.5z" />
                </svg>
                Continuar con Microsoft
              </button>
            </form>
          )}

          {devLoginEnabled && (
            <form action={devLogin} className="space-y-2 border-t border-dashed border-zinc-200 pt-4">
              <p className="text-xs font-medium text-amber-700">Modo desarrollo (no disponible en producción)</p>
              <input name="email" type="email" required placeholder="correo@ejemplo.com" className="field" />
              <button className="w-full rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800">
                Entrar con correo
              </button>
            </form>
          )}

          {!hasGoogle && !hasMicrosoft && !devLoginEnabled && !passwordLoginEnabled && (
            <p className="text-sm text-amber-700">
              No hay ningún método de inicio de sesión configurado. Revisa las variables AUTH_* en el archivo .env.
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
