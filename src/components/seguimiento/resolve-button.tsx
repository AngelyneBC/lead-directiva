"use client";

import { useState, useTransition } from "react";
import { resolveBitacoraEntry } from "@/lib/actions/seguimiento";

export function ResolveButton({ id }: { id: string }) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="inline-flex shrink-0 flex-col items-end">
      <button
        type="button"
        disabled={isPending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const r = await resolveBitacoraEntry(id);
            if (r.error) setError(r.error);
          });
        }}
        className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
      >
        {isPending ? "…" : "Marcar resuelto"}
      </button>
      {error && <span className="mt-1 text-xs text-red-600">{error}</span>}
    </span>
  );
}
