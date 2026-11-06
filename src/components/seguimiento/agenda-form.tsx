"use client";

import { useState, useTransition } from "react";
import { createDirectiveAgendaItem, type CreateAgendaInput } from "@/lib/actions/seguimiento";
import { AGENDA_TIPO } from "@/lib/labels";
import { Button, FormError } from "@/components/ui";

type Area = { id: string; name: string };

const RESPONSABLES = [
  "Presidencia",
  "VP",
  "Chief of Staff",
  "Directiva Superior",
  "Presidencia y VP",
  "VP y Chief of Staff",
];

export function AgendaForm({ areas, currentWeek }: { areas: Area[]; currentWeek: number }) {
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

    const input: CreateAgendaInput = {
      weekNumber: Number(get("weekNumber")),
      day: get("day") || undefined,
      activity: get("activity"),
      responsibleLabel: get("responsibleLabel") || undefined,
      tipo: get("tipo") as CreateAgendaInput["tipo"],
      relatedAreaId: get("relatedAreaId") || undefined,
    };
    if (!input.activity) {
      setError("La actividad es obligatoria.");
      return;
    }

    startTransition(async () => {
      const result = await createDirectiveAgendaItem(input);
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
        <h2 className="text-sm font-semibold text-zinc-900">Nueva actividad de la directiva</h2>
        {success && <span className="text-sm font-medium text-emerald-600">✓ Guardado</span>}
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div>
          <label className="label" htmlFor="ag-week">Semana</label>
          <input id="ag-week" type="number" name="weekNumber" min={1} max={60} defaultValue={currentWeek} required className="field" />
        </div>
        <div>
          <label className="label" htmlFor="ag-day">Día (opcional)</label>
          <input id="ag-day" type="date" name="day" className="field" />
        </div>
        <div>
          <label className="label" htmlFor="ag-tipo">Tipo</label>
          <select id="ag-tipo" name="tipo" defaultValue="seguimiento" className="field">
            {(Object.keys(AGENDA_TIPO) as (keyof typeof AGENDA_TIPO)[]).map((t) => (
              <option key={t} value={t}>
                {AGENDA_TIPO[t]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="ag-resp">Responsable</label>
          <select id="ag-resp" name="responsibleLabel" defaultValue="" className="field">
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
        <label className="label" htmlFor="ag-activity">
          Actividad <span className="text-red-500">*</span>
        </label>
        <input id="ag-activity" type="text" name="activity" required maxLength={500} placeholder="Qué hay que hacer…" className="field" />
      </div>

      <div>
        <label className="label" htmlFor="ag-area">Área relacionada (opcional)</label>
        <select id="ag-area" name="relatedAreaId" defaultValue="" className="field">
          <option value="">Todas / ninguna</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>

      <FormError message={error} />
      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Guardando…" : "Agregar a la agenda"}
        </Button>
      </div>
    </form>
  );
}
