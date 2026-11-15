"use client";

import { useActionState, useEffect, useRef } from "react";
import { Plus } from "lucide-react";
import { addSubtask, addTaskComment } from "@/lib/actions/tasks";
import { SubmitButton } from "@/components/forms";
import { toast } from "@/components/toast";

export function SubtaskForm({ parentId }: { parentId: string }) {
  const [state, action] = useActionState(addSubtask, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      toast("Subtarea agregada ✓");
    }
  }, [state]);
  return (
    <form ref={ref} action={action} className="flex items-center gap-2 px-4 py-3 sm:px-5">
      <input type="hidden" name="parentTaskId" value={parentId} />
      <Plus className="size-4 shrink-0 text-zinc-400" />
      <input name="title" required placeholder="Agregar subtarea y presionar Enter" className="flex-1 bg-transparent text-sm outline-none placeholder:text-zinc-400" />
      {state?.error && <span className="text-xs text-red-600">{state.error}</span>}
    </form>
  );
}

export function CommentForm({ taskId }: { taskId: string }) {
  const [state, action] = useActionState(addTaskComment, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      toast("Comentario publicado ✓");
    }
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-2">
      <input type="hidden" name="taskId" value={taskId} />
      <textarea name="content" required rows={3} placeholder="Escribe un comentario…" className="field" />
      <div className="flex items-center justify-end gap-3">
        {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
        <SubmitButton pendingText="Enviando…">Comentar</SubmitButton>
      </div>
    </form>
  );
}
