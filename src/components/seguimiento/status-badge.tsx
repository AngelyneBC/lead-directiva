import { cn } from "@/lib/utils";
import { AGENDA_ESTADO, AREA_STATUS, NOVEDAD_TIPO } from "@/lib/labels";

function pick<T extends Record<string, { label: string; cls: string }>>(map: T, key: string) {
  return (map as Record<string, { label: string; cls: string }>)[key] ?? { label: key, cls: "bg-zinc-100 text-zinc-600" };
}

export function StatusBadge({ status, className }: { status: string | null | undefined; className?: string }) {
  if (!status) return null;
  const c = pick(AREA_STATUS, status);
  return (
    <span className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium", c.cls, className)}>
      {c.label}
    </span>
  );
}

export function TipoBadge({ tipo }: { tipo: string }) {
  const c = pick(NOVEDAD_TIPO, tipo);
  return <span className={cn("inline-flex items-center rounded px-2 py-0.5 text-xs font-medium", c.cls)}>{c.label}</span>;
}

export function AgendaStatusBadge({ status }: { status: string }) {
  const c = pick(AGENDA_ESTADO, status);
  return <span className={cn("inline-flex items-center rounded px-2 py-0.5 text-xs font-medium", c.cls)}>{c.label}</span>;
}
