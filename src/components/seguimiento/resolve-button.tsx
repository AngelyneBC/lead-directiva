"use client";

import { useTransition } from "react";
import { resolveBitacoraEntry } from "@/lib/actions/seguimiento";

export function ResolveButton({ id }: { id: string }) {
  const [isPending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => {
        startTransition(async () => {
          await resolveBitacoraEntry(id);
        });
      }}
      className="shrink-0 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg px-2.5 py-1.5 transition disabled:opacity-50"
    >
      {isPending ? "…" : "Marcar resuelto"}
    </button>
  );
}
