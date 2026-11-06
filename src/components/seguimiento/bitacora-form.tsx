"use client";

import { useState, useTransition } from "react";
import { createBitacoraEntry, type CreateBitacoraInput } from "@/lib/actions/seguimiento";
import { AREA_STATUS, NOVEDAD_TIPO } from "@/lib/labels";
import { Button, FormError } from "@/components/ui";

type Area = { id: string; name: string };

/** `today` viene del servidor (hora de Lima) para no proponer el día equivocado de noche */
export function BitacoraForm({ areas, today }: { areas: Area[]; today: string }) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    const form = e.currentTarget;
    const fd = new FormData(form);
    const get = (k: string) => String(fd.get(k) ?? "").trim();

    const input: CreateBitacoraInput = {
      areaId: get("areaId"),
      date: get("date"),
      tipo: get("tipo") as CreateBitacoraInput["tipo"],
      whatHappened: get("whatHappened"),
      nextStep: get("nextStep") || undefined,
      areaStatus: (get("areaStatus") || null) as CreateBitacoraInput["areaStatus"],
    };
    if (!input.areaId || !input.whatHappened) {
      setError("Área y descripción son obligatorias.");
      return;
    }

    startTransition(async () => {
      const result = await createBitacoraEntry(input);
      if (result.error) {
        setError(result.error);
        return;
      }
      setSuccess(true);
      form.reset();
      setTimeout(() => setSuccess(false), 2500);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="card space-y-4 p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-zinc-900">Nueva novedad</h2>
        {success && <span className="text-sm font-medium text-emerald-600">✓ Guardado</span>}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="bit-date">Fecha</label>
          <input id="bit-date" type="date" name="date" defaultValue={today} max={today} required className="field" />
        </div>
        <div>
          <label className="label" htmlFor="bit-area">Área / Pilar</label>
          <select id="bit-area" name="areaId" required defaultValue={areas.length === 1 ? areas[0].id : ""} className="field">
            <option value="">Seleccionar…</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="bit-tipo">Tipo de novedad</label>
          <select id="bit-tipo" name="tipo" required defaultValue="avance" className="field">
            {(Object.keys(NOVEDAD_TIPO) as (keyof typeof NOVEDAD_TIPO)[]).map((t) => (
              <option key={t} value={t}>
                {NOVEDAD_TIPO[t].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="label" htmlFor="bit-what">
          ¿Qué pasó? <span className="text-red-500">*</span>
        </label>
        <textarea
          id="bit-what"
          name="whatHappened"
          required
          rows={2}
          maxLength={2000}
          placeholder="Describe en una o dos líneas lo que ocurrió…"
          className="field resize-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="bit-next">Siguiente paso (opcional)</label>
          <input id="bit-next" type="text" name="nextStep" maxLength={1000} placeholder="Qué sigue…" className="field" />
        </div>
        <div>
          <label className="label" htmlFor="bit-status">¿Cómo va el área? (solo si cambió)</label>
          <select id="bit-status" name="areaStatus" defaultValue="" className="field">
            <option value="">— Sin cambio —</option>
            {(Object.keys(AREA_STATUS) as (keyof typeof AREA_STATUS)[])
              .filter((s) => s !== "sin_novedades")
              .map((s) => (
                <option key={s} value={s}>
                  {AREA_STATUS[s].label}
                </option>
              ))}
          </select>
        </div>
      </div>

      <FormError message={error} />
      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Guardando…" : "Registrar novedad"}
        </Button>
      </div>
    </form>
  );
}
