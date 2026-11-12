"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { CheckCircle2, Circle, CircleDot, Lock, MessageSquare } from "lucide-react";
import { updateTaskStatus } from "@/lib/actions/tasks";
import { BOARD_STATUSES, TASK_PRIORITY, TASK_STATUS } from "@/lib/labels";
import { dueLabel } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { AvatarStack } from "@/components/ui";
import type { TaskListItem } from "@/lib/queries/tasks";
import type { TaskStatus } from "@/types";

/**
 * `canClose`: puede completar / cancelar / reabrir. Si no (solo está asignada), al terminarla la envía a revisión.
 */
export function StatusSelect({
  id,
  value,
  disabled,
  canClose = true,
}: {
  id: string;
  value: TaskStatus;
  disabled?: boolean;
  canClose?: boolean;
}) {
  const [pending, start] = useTransition();
  const [current, setCurrent] = useOptimistic(value);
  const [error, setError] = useState<string | null>(null);
  const closed = value === "completado" || value === "cancelado";
  const options = (Object.keys(TASK_STATUS) as TaskStatus[]).filter(
    (s) => canClose || s === value || (s !== "cancelado" && s !== "completado")
  );
  return (
    <span className="inline-flex flex-col">
      <select
        value={current}
        disabled={disabled || pending || (!canClose && closed)}
        title={!canClose && !closed ? "Cuando la termines, elige En revisión: la aprueba quien la creó o tu líder." : undefined}
        onChange={(e) => {
          const v = e.target.value as TaskStatus;
          setError(null);
          start(async () => {
            setCurrent(v);
            const r = await updateTaskStatus(id, v);
            if (r?.error) setError(r.error);
          });
        }}
        className={cn(
          "rounded-md border-0 py-1 pr-7 pl-2 text-xs font-medium ring-1 ring-zinc-200 focus:ring-2 focus:ring-brand-500 disabled:opacity-100",
          TASK_STATUS[current].cls
        )}
      >
        {options.map((s) => (
          <option key={s} value={s}>
            {!canClose && s === "en_revision" && value !== "en_revision" ? "Terminada (enviar a revisión)" : TASK_STATUS[s].label}
          </option>
        ))}
      </select>
      {error && <span className="mt-1 text-xs text-red-600">{error}</span>}
    </span>
  );
}

/**
 * Casilla rápida. Quien puede cerrarla: completar / reabrir (y aprobar las que están en revisión).
 * Quien solo está asignada: la envía a revisión.
 */
export function DoneToggle({
  id,
  status,
  disabled,
  canClose = true,
}: {
  id: string;
  status: TaskStatus;
  disabled?: boolean;
  canClose?: boolean;
}) {
  const [pending, start] = useTransition();
  const [current, setCurrent] = useOptimistic(status);
  const done = current === "completado";
  const review = current === "en_revision";
  // Asignada: no puede reabrir una cerrada ni deshacer el envío a revisión desde aquí
  const locked = !canClose && (done || current === "cancelado" || review);
  const next: TaskStatus = done ? "pendiente" : canClose ? "completado" : "en_revision";
  const label = done
    ? "Marcar como pendiente"
    : review
      ? canClose
        ? "Aprobar (marcar como completada)"
        : "En revisión: la aprueba quien la creó o tu líder"
      : canClose
        ? "Marcar como completada"
        : "Marcar como terminada (se envía a revisión)";
  return (
    <button
      type="button"
      disabled={disabled || pending || locked}
      title={label}
      onClick={() =>
        start(async () => {
          setCurrent(next);
          await updateTaskStatus(id, next);
        })
      }
      className={cn(
        "shrink-0 rounded-full disabled:cursor-default",
        done ? "text-emerald-500" : review ? "text-amber-500" : "text-zinc-300 hover:text-zinc-500"
      )}
      aria-label={label}
    >
      {done ? <CheckCircle2 className="size-5" /> : review ? <CircleDot className="size-5" /> : <Circle className="size-5" />}
    </button>
  );
}

export function DueBadge({ due, status }: { due: string | null; status: TaskStatus }) {
  if (!due) return null;
  if (status === "completado" || status === "cancelado")
    return <span className="text-xs text-zinc-400 tabular-nums">{due.split("-").reverse().slice(0, 2).join("/")}</span>;
  const d = dueLabel(due);
  // Vencidas y próximas: etiqueta de color, para que se vean de un vistazo
  return (
    <span
      className={cn(
        "text-xs font-medium whitespace-nowrap",
        d.tone === "overdue"
          ? "rounded bg-red-50 px-1.5 py-0.5 text-red-700 ring-1 ring-red-200"
          : d.tone === "soon"
            ? "rounded bg-amber-50 px-1.5 py-0.5 text-amber-800 ring-1 ring-amber-200"
            : "text-zinc-500"
      )}
    >
      {d.text}
    </span>
  );
}

export function PriorityBadge({ p }: { p: keyof typeof TASK_PRIORITY }) {
  if (p === "media" || p === "baja") return null;
  return <span className={cn("rounded px-1.5 py-0.5 text-[11px] font-medium", TASK_PRIORITY[p].cls)}>{TASK_PRIORITY[p].label}</span>;
}

function Meta({ t }: { t: TaskListItem }) {
  return (
    <>
      {t.subtaskTotal > 0 && (
        <span className="text-xs text-zinc-500 tabular-nums">
          {t.subtaskDone}/{t.subtaskTotal}
        </span>
      )}
      {t.commentCount > 0 && (
        <span className="inline-flex items-center gap-0.5 text-xs text-zinc-400">
          <MessageSquare className="size-3" />
          {t.commentCount}
        </span>
      )}
    </>
  );
}

/* ───────────── Lista ───────────── */

export function TaskList({ tasks, showArea = true }: { tasks: TaskListItem[]; showArea?: boolean }) {
  return (
    <ul className="divide-y divide-zinc-100">
      {tasks.map((t) => (
        <li key={t.id} className="flex items-center gap-3 px-4 py-3 hover:bg-zinc-50/60 sm:px-5">
          <DoneToggle id={t.id} status={t.status} disabled={!t.canWork} canClose={t.canClose} />
          <div className="min-w-0 flex-1">
            <Link
              href={`/tareas/${t.id}`}
              className={cn(
                "block truncate text-sm font-medium text-zinc-900 hover:text-brand-700",
                t.status === "completado" && "text-zinc-400 line-through"
              )}
            >
              {t.isPrivate && <Lock className="mr-1 inline size-3 text-zinc-400" />}
              {t.title}
            </Link>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
              {showArea && t.areaName && (
                <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
                  <span className="size-1.5 rounded-full" style={{ backgroundColor: t.areaColor ?? "#a1a1aa" }} />
                  {t.areaName}
                </span>
              )}
              {t.subareaName && (
                <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] text-zinc-600">{t.subareaName}</span>
              )}
              <DueBadge due={t.dueDate} status={t.status} />
              <PriorityBadge p={t.priority} />
              <Meta t={t} />
            </div>
          </div>
          <div className="hidden sm:block">
            <AvatarStack people={t.assignees} />
          </div>
          <div className="hidden md:block">
            <StatusSelect id={t.id} value={t.status} disabled={!t.canWork} canClose={t.canClose} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ───────────── Tablero (Kanban) ───────────── */

export function TaskBoard({ tasks }: { tasks: TaskListItem[] }) {
  const [items, setItems] = useState(tasks);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();

  // Sincroniza cuando el servidor envía datos nuevos
  const [prevTasks, setPrevTasks] = useState(tasks);
  if (prevTasks !== tasks) {
    setPrevTasks(tasks);
    setItems(tasks);
  }

  function move(id: string, status: TaskStatus) {
    const t = items.find((x) => x.id === id);
    if (!t || t.status === status) return;
    if (!t.canWork) {
      setError("No puedes mover esta tarea.");
      return;
    }
    if (!t.canClose && (t.status === "completado" || status === "cancelado")) {
      setError("Solo quien creó la tarea o tu líder pueden cerrarla o reabrirla.");
      return;
    }
    // Asignada: Completado se convierte en En revisión
    if (!t.canClose && status === "completado") status = "en_revision";
    setError(null);
    const before = items;
    setItems((list) => list.map((x) => (x.id === id ? { ...x, status } : x)));
    start(async () => {
      const r = await updateTaskStatus(id, status);
      if (r?.error) {
        setItems(before);
        setError(r.error);
      }
    });
  }

  return (
    <div className="space-y-2">
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="scrollbar-thin -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0 lg:grid lg:grid-cols-4">
        {BOARD_STATUSES.map((s) => {
          const col = items.filter((t) => t.status === s);
          return (
            <div
              key={s}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(s);
              }}
              onDragLeave={() => setOver((o) => (o === s ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                if (dragId) move(dragId, s);
              }}
              className={cn(
                "flex w-72 shrink-0 snap-start flex-col rounded-xl bg-zinc-100/70 p-2 transition-colors lg:w-auto",
                over === s && "bg-brand-50 ring-2 ring-brand-200"
              )}
            >
              <div className="flex items-center gap-2 px-2 py-1.5">
                <span className="size-2 rounded-full" style={{ backgroundColor: TASK_STATUS[s].dot }} />
                <span className="text-sm font-semibold text-zinc-700">{TASK_STATUS[s].label}</span>
                <span className="text-xs text-zinc-400">{col.length}</span>
              </div>
              <div className="flex min-h-24 flex-col gap-2">
                {col.map((t) => (
                  <div
                    key={t.id}
                    draggable={t.canWork}
                    onDragStart={() => setDragId(t.id)}
                    onDragEnd={() => setDragId(null)}
                    className={cn(
                      "rounded-lg border border-zinc-200 bg-white p-3 shadow-xs",
                      t.canWork && "cursor-grab active:cursor-grabbing",
                      dragId === t.id && "opacity-50"
                    )}
                  >
                    {t.areaName && (
                      <span className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500">
                        <span className="size-1.5 rounded-full" style={{ backgroundColor: t.areaColor ?? "#a1a1aa" }} />
                        {t.areaName}
                      </span>
                    )}
                    <Link href={`/tareas/${t.id}`} className="block text-sm font-medium text-zinc-900 hover:text-brand-700">
                      {t.isPrivate && <Lock className="mr-1 inline size-3 text-zinc-400" />}
                      {t.title}
                    </Link>
                    <div className="mt-2.5 flex items-center gap-2">
                      <DueBadge due={t.dueDate} status={t.status} />
                      <PriorityBadge p={t.priority} />
                      <Meta t={t} />
                      <span className="ml-auto">
                        <AvatarStack people={t.assignees} max={2} />
                      </span>
                    </div>
                    {/* En táctil no hay drag & drop: selector de estado */}
                    {t.canWork && (
                      <div className="mt-2 lg:hidden">
                        <select
                          value={t.status}
                          onChange={(e) => move(t.id, e.target.value as TaskStatus)}
                          className="w-full rounded-md border-0 py-1 text-xs ring-1 ring-zinc-200"
                        >
                          {BOARD_STATUSES.map((x) => (
                            <option key={x} value={x}>
                              Mover a: {TASK_STATUS[x].label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
