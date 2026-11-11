"use client";

import { useActionState } from "react";
import { changeMyPassword } from "@/lib/actions/password";
import { SubmitButton } from "@/components/forms";
import { FormError } from "@/components/ui";
import { PasswordField } from "./password-field";

/** Crear (si entró con Google) o cambiar la contraseña propia */
export function MyPasswordForm({ hasPassword, minLength }: { hasPassword: boolean; minLength: number }) {
  const [state, action] = useActionState(changeMyPassword, undefined);
  return (
    <form action={action} className="space-y-4">
      {hasPassword && (
        <div>
          <label className="label" htmlFor="current">Contraseña actual</label>
          <PasswordField id="current" name="current" autoComplete="current-password" />
        </div>
      )}
      <div>
        <label className="label" htmlFor="password">{hasPassword ? "Nueva contraseña" : "Contraseña"}</label>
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
      <div className="flex justify-end">
        <SubmitButton pendingText="Guardando…" className="w-full sm:w-auto">
          {hasPassword ? "Cambiar contraseña" : "Crear contraseña"}
        </SubmitButton>
      </div>
    </form>
  );
}
