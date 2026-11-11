import { redirect } from "next/navigation";
import { requestPasswordLink } from "@/lib/auth/password";
import { AuthShell } from "@/components/auth/auth-shell";

export const metadata = { title: "Recuperar contraseña" };

export default async function PasswordLinkPage({ searchParams }: { searchParams: Promise<{ enviado?: string }> }) {
  const { enviado } = await searchParams;

  async function send(formData: FormData) {
    "use server";
    await requestPasswordLink(String(formData.get("email") ?? ""));
    redirect("/login/contrasena?enviado=1");
  }

  return (
    <AuthShell title="Recuperar contraseña">
      {enviado ? (
        <div className="space-y-2 text-sm text-zinc-600">
          <p className="font-medium text-zinc-900">Revisa tu correo</p>
          <p>
            Si ese correo está registrado en LEAD, te enviamos un enlace para elegir tu contraseña. Vence en 60 minutos y sirve
            una sola vez.
          </p>
          <p className="text-xs text-zinc-500">
            ¿No llegó en unos minutos? Revisa spam y confirma con el administrador cuál es el correo que registró para ti:
            solo funciona con ese.
          </p>
        </div>
      ) : (
        <form action={send} className="space-y-3">
          <p className="text-sm text-zinc-600">
            Escribe <span className="font-medium text-zinc-900">el mismo correo que el administrador registró</span> para ti.
            Te enviaremos un enlace para elegir una contraseña nueva.
          </p>
          <div>
            <label className="label" htmlFor="email">Correo</label>
            <input id="email" name="email" type="email" required autoComplete="email" className="field" placeholder="tu-correo@gmail.com" />
          </div>
          <button className="w-full rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800">
            Enviar enlace
          </button>
        </form>
      )}
    </AuthShell>
  );
}
