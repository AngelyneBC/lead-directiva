"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { CheckCheck, Loader2 } from "lucide-react";
import { approveTasks } from "@/lib/actions/tasks";
import { ReviewBox } from "@/components/tasks/review-box";
import { DueBadge } from "@/components/tasks/task-ui";
import { toast } from "@/components/toast";
import { cn } from "@/lib/utils";
import type { TaskListItem } from "@/lib/queries/tasks";

/**
 * Tareas que esperan tu aprobación. Cada una se aprueba o devuelve por separado,
 * o se marcan varias con la casilla y se aprueban juntas.
 */
export function ReviewQueue({ tasks }: { tasks: TaskListItem[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [pending, start] = useTransition();
  // Si una tarea ya no está (aprobada / devuelta), se quita de la selección
  const sel = picked.filter((id) => tasks.some((t) => t.id === id));
  const all = tasks.length > 0 && sel.length === tasks.length;

  function approveSelected() {
    start(async () => {
      const r = await approveTasks(sel);
      if (r?.error) return toast(r.error, "error");
      toast(r?.message ?? "Tareas aprobadas ✓");
      setPicked([]);
    });
  }

  return (
    <div>
      {tasks.length > 1 && (
        <div className="flex items-center gap-3 border-b border-zinc-100 bg-zinc-50/60 px-4 py-2 sm:px-5">
          <label className="flex items-center gap-2 text-xs font-medium text-zinc-600">
            <input
              type="checkbox"
              checked={all}
              onChange={() => setPicked(all ? [] : tasks.map((t) => t.id))}
              className="size-4 rounded border-zinc-300 accent-brand-600"
            />
            {sel.length ? `${sel.length} elegida${sel.length === 1 ? "" : "s"}` : "Elegir todas"}
          </label>
          <button
            type="button"
            onClick={approveSelected}
            disabled={sel.length === 0 || pending}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-medium whitespace-nowrap text-white shadow-xs hover:bg-brand-700 disabled:opacity-40"
          >
            {pending ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCheck className="size-3.5" />}
            Aprobar seleccionadas{sel.length ? ` (${sel.length})` : ""}
          </button>
        </div>
      )}
      <ul className="divide-y divide-zinc-100">
        {tasks.map((t) => {
          const on = sel.includes(t.id);
          return (
            <li
              key={t.id}
              className={cn("flex gap-3 px-4 py-3 sm:items-center sm:px-5", on && "bg-brand-50/50")}
            >
              {tasks.length > 1 && (
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => setPicked((p) => (on ? p.filter((x) => x !== t.id) : [...p, t.id]))}
                  aria-label={`Elegir “${t.title}”`}
                  className="mt-0.5 size-4 shrink-0 rounded border-zinc-300 accent-brand-600 sm:mt-0"
                />
              )}
              <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
                <div className="min-w-0 flex-1">
                  <Link href={`/tareas/${t.id}`} className="block truncate text-sm font-medium text-zinc-900 hover:text-brand-700">
                    {t.title}
                  </Link>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-zinc-500">
                    <span>{t.assignees.length ? t.assignees.map((a) => a.fullName).join(", ") : "Sin asignar"}</span>
                    {t.areaName && <span>· {t.areaName}</span>}
                    <DueBadge due={t.dueDate} status={t.status} />
                  </p>
                </div>
                <ReviewBox taskId={t.id} compact />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
