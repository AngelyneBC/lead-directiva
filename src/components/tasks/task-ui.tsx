"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { CheckCircle2, Circle, CircleDot, Lock, MessageSquare } from "lucide-react";
import { updateTaskStatus } from "@/lib/actions/tasks";
import { BOARD_STATUSES, TASK_PRIORITY, TASK_STATUS } from "@/lib/labels";
import { dueLabel } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { AssignButton } from "@/components/tasks/assign-button";
import { toast } from "@/components/toast";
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
  openSubtasks = 0,
}: {
  id: string;
  value: TaskStatus;
  disabled?: boolean;
  canClose?: boolean;
  /** Subtareas sin terminar: al completar se pregunta si se cierran también */
  openSubtasks?: number;
}) {
  const [pending, start] = useTransition();
  const [current, setCurrent] = useOptimistic(value);
  const [error, setError] = useState<string | null>(null);
  const closed = value === "completado" || value === "cancelado";
  const options = (Object.keys(TASK_STATUS) as TaskStatus[]).filter(
    (s) => canClose || s === value || (s !== "cancelado" && s !== "completado")
  );
  // Si te la asignaron, el estado es automático: se ve, pero lo decide quien la creó
  if (!canClose) return <StatusBadge status={value} />;
  return (
    <span className="inline-flex flex-col">
      <select
        value={current}
        disabled={disabled || pending || (!canClose && closed)}
        title={!canClose && !closed ? "Cuando la termines, elige En revisión: la aprueba quien la creó o tu líder." : undefined}
        onChange={(e) => {
          const v = e.target.value as TaskStatus;
          setError(null);
          const opts = confirmSubtasks(!canClose && v === "completado" ? "en_revision" : v, openSubtasks);
          if (!opts) {
            e.target.value = current;
            return;
          }
          start(async () => {
            setCurrent(v);
            const r = await updateTaskStatus(id, v, opts);
            if (r?.error) {
              setError(r.error);
              toast(r.error, "error");
            } else toast(statusMessage(r?.message as TaskStatus, canClose));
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

/** Estado de solo lectura (para quien tiene la tarea asignada) */
export function StatusBadge({ status }: { status: TaskStatus }) {
  return (
    <span
      title="El estado lo decide quien te asignó la tarea. Tú la marcas como completada con el círculo."
      className={cn("inline-flex rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap ring-1 ring-black/5", TASK_STATUS[status].cls)}
    >
      {TASK_STATUS[status].label}
    </span>
  );
}

/**
 * Casilla rápida.
 *  - Quien puede cerrarla (la creó / lidera el área sin estar asignada): completar, reabrir y aprobar las que están en revisión.
 *  - Quien la tiene asignada: al marcarla se envía a revisión (sale con check y tachada, pero no desaparece
 *    hasta que quien se la dio la aprueba). Mientras tanto puede desmarcarla.
 */
export function DoneToggle({
  id,
  status,
  disabled,
  canClose = true,
  openSubtasks = 0,
  withLabel = false,
}: {
  id: string;
  status: TaskStatus;
  disabled?: boolean;
  canClose?: boolean;
  openSubtasks?: number;
  /** Botón con texto (detalle de la tarea, tablero) en vez de solo el círculo */
  withLabel?: boolean;
}) {
  const [pending, start] = useTransition();
  const [current, setCurrent] = useOptimistic(status);
  const [error, setError] = useState<string | null>(null);
  const done = current === "completado";
  const review = current === "en_revision";
  // Asignada: no puede reabrir una tarea cerrada
  const locked = !canClose && (done || current === "cancelado");
  const next: TaskStatus = done
    ? "pendiente"
    : review
      ? canClose
        ? "completado"
        : "en_proceso"
      : canClose
        ? "completado"
        : "en_revision";
  const label = done
    ? canClose
      ? "Reabrir (marcar como pendiente)"
      : "Completada y aprobada"
    : review
      ? canClose
        ? "Aprobar (marcar como completada)"
        : "En revisión: espera la aprobación de quien te la asignó. Toca para desmarcarla."
      : canClose
        ? "Marcar como completada"
        : "Marcar como completada (se envía a revisión)";
  return (
    <button
      type="button"
      disabled={disabled || pending || locked}
      title={error ?? label}
      onClick={() => {
        const opts = confirmSubtasks(next, openSubtasks);
        if (!opts) return;
        start(async () => {
          setError(null);
          setCurrent(next);
          const r = await updateTaskStatus(id, next, opts);
          if (r?.error) {
            setError(r.error);
            toast(r.error, "error");
          } else toast(statusMessage(r?.message as TaskStatus, canClose));
        });
      }}
      className={cn(
        withLabel
          ? "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium disabled:cursor-default"
          : "-m-1.5 flex size-8 shrink-0 items-center justify-center rounded-full disabled:cursor-default",
        withLabel &&
          (done || (review && !canClose)
            ? "border-emerald-200 bg-emerald-50"
            : review
              ? "border-amber-200 bg-amber-50"
              : "border-zinc-300 bg-white text-zinc-700 hover:border-emerald-300 hover:bg-emerald-50"),
        done
          ? "text-emerald-500"
          : review
            ? canClose
              ? "text-amber-500 hover:text-emerald-500"
              : "text-emerald-500/70"
            : "text-zinc-300 hover:text-zinc-500",
        error && "text-red-500"
      )}
      aria-label={label}
    >
      {done || (review && !canClose) ? (
        <CheckCircle2 className="size-5" />
      ) : review ? (
        <CircleDot className="size-5" />
      ) : (
        <Circle className="size-5" />
      )}
      {withLabel && (
        <span className="text-zinc-700">
          {done
            ? canClose
              ? "Completada · reabrir"
              : "Completada"
            : review
              ? canClose
                ? "Aprobar"
                : "Completada · en revisión (desmarcar)"
              : "Marcar como completada"}
        </span>
      )}
    </button>
  );
}

/**
 * Antes de dar por terminada una tarea con subtareas abiertas: confirmar que también se cierran.
 * Devuelve null si la persona cancela.
 */
function confirmSubtasks(next: TaskStatus, openSubtasks: number): { closeSubtasks?: boolean } | null {
  if (openSubtasks <= 0 || (next !== "completado" && next !== "en_revision")) return {};
  const n = openSubtasks === 1 ? "1 subtarea sin terminar" : `${openSubtasks} subtareas sin terminar`;
  return window.confirm(`Esta tarea tiene ${n}.

¿Marcarlas también como completadas?`) ? { closeSubtasks: true } : null;
}

/** Mensaje breve tras cambiar el estado */
function statusMessage(s: TaskStatus | undefined, canClose: boolean) {
  switch (s) {
    case "completado":
      return canClose ? "Tarea completada ✓" : "Completada ✓";
    case "en_revision":
      return "Enviada a revisión ✓ Le avisamos a quien te la asignó.";
    case "en_proceso":
      return "Tarea en proceso.";
    case "pendiente":
      return "Tarea reabierta.";
    case "cancelado":
      return "Tarea cancelada.";
    default:
      return "Estado actualizado ✓";
  }
}

/** Etiqueta para las tareas en revisión: la persona asignada espera; quien la asignó debe aprobar */
export function ReviewBadge({ status, canClose }: { status: TaskStatus; canClose: boolean }) {
  if (status !== "en_revision") return null;
  return (
    <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-amber-800 ring-1 ring-amber-200">
      {canClose ? "Por aprobar" : "En revisión"}
    </span>
  );
}

/** Tachada: completada, o enviada a revisión por la persona asignada */
function struck(t: { status: TaskStatus; canClose: boolean }) {
  return t.status === "completado" || (t.status === "en_revision" && !t.canClose);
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
          <DoneToggle id={t.id} status={t.status} disabled={!t.canWork} canClose={t.canClose} openSubtasks={t.subtaskTotal - t.subtaskDone} />
          <div className="min-w-0 flex-1">
            <Link
              href={`/tareas/${t.id}`}
              className={cn(
                "block truncate text-sm font-medium text-zinc-900 hover:text-brand-700",
                struck(t) && "text-zinc-400 line-through decoration-zinc-400"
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
              <ReviewBadge status={t.status} canClose={t.canClose} />
              {!struck(t) && <DueBadge due={t.dueDate} status={t.status} />}
              {!struck(t) && <PriorityBadge p={t.priority} />}
              <Meta t={t} />
            </div>
          </div>
          <div className="shrink-0">
            <AssignButton taskId={t.id} assignees={t.assignees} canAssign={t.canManage} max={2} />
          </div>
          <div className="hidden md:block">
            <StatusSelect id={t.id} value={t.status} disabled={!t.canWork} canClose={t.canClose} openSubtasks={t.subtaskTotal - t.subtaskDone} />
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
    const opts = confirmSubtasks(status, t.subtaskTotal - t.subtaskDone);
    if (!opts) return;
    setError(null);
    const before = items;
    setItems((list) => list.map((x) => (x.id === id ? { ...x, status } : x)));
    start(async () => {
      const r = await updateTaskStatus(id, status, opts);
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
                    draggable={t.canClose}
                    onDragStart={() => setDragId(t.id)}
                    onDragEnd={() => setDragId(null)}
                    className={cn(
                      "rounded-lg border border-zinc-200 bg-white p-3 shadow-xs",
                      t.canClose && "cursor-grab active:cursor-grabbing",
                      dragId === t.id && "opacity-50"
                    )}
                  >
                    {t.areaName && (
                      <span className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500">
                        <span className="size-1.5 rounded-full" style={{ backgroundColor: t.areaColor ?? "#a1a1aa" }} />
                        {t.areaName}
                      </span>
                    )}
                    <Link
                      href={`/tareas/${t.id}`}
                      className={cn(
                        "block text-sm font-medium break-words text-zinc-900 hover:text-brand-700",
                        struck(t) && "text-zinc-400 line-through decoration-zinc-400"
                      )}
                    >
                      {t.isPrivate && <Lock className="mr-1 inline size-3 text-zinc-400" />}
                      {t.title}
                    </Link>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <ReviewBadge status={t.status} canClose={t.canClose} />
                      <DueBadge due={t.dueDate} status={t.status} />
                      <PriorityBadge p={t.priority} />
                      <Meta t={t} />
                      <span className="ml-auto">
                        <AssignButton taskId={t.id} assignees={t.assignees} canAssign={t.canManage} max={2} />
                      </span>
                    </div>
                    {/* Si te la asignaron: solo marcarla como completada (pasa a revisión) */}
                    {t.canWork && !t.canClose && t.status !== "completado" && (
                      <div className="mt-2">
                        <DoneToggle id={t.id} status={t.status} canClose={false} openSubtasks={t.subtaskTotal - t.subtaskDone} withLabel />
                      </div>
                    )}
                    {/* En táctil no hay drag & drop: selector de estado (solo quien decide el estado) */}
                    {t.canClose && (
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
