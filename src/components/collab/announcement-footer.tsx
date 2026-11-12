"use client";

import { useActionState, useEffect, useState } from "react";
import { CornerDownRight, MessageCircle, Pencil, Reply, Trash2 } from "lucide-react";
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
  /** Comentario principal del hilo (null = es un comentario principal) */
  parentId: string | null;
  /** Si responde a otra respuesta del hilo: a quién */
  replyToName: string | null;
};

/** Pie de un comunicado: "me gusta" y comentarios con respuestas en hilo */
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
  // Comentario al que se está respondiendo (solo un cuadro de respuesta abierto a la vez)
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const roots = comments.filter((c) => !c.parentId);
  const repliesOf = (id: string) => comments.filter((c) => c.parentId === id);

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
          {roots.length > 0 && (
            <ul className="space-y-3">
              {roots.map((c) => (
                <li key={c.id}>
                  <CommentItem c={c} onReply={() => setReplyingTo(c.id)} />
                  {(repliesOf(c.id).length > 0 || replyingTo === c.id || repliesOf(c.id).some((r) => r.id === replyingTo)) && (
                    <ul className="mt-2 space-y-2 border-l-2 border-zinc-100 pl-3 sm:ml-3">
                      {repliesOf(c.id).map((r) => (
                        <li key={r.id}>
                          <CommentItem c={r} onReply={() => setReplyingTo(r.id)} />
                          {replyingTo === r.id && (
                            <ReplyForm
                              announcementId={announcementId}
                              replyToId={r.id}
                              replyToName={r.authorName}
                              onDone={() => setReplyingTo(null)}
                            />
                          )}
                        </li>
                      ))}
                      {replyingTo === c.id && (
                        <li>
                          <ReplyForm
                            announcementId={announcementId}
                            replyToId={c.id}
                            replyToName={c.authorName}
                            onDone={() => setReplyingTo(null)}
                          />
                        </li>
                      )}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}
          <NewCommentForm announcementId={announcementId} />
        </div>
      )}
    </LikeBar>
  );
}

function NewCommentForm({ announcementId }: { announcementId: string }) {
  const [state, action] = useActionState(addAnnouncementComment, undefined);
  // Tras comentar, el editor se vuelve a crear vacío
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (state?.ok) setRound((n) => n + 1);
  }, [state]);
  return (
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
  );
}

function ReplyForm({
  announcementId,
  replyToId,
  replyToName,
  onDone,
}: {
  announcementId: string;
  replyToId: string;
  replyToName: string;
  onDone: () => void;
}) {
  const [state, action] = useActionState(addAnnouncementComment, undefined);
  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);
  return (
    <form action={action} className="mt-2 space-y-2">
      <input type="hidden" name="announcementId" value={announcementId} />
      <input type="hidden" name="replyToId" value={replyToId} />
      <p className="flex items-center gap-1 text-xs text-zinc-500">
        <CornerDownRight className="size-3.5" /> Respondiendo a <span className="font-medium text-zinc-700">{replyToName}</span>
      </p>
      <RichTextEditor name="content" placeholder="Escribe tu respuesta…" minHeight={50} autoFocus />
      <FormError message={state?.error} />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onDone} className="rounded-lg px-3 py-1.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100">
          Cancelar
        </button>
        <SubmitButton pendingText="Enviando…" className="px-3 py-1.5">
          Responder
        </SubmitButton>
      </div>
    </form>
  );
}

function CommentItem({ c, onReply }: { c: AnnouncementCommentItem; onReply: () => void }) {
  const [editing, setEditing] = useState(false);
  const [state, action] = useActionState(editAnnouncementComment, undefined);
  useEffect(() => {
    if (state?.ok) setEditing(false);
  }, [state]);

  return (
    <div className="rounded-lg bg-zinc-50 px-3 py-2">
      <div className="flex items-start gap-1">
        <p className="min-w-0 flex-1 text-xs">
          <span className="font-medium text-zinc-900">{c.authorName}</span>
          {c.replyToName && (
            <span className="text-zinc-500">
              {" "}
              <CornerDownRight className="inline size-3" /> {c.replyToName}
            </span>
          )}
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
            confirm={c.parentId ? "¿Borrar esta respuesta?" : "¿Borrar este comentario y sus respuestas?"}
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
        <>
          <RichTextView html={c.html} className="mt-1" />
          <button
            type="button"
            onClick={onReply}
            className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-brand-700"
          >
            <Reply className="size-3.5" /> Responder
          </button>
        </>
      )}
    </div>
  );
}
