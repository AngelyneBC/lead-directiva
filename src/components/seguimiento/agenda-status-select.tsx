"use client";

import { useTransition } from "react";
import { updateAgendaStatus } from "@/lib/actions/seguimiento";

const OPTIONS = [
  { value: "por_hacer", label: "Por hacer" },
  { value: "en_curso", label: "En curso" },
  { value: "hecho", label: "Hecho" },
  { value: "cancelado", label: "Cancelado" },
] as const;

export function AgendaStatusSelect({
  id,
  currentStatus,
}: {
  id: string;
  currentStatus: string;
}) {
  const [isPending, startTransition] = useTransition();

  return (
    <select
      value={currentStatus}
      disabled={isPending}
      onChange={(e) => {
        const status = e.target.value as any;
        startTransition(async () => {
          await updateAgendaStatus(id, status);
        });
      }}
      className="text-xs rounded-lg border border-slate-300 px-2 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
    >
      {OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
