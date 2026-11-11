"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

/** Campo de contraseña con botón para mostrarla u ocultarla */
export function PasswordField({
  id,
  name,
  autoComplete,
  placeholder,
  minLength,
  required = true,
}: {
  required?: boolean;
  id: string;
  name: string;
  autoComplete: "current-password" | "new-password";
  placeholder?: string;
  minLength?: number;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={show ? "text" : "password"}
        required={required}
        minLength={minLength}
        maxLength={72}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className="field pr-10"
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-zinc-400 hover:text-zinc-700"
        aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
        title={show ? "Ocultar" : "Mostrar"}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}
