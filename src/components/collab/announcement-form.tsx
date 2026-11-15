"use client";

import { useActionState, useEffect, useState } from "react";
import { BarChart3, Link2, Megaphone, Paperclip, Pencil, Plus, X } from "lucide-react";
import { saveAnnouncement } from "@/lib/actions/collab";
import { Attachments, SubmitButton, type FileItem } from "@/components/forms";
import { FormError } from "@/components/ui";
import { RichTextEditor, RichTextView } from "@/components/rich-text";
import { MAX_LINKS, type LinkItem } from "@/lib/links";
import { RecipientPicker } from "./recipient-picker";
import { LinkList } from "./link-list";
import { PollView, type PollData } from "./poll-view";

type Area = { id: string; name: string; color?: string | null };
type Initial = {
  id: string;
  title: string;
  body: string;
  areaIds: string[];
  roles: string[];
  pinned: boolean;
  links: LinkItem[];
  poll: PollData | null;
};

const MAX_OPTIONS = 10;

/** Botón pequeño para mostrar una sección opcional del formulario */
function AddToggle({ icon: Icon, label, onClick }: { icon: typeof Plus; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 px-3 py-1.5 text-sm text-zinc-600 hover:border-zinc-300 hover:bg-zinc-50"
    >
      <Icon className="size-4" /> {label}
    </button>
  );
}

function SectionHeader({ title, onRemove }: { title: string; onRemove?: () => void }) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <p className="text-sm font-medium text-zinc-700">{title}</p>
      {onRemove && (
        <button type="button" onClick={onRemove} className="text-xs text-zinc-500 hover:text-red-600">
          Quitar
        </button>
      )}
    </div>
  );
}

function Fields({
  areas,
  roles,
  initial,
  canChangeAudience,
  canPin,
  onCancel,
  submitText,
  pendingText,
  error,
}: {
  areas: Area[];
  roles: string[];
  initial?: Initial;
  canChangeAudience: boolean;
  canPin: boolean;
  onCancel: () => void;
  submitText: string;
  pendingText: string;
  error?: string;
}) {
  const [audience, setAudience] = useState({ areaIds: initial?.areaIds ?? [], roles: initial?.roles ?? [] });
  const [links, setLinks] = useState<LinkItem[]>(initial?.links ?? []);
  const [showLinks, setShowLinks] = useState((initial?.links.length ?? 0) > 0);
  const [showFiles, setShowFiles] = useState(false);
  // Encuesta: se puede cambiar mientras nadie haya votado
  const pollLocked = !!initial?.poll && initial.poll.voters > 0;
  const [showPoll, setShowPoll] = useState(!!initial?.poll);
  const [options, setOptions] = useState<string[]>(initial?.poll?.options.map((o) => o.label) ?? ["", ""]);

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

      {/* Enlaces */}
      {showLinks && (
        <div className="rounded-lg border border-zinc-200 p-3">
          <SectionHeader
            title="Enlaces (Drive, Docs, Sheets…)"
            onRemove={() => {
              setLinks([]);
              setShowLinks(false);
            }}
          />
          <div className="space-y-2">
            {links.map((l, i) => (
              <div key={i} className="flex flex-col gap-2 sm:flex-row">
                <input
                  name="linkUrl"
                  type="url"
                  inputMode="url"
                  value={l.url}
                  onChange={(e) => setLinks((ls) => ls.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))}
                  placeholder="https://docs.google.com/…"
                  className="field sm:flex-[3]"
                />
                <div className="flex gap-2 sm:flex-[2]">
                  <input
                    name="linkTitle"
                    value={l.title}
                    onChange={(e) => setLinks((ls) => ls.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
                    placeholder="Nombre (opcional)"
                    className="field"
                    maxLength={120}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setLinks((ls) => {
                        const next = ls.filter((_, j) => j !== i);
                        if (!next.length) setShowLinks(false);
                        return next;
                      })
                    }
                    className="rounded-lg px-2 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                    aria-label="Quitar enlace"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          {links.length < MAX_LINKS && (
            <button
              type="button"
              onClick={() => setLinks((ls) => [...ls, { url: "", title: "" }])}
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
            >
              <Plus className="size-3.5" /> Otro enlace
            </button>
          )}
        </div>
      )}

      {/* Archivos: al publicar (luego se agregan desde "Editar") */}
      {showFiles && !initial && (
        <div className="rounded-lg border border-zinc-200 p-3">
          <SectionHeader title="Archivos" onRemove={() => setShowFiles(false)} />
          <input
            type="file"
            name="files"
            multiple
            className="block w-full text-sm text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-zinc-700 hover:file:bg-zinc-200"
          />
          <p className="mt-1.5 text-xs text-zinc-500">Hasta 5 archivos y 4 MB en total. Para archivos grandes, mejor agrega un enlace de Drive.</p>
        </div>
      )}

      {/* Encuesta */}
      {showPoll && (
        <div className="rounded-lg border border-zinc-200 p-3">
          {pollLocked ? (
            <>
              <SectionHeader title="Encuesta" />
              <p className="text-xs text-zinc-500">
                La encuesta ya tiene votos, así que no se puede cambiar ni quitar. Puedes cerrarla desde el comunicado.
              </p>
            </>
          ) : (
            <>
              <input type="hidden" name="poll" value="on" />
              <SectionHeader title="Encuesta" onRemove={() => setShowPoll(false)} />
              <input
                name="pollQuestion"
                defaultValue={initial?.poll?.question}
                maxLength={200}
                placeholder="Pregunta, ej. ¿Qué día prefieren para la integración?"
                className="field"
              />
              <div className="mt-2 space-y-2">
                {options.map((o, i) => (
                  <div key={i} className="flex gap-2">
                    <input
                      name="pollOption"
                      value={o}
                      onChange={(e) => setOptions((os) => os.map((x, j) => (j === i ? e.target.value : x)))}
                      maxLength={100}
                      placeholder={`Opción ${i + 1}`}
                      className="field"
                    />
                    {options.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setOptions((os) => os.filter((_, j) => j !== i))}
                        className="rounded-lg px-2 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                        aria-label="Quitar opción"
                      >
                        <X className="size-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {options.length < MAX_OPTIONS && (
                <button
                  type="button"
                  onClick={() => setOptions((os) => [...os, ""])}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
                >
                  <Plus className="size-3.5" /> Otra opción
                </button>
              )}
              <div className="mt-3 flex flex-col gap-2 text-sm text-zinc-700 sm:flex-row sm:gap-5">
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="pollMultiple" defaultChecked={initial?.poll?.multiple} className="size-4 accent-brand-600" />
                  Permitir varias respuestas
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" name="pollAnonymous" defaultChecked={initial?.poll?.anonymous} className="size-4 accent-brand-600" />
                  Anónima (no se ve quién votó qué)
                </label>
              </div>
            </>
          )}
        </div>
      )}

      {(!showLinks || (!showFiles && !initial) || !showPoll) && (
        <div className="flex flex-wrap gap-2">
          {!showLinks && (
            <AddToggle
              icon={Link2}
              label="Enlace"
              onClick={() => {
                setLinks((ls) => (ls.length ? ls : [{ url: "", title: "" }]));
                setShowLinks(true);
              }}
            />
          )}
          {!showFiles && !initial && <AddToggle icon={Paperclip} label="Archivo" onClick={() => setShowFiles(true)} />}
          {!showPoll && <AddToggle icon={BarChart3} label="Encuesta" onClick={() => setShowPoll(true)} />}
        </div>
      )}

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
        {canPin && (
          <label className="flex items-center gap-2 text-sm text-zinc-700">
            <input type="checkbox" name="pinned" defaultChecked={initial?.pinned} className="size-4 accent-brand-600" /> Fijar arriba
          </label>
        )}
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

export function AnnouncementForm({ areas, roles, canPin }: { areas: Area[]; roles: string[]; canPin: boolean }) {
  const [state, action] = useActionState(saveAnnouncement, undefined);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (state?.ok) setOpen(false);
  }, [state]);

  if (!open)
    return (
      <button
        onClick={() => setOpen(true)}
        className="card flex w-full items-center gap-3 px-4 sm:px-5 py-4 text-left text-sm text-zinc-500 hover:border-zinc-300"
      >
        <Megaphone className="size-5 text-zinc-400" />
        Publicar un comunicado…
      </button>
    );

  return (
    <form action={action} className="card space-y-4 p-4 sm:p-5">
      <Fields
        areas={areas}
        roles={roles}
        canChangeAudience
        canPin={canPin}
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
 * Contenido de un comunicado (texto, enlaces, archivos y encuesta), con botón para editarlo en el lugar.
 * `bodyHtml`: el texto ya limpiado en el servidor para mostrarlo.
 */
export function AnnouncementContent({
  initial,
  bodyHtml,
  files,
  canEdit,
  canChangeAudience,
  canPin,
  areas,
  roles,
}: {
  initial: Initial;
  bodyHtml: string;
  files: FileItem[];
  canEdit: boolean;
  canChangeAudience: boolean;
  canPin: boolean;
  areas: Area[];
  roles: string[];
}) {
  const [state, action] = useActionState(saveAnnouncement, undefined);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (state?.ok) setEditing(false);
  }, [state]);
  const images = files.filter((f) => /^image\/(png|jpe?g|gif|webp)$/i.test(f.mimeType));
  const docs = files.filter((f) => !images.includes(f));

  if (editing)
    return (
      <div className="space-y-4">
        <form action={action} className="space-y-3">
          <Fields
            areas={areas}
            roles={roles}
            initial={initial}
            canChangeAudience={canChangeAudience}
            canPin={canPin}
            onCancel={() => setEditing(false)}
            submitText="Guardar cambios"
            pendingText="Guardando…"
            error={state?.error}
          />
        </form>
        {/* Los archivos se agregan o quitan al momento (fuera del formulario) */}
        <div className="rounded-lg border border-zinc-200 p-3">
          <p className="mb-2 text-sm font-medium text-zinc-700">Archivos</p>
          <Attachments entityType="announcement" entityId={initial.id} files={files} canUpload />
        </div>
      </div>
    );

  return (
    <div>
      <div className="flex items-start gap-2">
        <h2 className="min-w-0 flex-1 text-lg font-semibold tracking-tight text-brand-900">{initial.title}</h2>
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
      <LinkList links={initial.links} />
      {images.length > 0 && (
        <div className={images.length > 1 ? "mt-3 grid grid-cols-2 gap-2" : "mt-3"}>
          {images.map((f) => (
            <a
              key={f.id}
              href={`/api/files/${f.id}`}
              target="_blank"
              className={images.length > 1 ? "block overflow-hidden rounded-xl" : "inline-block max-w-full"}
              title={f.fileName}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/files/${f.id}`}
                alt={f.fileName}
                loading="lazy"
                // Una sola imagen: a su tamaño real (sin agrandarla), como máximo 288 px de alto
                className={images.length > 1 ? "aspect-square w-full object-cover" : "block h-auto max-h-72 w-auto max-w-full rounded-xl"}
              />
            </a>
          ))}
        </div>
      )}
      {docs.length > 0 && (
        <div className="mt-3">
          <Attachments entityType="announcement" entityId={initial.id} files={docs} canUpload={false} />
        </div>
      )}
      {initial.poll && <PollView poll={initial.poll} isAuthor={canEdit} />}
    </div>
  );
}
