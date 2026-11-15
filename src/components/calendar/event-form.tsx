"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { saveEvent } from "@/lib/actions/events";
import { ChipCheckboxes, SubmitButton, UserPicker, type PickerUser } from "@/components/forms";
import { FormError } from "@/components/ui";
import { REMINDER_OPTIONS, VISIBILITY } from "@/lib/labels";
import { RECURRENCE, type Recurrence } from "@/lib/recurrence";

export type EventFormValues = {
  id?: string;
  title: string;
  description: string;
  location: string;
  calendarId: string;
  allDay: boolean;
  start: string; // YYYY-MM-DDTHH:mm
  end: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  visibility: "publico" | "area" | "lideres" | "privado";
  areaIds: string[];
  responsibles: string[];
  participants: string[];
  reminders: number[];
  /** Si ya es parte de una serie repetida */
  seriesId?: string | null;
  recurrence?: string | null;
};

export function EventForm({
  values,
  calendars,
  areas,
  users,
  teams = [],
  cancelHref,
}: {
  values: EventFormValues;
  teams?: { id: string; name: string }[];
  calendars: { id: string; name: string; color: string; type: string; areaId: string | null }[];
  areas: { id: string; name: string; color: string }[];
  users: PickerUser[];
  cancelHref: string;
}) {
  const [state, action] = useActionState(saveEvent, undefined);
  const [allDay, setAllDay] = useState(values.allDay);
  const [calendarId, setCalendarId] = useState(values.calendarId);
  const cal = calendars.find((c) => c.id === calendarId);
  const [repeat, setRepeat] = useState<Recurrence>("none");
  const inSeries = !!values.seriesId;
  const firstDay = (allDay ? values.startDate : values.start.slice(0, 10)) || values.startDate;
  const defaultUntil = (() => {
    const d = new Date(`${firstDay}T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + 3);
    return d.toISOString().slice(0, 10);
  })();

  const sorted = [...calendars].sort((a, b) => a.type.localeCompare(b.type));

  return (
    <form action={action} className="space-y-6">
      {values.id && <input type="hidden" name="id" value={values.id} />}

      <div className="card space-y-5 p-5 sm:p-6">
        <div>
          <label className="label" htmlFor="title">Título</label>
          <input id="title" name="title" required defaultValue={values.title} className="field text-base" placeholder="Ej. Reunión de coordinación" />
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="calendarId">Calendario</label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 size-2.5 -translate-y-1/2 rounded-full" style={{ backgroundColor: cal?.color }} />
              <select
                id="calendarId"
                name="calendarId"
                value={calendarId}
                onChange={(e) => setCalendarId(e.target.value)}
                className="field pl-8"
              >
                {sorted.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.type === "private" ? " (privado)" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="location">Ubicación</label>
            <input id="location" name="location" defaultValue={values.location} className="field" placeholder="Aula, Zoom, dirección…" />
          </div>
        </div>

        <div className="space-y-3">
          <label className="flex items-center gap-2 text-sm text-zinc-700">
            <input type="checkbox" name="allDay" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="size-4 rounded border-zinc-300 accent-brand-600" />
            Todo el día
          </label>
          {allDay ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="startDate">Desde</label>
                <input id="startDate" type="date" name="startDate" required defaultValue={values.startDate} className="field" />
              </div>
              <div>
                <label className="label" htmlFor="endDate">Hasta</label>
                <input id="endDate" type="date" name="endDate" required defaultValue={values.endDate} className="field" />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="start">Inicio</label>
                <input id="start" type="datetime-local" name="start" required defaultValue={values.start} className="field" />
              </div>
              <div>
                <label className="label" htmlFor="end">Fin</label>
                <input id="end" type="datetime-local" name="end" required defaultValue={values.end} className="field" />
              </div>
            </div>
          )}
          <p className="text-xs text-zinc-400">Hora de Lima (GMT-5)</p>

          {inSeries ? (
            <div className="rounded-lg border border-brand-200 bg-brand-50/50 p-3">
              <p className="mb-2 text-sm font-medium text-zinc-800">
                Evento repetido
                {values.recurrence && values.recurrence in RECURRENCE
                  ? ` · ${RECURRENCE[values.recurrence as Recurrence].toLowerCase()}`
                  : ""}
              </p>
              <p className="mb-2 text-xs text-zinc-500">¿A qué fechas aplicar los cambios?</p>
              <div className="flex flex-wrap gap-4 text-sm text-zinc-700">
                <label className="flex items-center gap-2">
                  <input type="radio" name="scope" value="this" defaultChecked className="accent-brand-600" /> Solo este
                </label>
                <label className="flex items-center gap-2">
                  <input type="radio" name="scope" value="future" className="accent-brand-600" /> Este y los siguientes
                </label>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="recurrence">Repetir</label>
                <select
                  id="recurrence"
                  name="recurrence"
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value as Recurrence)}
                  className="field"
                >
                  {(Object.keys(RECURRENCE) as Recurrence[]).map((r) => (
                    <option key={r} value={r}>
                      {RECURRENCE[r]}
                    </option>
                  ))}
                </select>
              </div>
              {repeat !== "none" && (
                <div>
                  <label className="label" htmlFor="repeatUntil">Hasta</label>
                  <input id="repeatUntil" type="date" name="repeatUntil" required defaultValue={defaultUntil} min={firstDay} className="field" />
                  <p className="mt-1 text-xs text-zinc-400">Máximo 1 año (100 fechas).</p>
                </div>
              )}
            </div>
          )}
        </div>

        <div>
          <label className="label" htmlFor="description">Descripción</label>
          <textarea id="description" name="description" rows={4} defaultValue={values.description} className="field" placeholder="Agenda, objetivos, materiales…" />
        </div>
      </div>

      <div className="card space-y-5 p-5 sm:p-6">
        <div>
          <p className="label">Áreas involucradas</p>
          <p className="mb-2 text-xs text-zinc-500">Marca varias si es una actividad conjunta.</p>
          <ChipCheckboxes
            name="areaIds"
            options={areas.map((a) => ({ value: a.id, label: a.name, color: a.color }))}
            defaultValue={values.areaIds.length ? values.areaIds : cal?.areaId ? [cal.areaId] : []}
          />
        </div>
        <div>
          <p className="label">Responsables</p>
          <UserPicker users={users} name="responsibles" defaultValue={values.responsibles} placeholder="¿Quién organiza?" teams={teams} />
        </div>
        <div>
          <p className="label">Participantes</p>
          <UserPicker
            users={users}
            name="participants"
            defaultValue={values.participants}
            placeholder="¿Quiénes asisten?"
            areaFilterIds={cal?.areaId ? [cal.areaId] : undefined}
            teams={teams}
          />
        </div>
      </div>

      <div className="card grid grid-cols-1 gap-5 p-5 sm:grid-cols-2 sm:p-6">
        <div>
          <p className="label">Recordatorios</p>
          <p className="mb-2 text-xs text-zinc-500">Se notifica a responsables y participantes.</p>
          <ChipCheckboxes
            name="reminders"
            options={REMINDER_OPTIONS.map((r) => ({ value: String(r.value), label: r.label }))}
            defaultValue={values.reminders.map(String)}
          />
        </div>
        <div>
          <label htmlFor="visibility" className="label">¿Quiénes lo ven?</label>
          <select
            id="visibility"
            name="visibility"
            defaultValue={values.visibility}
            className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 shadow-xs"
          >
            {(Object.keys(VISIBILITY) as (keyof typeof VISIBILITY)[]).map((v) => (
              <option key={v} value={v}>
                {VISIBILITY[v].label} — {VISIBILITY[v].hint}
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs text-zinc-500">
            Lo mismo se refleja en el Google Calendar de cada persona. Responsables y participantes siempre lo ven.
          </p>
        </div>
      </div>

      <FormError message={state?.error} />
      <div className="flex items-center justify-end gap-2">
        <Link href={cancelHref} className="rounded-lg px-4 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100">
          Cancelar
        </Link>
        <SubmitButton pendingText="Guardando…">{values.id ? "Guardar cambios" : "Crear evento"}</SubmitButton>
      </div>
    </form>
  );
}
