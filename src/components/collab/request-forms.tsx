"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { createRequest, updateRequest } from "@/lib/actions/collab";
import { SubmitButton } from "@/components/forms";
import { FormError } from "@/components/ui";
import { REQUEST_STATUS, REQUEST_TYPE } from "@/lib/labels";

type Area = { id: string; name: string };

export function RequestForm({ fromAreas, allAreas, defaultFrom }: { fromAreas: Area[]; allAreas: Area[]; defaultFrom: string }) {
  const [state, action] = useActionState(createRequest, undefined);
  const [type, setType] = useState<keyof typeof REQUEST_TYPE>("apoyo");
  const [from, setFrom] = useState(defaultFrom);
  const approval = type === "aprobacion";

  return (
    <form action={action} className="card space-y-5 p-5 sm:p-6">
      <div>
        <p className="label">Tipo</p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(REQUEST_TYPE) as (keyof typeof REQUEST_TYPE)[]).map((t) => (
            <label key={t} className="cursor-pointer">
              <input type="radio" name="type" value={t} checked={type === t} onChange={() => setType(t)} className="peer sr-only" />
              <span className="inline-block rounded-full border border-zinc-200 px-3 py-1.5 text-sm text-zinc-600 peer-checked:border-zinc-900 peer-checked:bg-zinc-900 peer-checked:text-white">
                {REQUEST_TYPE[t]}
              </span>
            </label>
          ))}
        </div>
        {approval && <p className="mt-2 text-xs text-zinc-500">Las propuestas para aprobación se envían a Presidencia o Vicepresidencia.</p>}
      </div>

      <div>
        <label className="label" htmlFor="title">Título</label>
        <input id="title" name="title" required className="field" placeholder={approval ? "Ej. Propuesta de evento de integración" : "Ej. Apoyo con la difusión del taller"} />
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="fromAreaId">Desde</label>
          <select id="fromAreaId" name="fromAreaId" value={from} onChange={(e) => setFrom(e.target.value)} className="field">
            <option value="">A título personal</option>
            {fromAreas.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="target">Para</label>
          <select id="target" name="target" required key={approval ? "a" : "b"} defaultValue={approval ? "role:presidencia" : ""} className="field">
            {!approval && <option value="" disabled>Elige un área…</option>}
            <optgroup label="Directiva">
              <option value="role:presidencia">Presidencia</option>
              <option value="role:vicepresidencia">Vicepresidencia</option>
            </optgroup>
            {!approval && (
              <optgroup label="Áreas">
                {allAreas.filter((a) => a.id !== from).map((a) => (
                  <option key={a.id} value={`area:${a.id}`}>{a.name}</option>
                ))}
              </optgroup>
            )}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="dueDate">¿Para cuándo?</label>
          <input id="dueDate" type="date" name="dueDate" className="field" />
        </div>
      </div>

      <div>
        <label className="label" htmlFor="description">Detalle</label>
        <textarea id="description" name="description" rows={5} className="field" placeholder="Contexto, qué necesitan, fechas, enlaces…" />
      </div>

      <FormError message={state?.error} />
      <div className="flex justify-end gap-2">
        <Link href="/solicitudes" className="rounded-lg px-4 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100">Cancelar</Link>
        <SubmitButton pendingText="Enviando…">Enviar solicitud</SubmitButton>
      </div>
    </form>
  );
}

export function RequestUpdateForm({
  requestId,
  currentStatus,
  statusOptions,
}: {
  requestId: string;
  currentStatus: keyof typeof REQUEST_STATUS;
  statusOptions: (keyof typeof REQUEST_STATUS)[];
}) {
  const [state, action] = useActionState(updateRequest, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <input type="hidden" name="requestId" value={requestId} />
      <textarea name="content" rows={3} className="field" placeholder="Escribe una actualización o comentario…" />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {statusOptions.length > 0 && (
          <select name="status" defaultValue="" className="field sm:w-60">
            <option value="">Sin cambio de estado ({REQUEST_STATUS[currentStatus].label})</option>
            {statusOptions.filter((s) => s !== currentStatus).map((s) => (
              <option key={s} value={s}>Marcar como: {REQUEST_STATUS[s].label}</option>
            ))}
          </select>
        )}
        <div className="flex items-center gap-3 sm:ml-auto">
          {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
          <SubmitButton pendingText="Guardando…">Enviar</SubmitButton>
        </div>
      </div>
    </form>
  );
}
