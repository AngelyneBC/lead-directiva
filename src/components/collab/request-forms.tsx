"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { createRequest, editRequest, updateRequest } from "@/lib/actions/collab";
import { SubmitButton } from "@/components/forms";
import { FormError } from "@/components/ui";
import { REQUEST_STATUS, REQUEST_TYPE } from "@/lib/labels";
import { RichTextEditor } from "@/components/rich-text";
import { DIRECTIVA_ORDER, Pill, RecipientPicker } from "./recipient-picker";

type Area = { id: string; name: string };

export type RequestTargetsProps = {
  areas: Area[];
  roles: ("presidencia" | "vicepresidencia" | "chief_of_staff" | string)[];
  people: { areaId: string; areaName: string; people: { id: string; name: string; role: string }[] }[];
};

export type RequestInitial = {
  id: string;
  title: string;
  type: keyof typeof REQUEST_TYPE;
  description: string | null;
  dueDate: string | null;
  toAreaIds: string[];
  toRoles: string[];
  toUserId: string | null;
  includeSublider: boolean;
};

export function RequestForm({
  fromAreas,
  targets,
  defaultFrom,
  leaderOnlyByDefault = false,
  initial,
}: {
  fromAreas: Area[];
  targets: RequestTargetsProps;
  defaultFrom: string;
  /** Directiva Superior: a las áreas les llega solo al líder, salvo que marque "también al sublíder" */
  leaderOnlyByDefault?: boolean;
  /** Solicitud a editar (si no se pasa, es una nueva) */
  initial?: RequestInitial;
}) {
  const [state, action] = useActionState(initial ? editRequest : createRequest, undefined);
  const [type, setType] = useState<keyof typeof REQUEST_TYPE>(initial?.type ?? "apoyo");
  const [from, setFrom] = useState(defaultFrom);
  // Destinos: varias áreas y/o roles de la directiva, o una persona (personArea = área de esa persona)
  const [dest, setDest] = useState<{ areaIds: string[]; roles: string[] }>({
    areaIds: initial?.toUserId ? [] : (initial?.toAreaIds ?? []),
    roles: initial?.toUserId ? [] : (initial?.toRoles ?? []),
  });
  const [personArea, setPersonArea] = useState(
    initial?.toUserId ? (targets.people.find((g) => g.people.some((p) => p.id === initial.toUserId))?.areaId ?? "") : ""
  );
  const approval = type === "aprobacion";
  const roles = [...targets.roles].sort((a, b) => DIRECTIVA_ORDER.indexOf(a) - DIRECTIVA_ORDER.indexOf(b));
  const types = (Object.keys(REQUEST_TYPE) as (keyof typeof REQUEST_TYPE)[]).filter(
    (t) => t !== "aprobacion" || roles.length > 0
  );
  const peopleGroup = personArea ? targets.people.find((g) => g.areaId === personArea) : null;
  const nothing = targets.areas.length === 0 && targets.roles.length === 0 && targets.people.length === 0;

  if (nothing)
    return (
      <div className="card p-6 text-sm text-zinc-600">
        Todavía no tienes un área asignada, así que no hay a quién enviar solicitudes. Pide al administrador que te agregue a tu
        área.
      </div>
    );

  return (
    <form action={action} className="card space-y-5 p-4 sm:p-6">
      {initial && <input type="hidden" name="requestId" value={initial.id} />}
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
                  if (t === "aprobacion") {
                    // Las propuestas solo van a la directiva
                    setPersonArea("");
                    setDest((d) => ({ areaIds: [], roles: d.roles.length ? d.roles : roles.slice(0, 1) }));
                  }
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
            Las propuestas para aprobación van a Vicepresidencia y/o Chief of Staff. A Presidencia, solo después de haberlo
            consultado con ellas.
          </p>
        )}
      </div>

      <div>
        <label className="label" htmlFor="title">Título</label>
        <input id="title" name="title" required defaultValue={initial?.title} className="field" placeholder={approval ? "Ej. Propuesta de evento de integración" : "Ej. Apoyo con la difusión del taller"} />
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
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
          <label className="label" htmlFor="dueDate">¿Para cuándo?</label>
          <input id="dueDate" type="date" name="dueDate" defaultValue={initial?.dueDate ?? ""} className="field" />
        </div>
      </div>

      <div>
        <p className="label">Para</p>
        <p className="-mt-1 mb-2 text-xs text-zinc-500">
          {approval
            ? "Puedes elegir a varias personas de la directiva."
            : `Puedes elegir varias áreas y personas de la directiva a la vez: será una sola solicitud con un mismo seguimiento. ${
                leaderOnlyByDefault ? "A un área le llega solo a su líder." : "A un área le llega a su líder y sublíder."
              }`}
        </p>
        <RecipientPicker
          areas={approval ? [] : targets.areas}
          roles={roles}
          areaIds={dest.areaIds}
          selectedRoles={dest.roles}
          areaName="toAreaIds"
          roleName="toRoles"
          onChange={(next) => {
            setDest(next);
            setPersonArea("");
          }}
        />
        {leaderOnlyByDefault && !approval && dest.areaIds.length > 0 && (
          <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-lg border border-zinc-200 p-3 text-sm text-zinc-700">
            <input type="checkbox" name="includeSublider" defaultChecked={initial ? initial.includeSublider : false} className="mt-0.5 size-4 rounded border-zinc-300" />
            <span>
              También enviar al sublíder
              <span className="block text-xs text-zinc-500">Si no lo marcas, la solicitud le llega solo al líder de cada área.</span>
            </span>
          </label>
        )}
        {!approval && targets.people.length > 0 && (
          <div className="mt-3">
            <p className="mb-1.5 text-xs font-medium tracking-wide text-zinc-500 uppercase">O a una persona de mi área</p>
            <div className="flex flex-wrap gap-2">
              {targets.people.map((g) => (
                <Pill
                  key={g.areaId}
                  checked={personArea === g.areaId}
                  onToggle={() => {
                    setPersonArea(personArea === g.areaId ? "" : g.areaId);
                    setDest({ areaIds: [], roles: [] });
                  }}
                >
                  Alguien de {g.areaName}
                </Pill>
              ))}
            </div>
          </div>
        )}
        {peopleGroup && (
          <div className="mt-3 sm:w-1/2">
            <input type="hidden" name="personAreaId" value={peopleGroup.areaId} />
            <label className="label" htmlFor="toUserId">Persona</label>
            <select
              id="toUserId"
              name="toUserId"
              required
              defaultValue={peopleGroup.people.some((p) => p.id === initial?.toUserId) ? initial!.toUserId! : ""}
              key={peopleGroup.areaId} className="field">
              <option value="" disabled>Elige a la persona…</option>
              {peopleGroup.people.map((p) => (
                <option key={p.id} value={p.id}>{p.name} · {p.role}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div>
        <label className="label" htmlFor="description">Detalle</label>
        <RichTextEditor id="description" name="description" defaultValue={initial?.description} placeholder="Contexto, qué necesitan, fechas, enlaces…" minHeight={130} />
      </div>

      {/* Archivos: al crear (luego se agregan desde la solicitud) */}
      {!initial && (
      <div>
        <label className="label" htmlFor="files">Archivos</label>
        <div className="rounded-lg border border-zinc-200 p-3">
          <input
            id="files"
            type="file"
            name="files"
            multiple
            className="block w-full text-sm text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-zinc-700 hover:file:bg-zinc-200"
          />
          <p className="mt-1.5 text-xs text-zinc-500">
            Opcional: adjunta lo que ayude a entender la solicitud. Hasta 5 archivos y 4 MB en total. Luego puedes agregar más desde la solicitud.
          </p>
        </div>
      </div>
      )}

      <FormError message={state?.error} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Link href={initial ? `/solicitudes/${initial.id}` : "/solicitudes"} className="rounded-lg px-4 py-2 text-center text-sm font-medium text-zinc-600 hover:bg-zinc-100">Cancelar</Link>
        <SubmitButton pendingText={initial ? "Guardando…" : "Enviando…"} className="w-full sm:w-auto">
          {initial ? "Guardar cambios" : "Enviar solicitud"}
        </SubmitButton>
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
  // Al enviar, se vacía el formulario (el editor se vuelve a crear con otra key)
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      setRound((n) => n + 1);
    }
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <input type="hidden" name="requestId" value={requestId} />
      <RichTextEditor key={round} name="content" placeholder="Escribe una actualización o comentario…" minHeight={80} />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {statusOptions.length > 0 && (
          <select name="status" defaultValue="" aria-label="Estado" className="field sm:w-64">
            <option value="">Sin cambio de estado ({REQUEST_STATUS[currentStatus].label})</option>
            {statusOptions.filter((s) => s !== currentStatus).map((s) => (
              <option key={s} value={s}>Marcar como: {REQUEST_STATUS[s].label}</option>
            ))}
          </select>
        )}
        <div className="flex flex-col gap-2 sm:ml-auto sm:flex-row sm:items-center sm:gap-3">
          {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
          <SubmitButton pendingText="Guardando…" className="w-full sm:w-auto">Enviar</SubmitButton>
        </div>
      </div>
    </form>
  );
}
