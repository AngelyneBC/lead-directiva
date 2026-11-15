"use client";

import Link from "next/link";
import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Filter, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";

const Ctx = createContext<{ dirty: boolean; pending: boolean }>({ dirty: false, pending: false });

/**
 * Formulario de filtros (GET) que no depende de acordarse del botón:
 *  - Los selectores se aplican solos al cambiar.
 *  - Los campos de texto se aplican con Enter o con el botón, que se resalta si hay texto sin aplicar.
 * Navega sin recargar la página.
 */
export function FilterForm({ className, children }: { className?: string; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [dirty, setDirty] = useState(false);
  const [pending, start] = useTransition();

  function apply(form: HTMLFormElement) {
    const params = new URLSearchParams();
    new FormData(form).forEach((v, k) => {
      const s = String(v).trim();
      if (s) params.set(k, s);
    });
    setDirty(false);
    start(() => router.push(`${pathname}?${params}`));
  }

  return (
    <Ctx.Provider value={{ dirty, pending }}>
      <form
        className={className}
        onSubmit={(e) => {
          e.preventDefault();
          apply(e.currentTarget);
        }}
        onChange={(e) => {
          const el = e.target as HTMLElement;
          if (el.tagName === "SELECT") apply(e.currentTarget);
          else if (el.tagName === "INPUT") setDirty(true);
        }}
      >
        {children}
      </form>
    </Ctx.Provider>
  );
}

/** Botón para aplicar los filtros: llamativo, y más aún si hay cambios sin aplicar */
export function FilterButton({ className }: { className?: string }) {
  const { dirty, pending } = useContext(Ctx);
  return (
    <button
      type="submit"
      className={cn(
        "relative inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap text-white shadow-sm transition",
        dirty ? "bg-accent-magenta ring-4 ring-accent-magenta/25 hover:bg-accent-pink" : "bg-brand-600 hover:bg-brand-700",
        className
      )}
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : <Filter className="size-4" />}
      {dirty ? "Aplicar filtro" : "Filtrar"}
      {dirty && (
        <span className="absolute -top-1 -right-1 flex size-3">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent-pink opacity-60 motion-reduce:hidden" />
          <span className="relative inline-flex size-3 rounded-full bg-accent-pink ring-2 ring-white" />
        </span>
      )}
    </button>
  );
}

/** "Limpiar": vuelve a la vista sin filtros */
export function ClearFilters({ href, show }: { href: string; show: boolean }) {
  if (!show) return null;
  return (
    <Link
      href={href}
      className="inline-flex items-center justify-center gap-1 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap text-zinc-600 hover:bg-zinc-100"
    >
      <X className="size-4" /> Limpiar
    </Link>
  );
}
