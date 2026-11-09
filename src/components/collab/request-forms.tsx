"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { createRequest, updateRequest } from "@/lib/actions/collab";
import { SubmitButton } from "@/components/forms";
import { FormError } from "@/components/ui";
import { REQUEST_STATUS, REQUEST_TYPE } from "@/lib/labels";

type Area = { id: string; name: string };

export type RequestTargetsProps = {
  areas: Area[];
  roles: ("presidencia" | "vicepresidencia" | "chief_of_staff" | string)[];
  people: { areaId: string; areaName: string; people: { id: string; name: string; role: string }[] }[];
};

const ROLE_NAMES: Record<string, string> = {
  presidencia: "Presidencia",
  vicepresidencia: "Vicepresidencia",
  chief_of_staff: "Chief of Staff",
};

export function RequestForm({
  fromAreas,
  targets,
  defaultFrom,
}: {
  fromAreas: Area[];
  targets: RequestTargetsProps;
  defaultFrom: string;
}) {
  const [state, action] = useActionState(createRequest, undefined);
  const [type, setType] = useState<keyof typeof REQUEST_TYPE>("apoyo");
  const [from, setFrom] = useState(defaultFrom);
  const [target, setTarget] = useState("");
  const approval = type === "aprobacion";
  // VP y Chief of Staff tienen el mismo rango y van primero; Presidencia, después de consultarlo con ellas
  const ORDER = ["vicepresidencia", "chief_of_staff", "presidencia"];
  const orderedRoles = [...targets.roles].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  const approvalRoles = orderedRoles;
  const types = (Object.keys(REQUEST_TYPE) as (keyof typeof REQUEST_TYPE)[]).filter(
    (t) => t !== "aprobacion" || approvalRoles.length > 0
  );
  const roles = approval ? approvalRoles : orderedRoles;
  const peopleGroup = target.startsWith("people:") ? targets.people.find((g) => `people:${g.areaId}` === target) : null;
  const nothing = targets.areas.length === 0 && targets.roles.length === 0 && targets.people.length === 0;

  if (nothing)
    return (
      <div className="card p-6 text-sm text-zinc-600">
        Todavía no tienes un área asignada, así que no hay a quién enviar solicitudes. Pide al administrador que te agregue a tu
        área.
      </div>
    );

  return (
    <form action={action} className="card space-y-5 p-5 sm:p-6">
      <div>
        <p className="label">Tipo</p>
        <div className="flex flex-wrap gap-2">
          {types.map((t) => (
            <label key={t} className="cursor-pointer">
              <input
                type="radio"
                name="type"
                value={t}
                checked={type === t}
                onChange={() => {
                  setType(t);
                  if (t === "aprobacion") setTarget(`role:${approvalRoles[0]}`);
                }}
                className="peer sr-only"
              />
              <span className="inline-block rounded-full border border-zinc-200 px-3 py-1.5 text-sm text-zinc-600 peer-checked:border-zinc-900 peer-checked:bg-zinc-900 peer-checked:text-white">
                {REQUEST_TYPE[t]}
              </span>
            </label>
          ))}
        </div>
        {approval && (
          <p className="mt-2 text-xs text-zinc-500">
            Las propuestas para aprobación van a Vicepresidencia o Chief of Staff. A Presidencia, solo después de haberlo
            consultado con ellas.
          </p>
        )}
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
          <select id="target" name="target" required value={target} onChange={(e) => setTarget(e.target.value)} className="field">
            <option value="" disabled>Elige el destino…</option>
            {roles.length > 0 && (
              <optgroup label="Directiva">
                {roles.map((r) => (
                  <option key={r} value={`role:${r}`}>
                    {ROLE_NAMES[r] ?? r}
                    {approval && r === "presidencia" ? " (consultado antes con VP o Chief of Staff)" : ""}
                  </option>
                ))}
              </optgroup>
            )}
            {!approval && targets.areas.length > 0 && (
              <optgroup label="Áreas · llega a su líder y sublíder">
                {targets.areas.map((a) => (
                  <option key={a.id} value={`area:${a.id}`}>{a.name}</option>
                ))}
              </optgroup>
            )}
            {!approval && targets.people.length > 0 && (
              <optgroup label="Una persona de mi área">
                {targets.people.map((g) => (
                  <option key={g.areaId} value={`people:${g.areaId}`}>Alguien de {g.areaName}</option>
                ))}
              </optgroup>
            )}
          </select>
        </div>
        {peopleGroup && (
          <div>
            <label className="label" htmlFor="toUserId">Persona</label>
            <select id="toUserId" name="toUserId" required defaultValue="" key={peopleGroup.areaId} className="field">
              <option value="" disabled>Elige a la persona…</option>
              {peopleGroup.people.map((p) => (
                <option key={p.id} value={p.id}>{p.name} · {p.role}</option>
              ))}
            </select>
          </div>
        )}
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
