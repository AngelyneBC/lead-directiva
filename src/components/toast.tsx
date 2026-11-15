"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ToastTone = "ok" | "error" | "info";
type Item = { id: number; text: string; tone: ToastTone };

const EVENT = "lead-toast";
export const FLASH_COOKIE = "lead_flash";

/** Mensaje breve en pantalla tras una acción. Ej: toast("Comentario publicado ✓") */
export function toast(text: string, tone: ToastTone = "ok") {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<Omit<Item, "id">>(EVENT, { detail: { text, tone } }));
}

/** Muestra los mensajes. Va una sola vez, en el shell de la app. */
export function Toaster() {
  const [items, setItems] = useState<Item[]>([]);
  const pathname = usePathname();
  const search = useSearchParams();

  useEffect(() => {
    let n = 0;
    const onToast = (e: Event) => {
      const { text, tone } = (e as CustomEvent<Omit<Item, "id">>).detail;
      const id = Date.now() + n++;
      setItems((list) => [...list.slice(-2), { id, text, tone }]);
      setTimeout(() => setItems((list) => list.filter((x) => x.id !== id)), tone === "error" ? 6000 : 3500);
    };
    window.addEventListener(EVENT, onToast);
    return () => window.removeEventListener(EVENT, onToast);
  }, []);

  // Mensajes que deja el servidor antes de redirigir (ej. "Tarea creada ✓")
  useEffect(() => {
    const m = document.cookie.match(new RegExp(`(?:^|; )${FLASH_COOKIE}=([^;]*)`));
    if (!m) return;
    document.cookie = `${FLASH_COOKIE}=; Max-Age=0; path=/`;
    try {
      const [tone, ...rest] = decodeURIComponent(m[1]).split("|");
      toast(rest.join("|"), (tone as ToastTone) || "ok");
    } catch {
      /* cookie dañada: se ignora */
    }
  }, [pathname, search]);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:left-64"
    >
      {items.map((t) => (
        <div
          key={t.id}
          role={t.tone === "error" ? "alert" : "status"}
          className={cn(
            "pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl px-4 py-3 text-sm shadow-lg ring-1 animate-in",
            t.tone === "error" ? "bg-red-50 text-red-800 ring-red-200" : "bg-brand-900 text-white ring-brand-800"
          )}
        >
          {t.tone === "error" ? (
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-300" />
          )}
          <span className="min-w-0 flex-1">{t.text}</span>
          <button
            type="button"
            onClick={() => setItems((list) => list.filter((x) => x.id !== t.id))}
            className="-mr-1 shrink-0 rounded p-0.5 opacity-60 hover:opacity-100"
            aria-label="Cerrar"
          >
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
