"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/** Cada cuánto se pregunta si hubo cambios (con la pestaña visible) */
const EVERY_MS = 15_000;

/**
 * Mantiene la pantalla al día sin recargar: pregunta al servidor si cambió algo (tareas, solicitudes,
 * comentarios, notificaciones…) y, solo si cambió, vuelve a pedir los datos de la página.
 * router.refresh() conserva lo que se está escribiendo y la posición del scroll.
 * Con la pestaña oculta no consulta; al volver a ella, revisa de inmediato.
 */
export function LiveRefresh() {
  const router = useRouter();
  const last = useRef<string | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;

    async function check() {
      if (busy.current || document.visibilityState !== "visible" || !navigator.onLine) return;
      busy.current = true;
      try {
        const res = await fetch("/api/live", { cache: "no-store" });
        if (!res.ok) return;
        const { v } = (await res.json()) as { v: string };
        if (last.current !== null && v !== last.current) router.refresh();
        last.current = v;
      } catch {
        /* sin conexión: se reintenta en el próximo ciclo */
      } finally {
        busy.current = false;
      }
    }

    const start = () => {
      clearInterval(timer);
      timer = setInterval(check, EVERY_MS);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        check();
        start();
      } else clearInterval(timer);
    };

    check();
    start();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
    };
  }, [router]);

  return null;
}
