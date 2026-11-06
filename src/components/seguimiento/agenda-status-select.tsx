"use client";

import { useOptimistic, useState, useTransition } from "react";
import { updateAgendaStatus } from "@/lib/actions/seguimiento";
import { AGENDA_ESTADO } from "@/lib/labels";

type Estado = keyof typeof AGENDA_ESTADO;

export function AgendaStatusSelect({ id, currentStatus }: { id: string; currentStatus: string }) {
  const [isPending, startTransition] = useTransition();
  const [current, setCurrent] = useOptimistic(currentStatus);
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="inline-flex flex-col">
      <select
        value={current}
        disabled={isPending}
        onChange={(e) => {
          const status = e.target.value as Estado;
          setError(null);
          startTransition(async () => {
            setCurrent(status);
            const r = await updateAgendaStatus(id, status);
            if (r.error) setError(r.error);
          });
        }}
        className="rounded-lg border border-zinc-300 bg-white px-2 py-1.5 text-xs focus:ring-2 focus:ring-brand-500/20 focus:outline-none disabled:opacity-50"
      >
        {(Object.keys(AGENDA_ESTADO) as Estado[]).map((k) => (
          <option key={k} value={k}>
            {AGENDA_ESTADO[k].label}
          </option>
        ))}
      </select>
      {error && <span className="mt-1 text-xs text-red-600">{error}</span>}
    </span>
  );
}
