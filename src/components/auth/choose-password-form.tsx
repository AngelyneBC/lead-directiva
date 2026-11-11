"use client";

import { useActionState } from "react";
import { choosePassword } from "@/lib/actions/password";
import { SubmitButton } from "@/components/forms";
import { FormError } from "@/components/ui";
import { PasswordField } from "./password-field";

export function ChoosePasswordForm({ token, minLength }: { token: string; minLength: number }) {
  const [state, action] = useActionState(choosePassword, undefined);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="token" value={token} />
      <div>
        <label className="label" htmlFor="password">Nueva contraseña</label>
        <PasswordField id="password" name="password" autoComplete="new-password" minLength={minLength} />
        <p className="mt-1 text-xs text-zinc-500">
          Al menos {minLength} caracteres. Una frase fácil de recordar para ti es mejor que una palabra con símbolos raros.
        </p>
      </div>
      <div>
        <label className="label" htmlFor="confirm">Repítela</label>
        <PasswordField id="confirm" name="confirm" autoComplete="new-password" minLength={minLength} />
      </div>
      <FormError message={state?.error} />
      <SubmitButton pendingText="Guardando…" className="w-full py-2.5">
        Guardar contraseña
      </SubmitButton>
    </form>
  );
}
