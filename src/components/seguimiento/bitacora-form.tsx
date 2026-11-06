"use client";

import { useState, useTransition } from "react";
import { createBitacoraEntry } from "@/lib/actions/seguimiento";
import { cn } from "@/lib/utils";

type Area = {
  id: string;
  name: string;
  color: string;
};

const TIPOS = [
  { value: "avance", label: "Avance" },
  { value: "dificultad", label: "Dificultad" },
  { value: "pedido_de_apoyo", label: "Pedido de apoyo" },
  { value: "acuerdo", label: "Acuerdo" },
  { value: "otro", label: "Otro" },
] as const;

const ESTADOS = [
  { value: "", label: "— Sin cambio —" },
  { value: "completado", label: "Completado" },
  { value: "va_bien", label: "Va bien" },
  { value: "con_dificultades", label: "Con dificultades" },
  { value: "en_riesgo", label: "En riesgo" },
] as const;

export function BitacoraForm({
  areas,
  onSuccess,
}: {
  areas: Area[];
  onSuccess?: () => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const today = new Date().toISOString().slice(0, 10);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    const form = e.currentTarget;
    const formData = new FormData(form);

    const areaId = formData.get("areaId") as string;
    const date = formData.get("date") as string;
    const tipo = formData.get("tipo") as CreateBitacoraInput["tipo"];
    const whatHappened = (formData.get("whatHappened") as string).trim();
    const nextStep = (formData.get("nextStep") as string).trim() || undefined;
    const areaStatusRaw = formData.get("areaStatus") as string;
    const areaStatus = areaStatusRaw
      ? (areaStatusRaw as CreateBitacoraInput["areaStatus"])
      : null;

    if (!areaId || !whatHappened) {
      setError("Área y descripción son obligatorios.");
      return;
    }

    startTransition(async () => {
      const result = await createBitacoraEntry({
        areaId,
        date,
        tipo,
        whatHappened,
        nextStep,
        areaStatus,
      });

      if (result.error) {
        setError(result.error);
      } else {
        setSuccess(true);
        form.reset();
        // Restaurar fecha de hoy
        (form.elements.namedItem("date") as HTMLInputElement).value = today;
        onSuccess?.();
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
        <h3 className="font-semibold text-slate-900">Nueva novedad</h3>
        {success && (
          <span className="text-sm text-emerald-600 font-medium">
            ✓ Guardado
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Fecha
          </label>
          <input
            type="date"
            name="date"
            defaultValue={today}
            required
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Área / Pilar
          </label>
          <select
            name="areaId"
            required
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Seleccionar…</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Tipo de novedad
          </label>
          <select
            name="tipo"
            required
            defaultValue="avance"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {TIPOS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-600 mb-1">
          ¿Qué pasó? <span className="text-red-500">*</span>
        </label>
        <textarea
          name="whatHappened"
          required
          rows={2}
          placeholder="Describe en una o dos líneas lo que ocurrió…"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Siguiente paso (opcional)
          </label>
          <input
            type="text"
            name="nextStep"
            placeholder="Qué sigue…"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            ¿Cómo va el área? (solo si cambió)
          </label>
          <select
            name="areaStatus"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            {ESTADOS.map((e) => (
              <option key={e.value} value={e.value}>
                {e.label}
              </option>
            ))}
          </select>
        </div>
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
          {isPending ? "Guardando…" : "Registrar novedad"}
        </button>
      </div>
    </form>
  );
}

// Tipo auxiliar para el form
type CreateBitacoraInput = {
  areaId: string;
  date: string;
  tipo: "avance" | "dificultad" | "pedido_de_apoyo" | "acuerdo" | "otro";
  whatHappened: string;
  nextStep?: string;
  areaStatus?:
    | "completado"
    | "va_bien"
    | "con_dificultades"
    | "en_riesgo"
    | "sin_novedades"
    | null;
};
