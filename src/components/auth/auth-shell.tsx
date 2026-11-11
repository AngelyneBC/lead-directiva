import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

/** Marco de las pantallas de acceso (crear / recuperar contraseña) */
export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-zinc-50 p-6">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-4 flex size-12 items-center justify-center rounded-xl bg-zinc-900 text-lg font-bold text-white">L</span>
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-zinc-500">LEAD at ULima</p>
        </div>
        <div className="card space-y-4 p-6">{children}</div>
        <Link href="/login" className="mt-4 flex items-center justify-center gap-1.5 text-sm text-zinc-500 hover:text-zinc-800">
          <ArrowLeft className="size-4" /> Volver a iniciar sesión
        </Link>
      </div>
    </main>
  );
}
