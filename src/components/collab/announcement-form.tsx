"use client";

import { useActionState, useEffect, useState } from "react";
import { Megaphone, Pencil } from "lucide-react";
import { saveAnnouncement } from "@/lib/actions/collab";
import { SubmitButton } from "@/components/forms";
import { FormError } from "@/components/ui";
import { RichTextEditor, RichTextView } from "@/components/rich-text";
import { RecipientPicker } from "./recipient-picker";

type Area = { id: string; name: string; color?: string | null };
type Initial = { id: string; title: string; body: string; areaIds: string[]; roles: string[]; pinned: boolean };

function Fields({
  areas,
  roles,
  initial,
  canChangeAudience,
  onCancel,
  submitText,
  pendingText,
  error,
}: {
  areas: Area[];
  roles: string[];
  initial?: Initial;
  canChangeAudience: boolean;
  onCancel: () => void;
  submitText: string;
  pendingText: string;
  error?: string;
}) {
  const [audience, setAudience] = useState({ areaIds: initial?.areaIds ?? [], roles: initial?.roles ?? [] });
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
      <RichTextEditor name="body" defaultValue={initial?.body} placeholder="Escribe el comunicado…" minHeight={140} />
      {canChangeAudience && (
        <div>
          <p className="label">Para</p>
          <RecipientPicker
            areas={areas}
            roles={roles}
            areaIds={audience.areaIds}
            selectedRoles={audience.roles}
            onChange={setAudience}
            orgWideLabel="Toda la organización"
          />
        </div>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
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

export function AnnouncementForm({ areas, roles }: { areas: Area[]; roles: string[] }) {
  const [state, action] = useActionState(saveAnnouncement, undefined);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (state?.ok) setOpen(false);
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
    <form action={action} className="card space-y-4 p-5">
      <Fields
        areas={areas}
        roles={roles}
        canChangeAudience
        onCancel={() => setOpen(false)}
        submitText="Publicar"
        pendingText="Publicando…"
        error={state?.error}
      />
      <p className="text-xs text-zinc-400">
        Se enviará una notificación a todas las personas destinatarias. Puedes elegir varias áreas y personas de la directiva a la vez.
      </p>
    </form>
  );
}

/**
 * Título y texto de un comunicado, con botón para editarlo en el lugar.
 * `bodyHtml`: el texto ya limpiado en el servidor para mostrarlo.
 */
export function AnnouncementContent({
  initial,
  bodyHtml,
  canEdit,
  canChangeAudience,
  areas,
  roles,
}: {
  initial: Initial;
  bodyHtml: string;
  canEdit: boolean;
  canChangeAudience: boolean;
  areas: Area[];
  roles: string[];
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
          roles={roles}
          initial={initial}
          canChangeAudience={canChangeAudience}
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
      <RichTextView html={bodyHtml} className="mt-1.5" />
    </div>
  );
}
