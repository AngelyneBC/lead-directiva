"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Megaphone } from "lucide-react";
import { saveAnnouncement } from "@/lib/actions/collab";
import { SubmitButton } from "@/components/forms";
import { FormError } from "@/components/ui";

export function AnnouncementForm({ areas }: { areas: { id: string; name: string }[] }) {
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
      <input name="title" required placeholder="Título del comunicado" className="field text-base font-medium" autoFocus />
      <textarea name="body" required rows={5} placeholder="Escribe el comunicado…" className="field" />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <select name="areaId" className="field sm:w-64" defaultValue="">
          <option value="">Para toda la organización</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>
              Solo {a.name}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-zinc-700">
          <input type="checkbox" name="pinned" className="size-4 accent-brand-600" /> Fijar arriba
        </label>
        <div className="flex gap-2 sm:ml-auto">
          <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-4 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100">
            Cancelar
          </button>
          <SubmitButton pendingText="Publicando…">Publicar</SubmitButton>
        </div>
      </div>
      <FormError message={state?.error} />
      <p className="text-xs text-zinc-400">Se enviará una notificación a todas las personas destinatarias.</p>
    </form>
  );
}
