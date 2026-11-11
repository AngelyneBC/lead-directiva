"use client";

import { useActionState, useEffect, useState } from "react";
import { MessageCircle, Pencil, Trash2 } from "lucide-react";
import { addAnnouncementComment, deleteAnnouncementComment, editAnnouncementComment } from "@/lib/actions/collab";
import { ActionButton, SubmitButton } from "@/components/forms";
import { FormError } from "@/components/ui";
import { RichTextEditor, RichTextView } from "@/components/rich-text";
import { cn } from "@/lib/utils";
import { LikeBar } from "./like-bar";

export type AnnouncementCommentItem = {
  id: string;
  authorName: string;
  /** Fecha ya formateada */
  date: string;
  /** HTML ya limpiado en el servidor */
  html: string;
  /** Texto guardado, para editarlo (solo si es tuyo) */
  raw: string | null;
  /** Fecha de la última edición, ya formateada (null = nunca se editó) */
  editedAt: string | null;
  canDelete: boolean;
};

/** Pie de un comunicado: "me gusta" y comentarios */
export function AnnouncementFooter({
  announcementId,
  liked,
  likers,
  myName,
  comments,
}: {
  announcementId: string;
  liked: boolean;
  likers: string[];
  myName: string;
  comments: AnnouncementCommentItem[];
}) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(addAnnouncementComment, undefined);
  // Tras comentar, el editor se vuelve a crear vacío
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (state?.ok) setRound((n) => n + 1);
  }, [state]);

  return (
    <LikeBar
      announcementId={announcementId}
      liked={liked}
      likers={likers}
      myName={myName}
      actions={
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
            open ? "border-zinc-300 bg-zinc-100 text-zinc-900" : "border-zinc-200 text-zinc-600 hover:border-zinc-300 hover:bg-zinc-50"
          )}
        >
          <MessageCircle className="size-4" />
          {comments.length ? `Comentarios (${comments.length})` : "Comentar"}
        </button>
      }
    >
      {open && (
        <div className="mt-3 space-y-3">
          {comments.length > 0 && (
            <ul className="space-y-3">
              {comments.map((c) => (
                <CommentItem key={c.id} c={c} />
              ))}
            </ul>
          )}
          <form action={action} className="space-y-2">
            <input type="hidden" name="announcementId" value={announcementId} />
            <RichTextEditor key={round} name="content" placeholder="Escribe un comentario…" minHeight={60} />
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
              <FormError message={state?.error} />
              <SubmitButton pendingText="Publicando…" className="w-full sm:w-auto">
                Comentar
              </SubmitButton>
            </div>
          </form>
        </div>
      )}
    </LikeBar>
  );
}

function CommentItem({ c }: { c: AnnouncementCommentItem }) {
  const [editing, setEditing] = useState(false);
  const [state, action] = useActionState(editAnnouncementComment, undefined);
  useEffect(() => {
    if (state?.ok) setEditing(false);
  }, [state]);

  return (
    <li className="rounded-lg bg-zinc-50 px-3 py-2">
      <div className="flex items-start gap-1">
        <p className="min-w-0 flex-1 text-xs">
          <span className="font-medium text-zinc-900">{c.authorName}</span>
          <span className="ml-2 whitespace-nowrap text-zinc-400">
            {c.date}
            {c.editedAt && (
              <span className="ml-1" title={`Editado el ${c.editedAt}`}>
                (editado)
              </span>
            )}
          </span>
        </p>
        {c.raw !== null && !editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="-my-1 rounded p-1 text-zinc-400 hover:bg-zinc-200/60 hover:text-zinc-700"
            title="Editar comentario"
            aria-label="Editar comentario"
          >
            <Pencil className="size-3.5" />
          </button>
        )}
        {c.canDelete && !editing && (
          <ActionButton
            action={() => deleteAnnouncementComment(c.id)}
            confirm="¿Borrar este comentario?"
            className="-my-1 rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600"
            title="Borrar comentario"
          >
            <Trash2 className="size-3.5" />
          </ActionButton>
        )}
      </div>
      {editing && c.raw !== null ? (
        <form action={action} className="mt-2 space-y-2">
          <input type="hidden" name="commentId" value={c.id} />
          <RichTextEditor name="content" defaultValue={c.raw} minHeight={60} autoFocus />
          <FormError message={state?.error} />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100"
            >
              Cancelar
            </button>
            <SubmitButton pendingText="Guardando…" className="px-3 py-1.5">
              Guardar
            </SubmitButton>
          </div>
        </form>
      ) : (
        <RichTextView html={c.html} className="mt-1" />
      )}
    </li>
  );
}
