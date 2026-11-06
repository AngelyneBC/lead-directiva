import { cn } from "@/lib/utils";

const statusConfig: Record<
  string,
  { label: string; className: string }
> = {
  completado: {
    label: "Completado",
    className: "bg-emerald-100 text-emerald-800 border-emerald-200",
  },
  va_bien: {
    label: "Va bien",
    className: "bg-green-100 text-green-800 border-green-200",
  },
  con_dificultades: {
    label: "Con dificultades",
    className: "bg-amber-100 text-amber-800 border-amber-200",
  },
  en_riesgo: {
    label: "En riesgo",
    className: "bg-red-100 text-red-800 border-red-200",
  },
  sin_novedades: {
    label: "Sin novedades",
    className: "bg-slate-100 text-slate-600 border-slate-200",
  },
};

export function StatusBadge({
  status,
  className,
}: {
  status: string | null | undefined;
  className?: string;
}) {
  if (!status) return null;
  const config = statusConfig[status] ?? {
    label: status,
    className: "bg-slate-100 text-slate-600",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border",
        config.className,
        className
      )}
    >
      {config.label}
    </span>
  );
}

const tipoConfig: Record<string, { label: string; className: string }> = {
  avance: { label: "Avance", className: "bg-blue-50 text-blue-700" },
  dificultad: { label: "Dificultad", className: "bg-orange-50 text-orange-700" },
  pedido_de_apoyo: {
    label: "Pedido de apoyo",
    className: "bg-purple-50 text-purple-700",
  },
  acuerdo: { label: "Acuerdo", className: "bg-teal-50 text-teal-700" },
  otro: { label: "Otro", className: "bg-slate-50 text-slate-600" },
};

export function TipoBadge({ tipo }: { tipo: string }) {
  const config = tipoConfig[tipo] ?? {
    label: tipo,
    className: "bg-slate-50 text-slate-600",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded text-xs font-medium",
        config.className
      )}
    >
      {config.label}
    </span>
  );
}

const agendaStatusConfig: Record<
  string,
  { label: string; className: string }
> = {
  por_hacer: {
    label: "Por hacer",
    className: "bg-slate-100 text-slate-700",
  },
  en_curso: {
    label: "En curso",
    className: "bg-blue-100 text-blue-700",
  },
  hecho: {
    label: "Hecho",
    className: "bg-emerald-100 text-emerald-700",
  },
  cancelado: {
    label: "Cancelado",
    className: "bg-slate-100 text-slate-500 line-through",
  },
};

export function AgendaStatusBadge({ status }: { status: string }) {
  const config = agendaStatusConfig[status] ?? {
    label: status,
    className: "bg-slate-100 text-slate-600",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded text-xs font-medium",
        config.className
      )}
    >
      {config.label}
    </span>
  );
}
