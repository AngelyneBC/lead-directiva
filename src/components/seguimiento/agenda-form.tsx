"use client";

import { useState, useTransition } from "react";
import { createDirectiveAgendaItem } from "@/lib/actions/seguimiento";
import { cn } from "@/lib/utils";

type Area = { id: string; name: string };

const TIPOS = [
  { value: "reunion", label: "Reunión" },
  { value: "decision", label: "Decisión" },
  { value: "seguimiento", label: "Seguimiento" },
  { value: "gestion", label: "Gestión" },
  { value: "otro", label: "Otro" },
] as const;

const RESPONSABLES = [
  "Presidencia",
  "VP",
  "Chief of Staff",
  "Directiva Superior",
  "Presidencia y VP",
  "VP y Chief of Staff",
];

export function AgendaForm({
  areas,
  currentWeek,
}: {
  areas: Area[];
  currentWeek: number;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    const form = e.currentTarget;
    const fd = new FormData(form);

    const activity = (fd.get("activity") as string).trim();
    if (!activity) {
      setError("La actividad es obligatoria.");
      return;
    }

    startTransition(async () => {
      const result = await createDirectiveAgendaItem({
        weekNumber: Number(fd.get("weekNumber")),
        day: (fd.get("day") as string) || undefined,
        activity,
        responsibleLabel: (fd.get("responsibleLabel") as string) || undefined,
        tipo: fd.get("tipo") as any,
        relatedAreaId: (fd.get("relatedAreaId") as string) || undefined,
      });

      if (result.error) {
        setError(result.error);
      } else {
        setSuccess(true);
        form.reset();
        (form.elements.namedItem("weekNumber") as HTMLInputElement).value =
          String(currentWeek);
        setTimeout(() => setSuccess(false), 2500);
      }
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-sm"
    >
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-900">
          Nueva actividad de directiva
        </h3>
        {success && (
          <span className="text-sm text-emerald-600 font-medium">✓ Guardado</span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Semana
          </label>
          <input
            type="number"
            name="weekNumber"
            min={1}
            max={20}
            defaultValue={currentWeek}
            required
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Día (opcional)
          </label>
          <input
            type="date"
            name="day"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Tipo
          </label>
          <select
            name="tipo"
            defaultValue="seguimiento"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {TIPOS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Responsable
          </label>
          <select
            name="responsibleLabel"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">—</option>
            {RESPONSABLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">
          Actividad <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          name="activity"
          required
          placeholder="Qué hay que hacer…"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">
          Área relacionada (opcional)
        </label>
        <select
          name="relatedAreaId"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">Todas / ninguna</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isPending}
          className={cn(
            "px-4 py-2 rounded-lg text-sm font-medium text-white transition",
            isPending
              ? "bg-blue-400 cursor-not-allowed"
              : "bg-blue-600 hover:bg-blue-700"
          )}
        >
          {isPending ? "Guardando…" : "Agregar a la agenda"}
        </button>
      </div>
    </form>
  );
}
