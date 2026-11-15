"use client";

import { useActionState, useEffect, useState } from "react";
import { Check, Undo2 } from "lucide-react";
import { reviewTask } from "@/lib/actions/tasks";
import { SubmitButton } from "@/components/forms";
import { toast } from "@/components/toast";

/** Aprobar o devolver una tarea "En revisión" (con un comentario al devolverla) */
export function ReviewBox({ taskId, compact }: { taskId: string; compact?: boolean }) {
  const [state, action] = useActionState(reviewTask, undefined);
  const [returning, setReturning] = useState(false);
  useEffect(() => {
    if (state?.ok) toast(state.message === "returned" ? "Devuelta con tu comentario. Le avisamos." : "Tarea aprobada y cerrada ✓");
    else if (state?.error) toast(state.error, "error");
  }, [state]);

  if (state?.ok) return <p className="text-xs font-medium text-emerald-700">Revisión guardada.</p>;

  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="taskId" value={taskId} />
      {returning && (
        <textarea
          name="note"
          required
          rows={compact ? 2 : 3}
          autoFocus
          maxLength={2000}
          placeholder="¿Qué falta o qué hay que corregir?"
          className="field"
        />
      )}
      <div className="flex flex-wrap gap-2">
        {returning ? (
          <>
            <input type="hidden" name="decision" value="return" />
            <SubmitButton pendingText="Devolviendo…" variant="secondary" className="px-3 py-1.5">
              <Undo2 className="size-4" /> Devolver
            </SubmitButton>
            <button
              type="button"
              onClick={() => setReturning(false)}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100"
            >
              Cancelar
            </button>
          </>
        ) : (
          <>
            <input type="hidden" name="decision" value="approve" />
            <SubmitButton pendingText="Aprobando…" className="px-3 py-1.5">
              <Check className="size-4" /> Aprobar
            </SubmitButton>
            <button
              type="button"
              onClick={() => setReturning(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <Undo2 className="size-4" /> Devolver
            </button>
          </>
        )}
      </div>
      {state?.error && <p className="text-xs text-red-600">{state.error}</p>}
    </form>
  );
}
