"use client";

import { useState, useTransition } from "react";
import { KeyRound, Loader2 } from "lucide-react";
import { adminRemovePassword, adminSendPasswordLink } from "@/lib/actions/password";
import { Card } from "@/components/ui";

/** Admin: estado de la contraseña de una persona, enviar enlace para crearla y quitarla */
export function PasswordAdminCard({
  userId,
  name,
  hasPassword,
  isActive,
}: {
  userId: string;
  name: string;
  hasPassword: boolean;
  isActive: boolean;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const run = (fn: () => ReturnType<typeof adminSendPasswordLink>, okText?: string) =>
    start(async () => {
      setMsg(null);
      const r = await fn();
      if (r?.error) setMsg({ ok: false, text: r.error });
      else setMsg({ ok: true, text: r?.message ?? okText ?? "Listo." });
    });

  return (
    <Card className="space-y-3 p-5">
      <div className="flex items-start gap-3">
        <KeyRound className="mt-0.5 size-5 shrink-0 text-zinc-400" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-zinc-900">Contraseña</p>
          <p className="text-xs text-zinc-500">
            {hasPassword
              ? "Tiene contraseña: puede entrar con su correo y contraseña, o con Google."
              : "Todavía no tiene contraseña: solo entra con Google. Puede crearla desde “¿Primera vez con contraseña?” al iniciar sesión, o puedes enviarle el enlace."}
          </p>
          <p className="mt-1 text-xs text-zinc-400">Nadie, ni el administrador, puede ver su contraseña.</p>
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <button
          type="button"
          disabled={pending || !isActive}
          onClick={() => run(() => adminSendPasswordLink(userId))}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium shadow-xs hover:bg-zinc-50 disabled:opacity-50"
        >
          {pending && <Loader2 className="size-4 animate-spin" />}
          {hasPassword ? "Enviar enlace para cambiarla" : "Enviar enlace para crearla"}
        </button>
        {hasPassword && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (!window.confirm(`¿Quitar la contraseña de ${name}? Se cerrarán sus sesiones abiertas y solo podrá entrar con Google hasta que cree otra.`))
                return;
              run(() => adminRemovePassword(userId), "Contraseña quitada.");
            }}
            className="rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
          >
            Quitar contraseña
          </button>
        )}
      </div>
      {msg && <p className={`text-sm ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.text}</p>}
    </Card>
  );
}
