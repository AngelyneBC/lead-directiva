"use client";

import { useActionState, useEffect, useMemo, useRef, useState, useTransition, type ReactNode, Fragment } from "react";
import { useFormStatus } from "react-dom";
import { Check, ChevronDown, Download, FileText, Loader2, Paperclip, Trash2, X } from "lucide-react";
import { cn, formatBytes, initials } from "@/lib/utils";
import type { ActionState } from "@/lib/actions/_shared";
import { deleteAttachment, uploadAttachment } from "@/lib/actions/files";
import { toast } from "@/components/toast";

/* ───────── Botón de envío con estado ───────── */

export function SubmitButton({
  children,
  variant = "primary",
  className,
  pendingText,
}: {
  children: ReactNode;
  variant?: "primary" | "secondary";
  className?: string;
  pendingText?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium shadow-xs transition-colors disabled:opacity-60",
        variant === "primary"
          ? "bg-brand-600 text-white hover:bg-brand-700"
          : "border border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50",
        className
      )}
    >
      {pending && <Loader2 className="size-4 animate-spin" />}
      {pending && pendingText ? pendingText : children}
    </button>
  );
}

/* ───────── Botón que ejecuta una acción con confirmación ───────── */

export function ActionButton({
  action,
  confirm: confirmText,
  children,
  className,
  title,
  success,
}: {
  action: () => Promise<ActionState>;
  confirm?: string;
  children: ReactNode;
  className?: string;
  title?: string;
  /** Mensaje breve al terminar bien (si la acción devuelve `message`, se usa ese) */
  success?: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        title={title}
        disabled={pending}
        onClick={() => {
          if (confirmText && !window.confirm(confirmText)) return;
          setError(null);
          start(async () => {
            const r = await action();
            if (r?.error) {
              setError(r.error);
              toast(r.error, "error");
            } else if (success || r?.message) toast(r?.message ?? success!);
          });
        }}
        className={cn("inline-flex items-center gap-1.5 disabled:opacity-50", className)}
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : null}
        {children}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </>
  );
}

/* ───────── Selector de personas (multi) ───────── */

export type PickerUser = {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  areaIds?: string[];
  leads?: boolean;
  leadAreaIds?: string[];
  dsRole?: "presidencia" | "vicepresidencia" | "chief_of_staff";
  /** Etiqueta corta junto al nombre (ej. su equipo) */
  tag?: string;
  /** Grupo en la lista (se muestra un título al cambiar de grupo) */
  group?: string;
};

export function UserPicker({
  users,
  name,
  defaultValue = [],
  placeholder = "Agregar personas…",
  areaFilterIds,
  teams = [],
  onChange,
}: {
  users: PickerUser[];
  name: string;
  defaultValue?: string[];
  placeholder?: string;
  /** Si se indica, ofrece un atajo para agregar a todos los de esas áreas */
  areaFilterIds?: string[];
  /** Atajos "Todo el equipo de X", uno por área */
  teams?: { id: string; name: string }[];
  /** Avisa cuando cambia la selección */
  onChange?: (ids: string[]) => void;
}) {
  const [selected, setSelected] = useState<string[]>(defaultValue);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  useEffect(() => {
    onChangeRef.current?.(selected);
  }, [selected]);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const byId = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const options = users.filter(
    (u) => !selected.includes(u.id) && (!q || norm(u.fullName + " " + u.email).includes(norm(q)))
  );
  const teamButtons = teams
    .map((t) => ({ ...t, ids: users.filter((u) => u.areaIds?.includes(t.id) && !selected.includes(u.id)).map((u) => u.id) }))
    .filter((t) => t.ids.length > 0);
  const areaMembers = areaFilterIds?.length
    ? users.filter((u) => u.areaIds?.some((a) => areaFilterIds.includes(a)) && !selected.includes(u.id))
    : [];

  return (
    <div ref={box} className="relative">
      {selected.map((id) => (
        <input key={id} type="hidden" name={name} value={id} />
      ))}
      <div
        className="field flex min-h-10 cursor-text flex-wrap items-center gap-1.5 !py-1.5"
        onClick={() => setOpen(true)}
      >
        {selected.map((id) => {
          const u = byId.get(id);
          if (!u) return null;
          return (
            <span key={id} className="inline-flex items-center gap-1 rounded-md bg-zinc-100 py-0.5 pr-1 pl-1.5 text-xs font-medium text-zinc-700">
              {u.fullName}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelected((s) => s.filter((x) => x !== id));
                }}
                className="rounded p-0.5 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700"
                aria-label={`Quitar a ${u.fullName}`}
              >
                <X className="size-3" />
              </button>
            </span>
          );
        })}
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (options[0]) {
                setSelected((s) => [...s, options[0].id]);
                setQ("");
              }
            }
            if (e.key === "Backspace" && !q && selected.length) setSelected((s) => s.slice(0, -1));
          }}
          placeholder={selected.length ? "" : placeholder}
          className="min-w-24 flex-1 bg-transparent py-0.5 text-sm outline-none placeholder:text-zinc-400"
        />
        <ChevronDown className="size-4 text-zinc-400" />
      </div>
      {open && (
        <div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-zinc-200 bg-white p-1 shadow-lg">
          {!q &&
            teamButtons.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelected((s) => [...s, ...t.ids])}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm font-medium text-brand-700 hover:bg-brand-50"
              >
                + Todo el equipo de {t.name} ({t.ids.length})
              </button>
            ))}
          {!q && teamButtons.length > 0 && <div className="my-1 border-t border-zinc-100" />}
          {areaMembers.length > 0 && !q && teamButtons.length === 0 && (
            <button
              type="button"
              onClick={() => setSelected((s) => [...s, ...areaMembers.map((u) => u.id)])}
              className="mb-1 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm font-medium text-brand-700 hover:bg-brand-50"
            >
              + Agregar a todo el equipo de las áreas seleccionadas ({areaMembers.length})
            </button>
          )}
          {options.length === 0 ? (
            <p className="px-2 py-2 text-sm text-zinc-500">Sin resultados</p>
          ) : (
            options.slice(0, 50).map((u, i, arr) => (
              <Fragment key={u.id}>
              {u.group && u.group !== arr[i - 1]?.group && (
                <p className="px-2 pt-2 pb-1 text-[11px] font-semibold tracking-wider text-brand-800 uppercase">{u.group}</p>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelected((s) => [...s, u.id]);
                  setQ("");
                }}
                className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-zinc-50"
              >
                <span className="flex size-6 items-center justify-center rounded-full bg-brand-100 text-[10px] font-semibold text-brand-700">
                  {initials(u.fullName)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-sm text-zinc-800">{u.fullName}</span>
                    {u.tag && (
                      <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-medium text-brand-800 ring-1 ring-brand-100">
                        {u.tag}
                      </span>
                    )}
                  </span>
                  <span className="block truncate text-xs text-zinc-500">{u.email}</span>
                </span>
              </button>
              </Fragment>
            ))
          )}
        </div>
      )}
    </div>
  );
}

/* ───────── Casillas tipo "chip" (áreas, recordatorios…) ───────── */

export function ChipCheckboxes({
  name,
  options,
  defaultValue = [],
}: {
  name: string;
  options: { value: string; label: string; color?: string }[];
  defaultValue?: string[];
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <label key={o.value} className="group relative cursor-pointer">
          <input type="checkbox" name={name} value={o.value} defaultChecked={defaultValue.includes(o.value)} className="peer sr-only" />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors peer-checked:border-zinc-900 peer-checked:bg-zinc-900 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500/40">
            {o.color && <span className="size-2 rounded-full" style={{ backgroundColor: o.color }} />}
            {o.label}
            <Check className="hidden size-3 group-has-[:checked]:inline" />
          </span>
        </label>
      ))}
    </div>
  );
}

/* ───────── Adjuntos ───────── */

export type FileItem = {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  uploaderName: string | null;
  /** Solo quien lo subió, o el admin */
  canDelete?: boolean;
};

export function Attachments({
  entityType,
  entityId,
  files,
  canUpload,
}: {
  entityType: "task" | "event" | "request" | "announcement";
  entityId: string;
  files: FileItem[];
  canUpload: boolean;
}) {
  const [state, action] = useActionState(uploadAttachment, undefined);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <div className="space-y-3">
      {files.length === 0 ? (
        <p className="text-sm text-zinc-500">Sin archivos adjuntos.</p>
      ) : (
        <ul className="divide-y divide-zinc-100 rounded-lg border border-zinc-200">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-3 py-2">
              <FileText className="size-4 shrink-0 text-zinc-400" />
              <a href={`/api/files/${f.id}`} target="_blank" className="min-w-0 flex-1 truncate text-sm text-zinc-800 hover:text-brand-700 hover:underline">
                {f.fileName}
              </a>
              <span className="hidden text-xs text-zinc-400 sm:inline">
                {formatBytes(f.size)}
                {f.uploaderName ? ` · ${f.uploaderName}` : ""}
              </span>
              <a href={`/api/files/${f.id}`} download className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700" title="Descargar">
                <Download className="size-4" />
              </a>
              {f.canDelete && (
                <ActionButton
                  action={() => deleteAttachment(f.id)}
                  confirm={`¿Eliminar “${f.fileName}”?`}
                  className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                  title="Eliminar"
                >
                  <Trash2 className="size-4" />
                </ActionButton>
              )}
            </li>
          ))}
        </ul>
      )}
      {canUpload && (
        <form ref={formRef} action={action} className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input type="hidden" name="entityType" value={entityType} />
          <input type="hidden" name="entityId" value={entityId} />
          <label className="flex flex-1 cursor-pointer items-center gap-2 rounded-lg border border-dashed border-zinc-300 px-3 py-2 text-sm text-zinc-500 hover:border-zinc-400">
            <Paperclip className="size-4" />
            <input name="file" type="file" required className="w-full text-sm file:hidden" />
          </label>
          <SubmitButton variant="secondary" pendingText="Subiendo…">
            Adjuntar
          </SubmitButton>
          {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
        </form>
      )}
      {canUpload && <p className="text-xs text-zinc-400">Máximo 4 MB por archivo.</p>}
    </div>
  );
}
