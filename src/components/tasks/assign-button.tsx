"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Check, Loader2, Search, UserPlus, X } from "lucide-react";
import { getAssignOptions, setTaskAssignees } from "@/lib/actions/tasks";
import { Avatar, AvatarStack } from "@/components/ui";
import { toast } from "@/components/toast";
import { cn } from "@/lib/utils";

type Person = { id: string; fullName: string; avatarUrl: string | null; title: string | null };

/**
 * Avatares de la tarea. Si puede asignarla, al tocarlos se abre un panel para elegir personas de su equipo
 * (en el celular, como hoja que sube desde abajo).
 */
export function AssignButton({
  taskId,
  assignees,
  canAssign,
  max = 3,
}: {
  taskId: string;
  assignees: { id: string; fullName: string; avatarUrl: string | null }[];
  canAssign: boolean;
  max?: number;
}) {
  const [open, setOpen] = useState(false);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [selected, setSelected] = useState<string[]>(assignees.map((a) => a.id));
  const [q, setQ] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);

  // Cargar el equipo al abrir (no en cada fila de la lista)
  useEffect(() => {
    if (!open) return;
    setSelected(assignees.map((a) => a.id));
    setQ("");
    if (people) return;
    getAssignOptions(taskId).then((r) => {
      if (r.error) setLoadError(r.error);
      else setPeople(r.people ?? []);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Cerrar con Escape o tocando fuera
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  const shown = useMemo(() => {
    const list = people ?? [];
    const t = q.trim().toLowerCase();
    const filtered = t ? list.filter((p) => p.fullName.toLowerCase().includes(t)) : list;
    // Primero las personas ya elegidas
    return [...filtered.filter((p) => selected.includes(p.id)), ...filtered.filter((p) => !selected.includes(p.id))];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people, q]);

  if (!canAssign) return <AvatarStack people={assignees} max={max} />;

  const changed =
    selected.length !== assignees.length || selected.some((id) => !assignees.some((a) => a.id === id));

  function save() {
    start(async () => {
      const r = await setTaskAssignees(taskId, selected);
      if (r?.error) return toast(r.error, "error");
      toast(r?.message ?? "Asignación guardada ✓");
      setOpen(false);
    });
  }

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Asignar o reasignar"
        aria-expanded={open}
        className="flex items-center gap-1 rounded-full p-0.5 hover:bg-zinc-100"
      >
        {assignees.length ? (
          <AvatarStack people={assignees} max={max} />
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-zinc-300 px-2 py-0.5 text-xs text-zinc-500">
            <UserPlus className="size-3.5" /> Asignar
          </span>
        )}
      </button>

      {open && (
        <>
          {/* Fondo en el celular */}
          <div className="fixed inset-0 z-40 bg-zinc-900/20 sm:hidden" onClick={() => setOpen(false)} />
          <div
            className={cn(
              "z-50 flex flex-col overflow-hidden bg-white shadow-xl ring-1 ring-zinc-200",
              // Celular: hoja inferior. Pantalla grande: panel junto al botón
              "fixed inset-x-0 bottom-0 max-h-[75dvh] rounded-t-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:bottom-auto sm:top-full sm:mt-1 sm:max-h-96 sm:w-72 sm:rounded-xl"
            )}
          >
            <div className="flex items-center gap-2 border-b border-zinc-100 px-3 py-2.5">
              <Search className="size-4 shrink-0 text-zinc-400" />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar en tu equipo…"
                className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-zinc-400 sm:text-sm"
              />
              <button type="button" onClick={() => setOpen(false)} className="rounded p-1 text-zinc-400 hover:bg-zinc-100" aria-label="Cerrar">
                <X className="size-4" />
              </button>
            </div>
            <ul className="flex-1 overflow-y-auto py-1">
              {loadError ? (
                <li className="px-3 py-4 text-sm text-red-600">{loadError}</li>
              ) : !people ? (
                <li className="flex items-center justify-center py-6 text-zinc-400">
                  <Loader2 className="size-5 animate-spin" />
                </li>
              ) : shown.length === 0 ? (
                <li className="px-3 py-4 text-sm text-zinc-500">Nadie coincide.</li>
              ) : (
                shown.map((p) => {
                  const on = selected.includes(p.id);
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => setSelected((s) => (on ? s.filter((x) => x !== p.id) : [...s, p.id]))}
                        className={cn("flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-zinc-50", on && "bg-brand-50/60")}
                      >
                        <Avatar name={p.fullName} src={p.avatarUrl} size={28} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-zinc-900">{p.fullName}</span>
                          {p.title && <span className="block truncate text-xs text-zinc-500">{p.title}</span>}
                        </span>
                        <span
                          className={cn(
                            "flex size-5 shrink-0 items-center justify-center rounded border",
                            on ? "border-brand-600 bg-brand-600 text-white" : "border-zinc-300"
                          )}
                        >
                          {on && <Check className="size-3.5" />}
                        </span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
            <div className="safe-bottom flex items-center justify-between gap-2 border-t border-zinc-100 px-3 py-2.5">
              <span className="text-xs text-zinc-500">
                {selected.length ? `${selected.length} elegida${selected.length === 1 ? "" : "s"}` : "Sin asignar"}
              </span>
              <button
                type="button"
                onClick={save}
                disabled={!changed || saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
              >
                {saving && <Loader2 className="size-4 animate-spin" />} Guardar
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
