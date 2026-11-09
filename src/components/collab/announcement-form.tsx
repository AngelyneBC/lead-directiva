"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Megaphone, Pencil } from "lucide-react";
import { saveAnnouncement } from "@/lib/actions/collab";
import { SubmitButton } from "@/components/forms";
import { FormError } from "@/components/ui";

type Area = { id: string; name: string };
type Initial = { id: string; title: string; body: string; areaId: string | null; pinned: boolean };

function Fields({
  areas,
  initial,
  allowOrgWide,
  onCancel,
  submitText,
  pendingText,
  error,
}: {
  areas: Area[];
  initial?: Initial;
  allowOrgWide: boolean;
  onCancel: () => void;
  submitText: string;
  pendingText: string;
  error?: string;
}) {
  return (
    <>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <input
        name="title"
        required
        defaultValue={initial?.title}
        placeholder="Título del comunicado"
        className="field text-base font-medium"
        autoFocus
      />
      <textarea name="body" required rows={5} defaultValue={initial?.body} placeholder="Escribe el comunicado…" className="field" />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <select name="areaId" className="field sm:w-64" defaultValue={initial?.areaId ?? (allowOrgWide ? "" : areas[0]?.id)}>
          {allowOrgWide && <option value="">Para toda la organización</option>}
          {areas.map((a) => (
            <option key={a.id} value={a.id}>
              Solo {a.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-zinc-700">
          <input type="checkbox" name="pinned" defaultChecked={initial?.pinned} className="size-4 accent-brand-600" /> Fijar arriba
        </label>
        <div className="flex gap-2 sm:ml-auto">
          <button type="button" onClick={onCancel} className="rounded-lg px-4 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100">
            Cancelar
          </button>
          <SubmitButton pendingText={pendingText}>{submitText}</SubmitButton>
        </div>
      </div>
      <FormError message={error} />
    </>
  );
}

export function AnnouncementForm({ areas }: { areas: Area[] }) {
  const [state, action] = useActionState(saveAnnouncement, undefined);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      setOpen(false);
    }
  }, [state]);

  if (!open)
    return (
      <button
        onClick={() => setOpen(true)}
        className="card flex w-full items-center gap-3 px-5 py-4 text-left text-sm text-zinc-500 hover:border-zinc-300"
      >
        <Megaphone className="size-5 text-zinc-400" />
        Publicar un comunicado…
      </button>
    );

  return (
    <form ref={ref} action={action} className="card space-y-4 p-5">
      <Fields
        areas={areas}
        allowOrgWide
        onCancel={() => setOpen(false)}
        submitText="Publicar"
        pendingText="Publicando…"
        error={state?.error}
      />
      <p className="text-xs text-zinc-400">Se enviará una notificación a todas las personas destinatarias.</p>
    </form>
  );
}

/**
 * Título y texto de un comunicado, con botón para editarlo en el lugar.
 * `areas`: áreas a las que puede dirigirlo; `allowOrgWide`: puede dejarlo para toda la organización.
 */
export function AnnouncementContent({
  initial,
  canEdit,
  areas,
  allowOrgWide,
}: {
  initial: Initial;
  canEdit: boolean;
  areas: Area[];
  allowOrgWide: boolean;
}) {
  const [state, action] = useActionState(saveAnnouncement, undefined);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (state?.ok) setEditing(false);
  }, [state]);

  if (editing)
    return (
      <form action={action} className="space-y-3">
        <Fields
          areas={areas}
          initial={initial}
          allowOrgWide={allowOrgWide || initial.areaId === null}
          onCancel={() => setEditing(false)}
          submitText="Guardar cambios"
          pendingText="Guardando…"
          error={state?.error}
        />
      </form>
    );

  return (
    <div>
      <div className="flex items-start gap-2">
        <h2 className="min-w-0 flex-1 text-base font-semibold text-zinc-900">{initial.title}</h2>
        {canEdit && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-1 text-xs font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800"
            title="Editar"
          >
            <Pencil className="size-3.5" /> Editar
          </button>
        )}
      </div>
      <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-wrap text-zinc-700">{initial.body}</p>
    </div>
  );
}
