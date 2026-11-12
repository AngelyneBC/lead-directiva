"use client";

import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import { Heart } from "lucide-react";
import { toggleAnnouncementLike } from "@/lib/actions/collab";
import { cn } from "@/lib/utils";

/** Corazón de "me gusta" de un comunicado, con el número y quiénes reaccionaron */
export function LikeBar({
  announcementId,
  liked,
  likers,
  myName,
  actions,
  children,
}: {
  /** Botones extra en la misma fila (ej. comentarios) */
  actions?: ReactNode;
  /** Contenido debajo de la fila (ej. la lista de comentarios) */
  children?: ReactNode;
  announcementId: string;
  liked: boolean;
  /** Nombres, en orden de llegada */
  likers: string[];
  myName: string;
}) {
  const [, startTransition] = useTransition();
  const [error, setError] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [state, setOptimistic] = useOptimistic({ liked, likers }, (s, like: boolean) => {
    if (like === s.liked) return s;
    if (like) return { liked: true, likers: [...s.likers, myName] };
    const i = s.likers.lastIndexOf(myName);
    return { liked: false, likers: i < 0 ? s.likers : [...s.likers.slice(0, i), ...s.likers.slice(i + 1)] };
  });

  const toggle = () => {
    const next = !state.liked;
    setError(false);
    startTransition(async () => {
      setOptimistic(next);
      const res = await toggleAnnouncementLike(announcementId, next);
      if (res?.error) setError(true);
    });
  };

  // "Tú" primero; luego el resto
  const names = state.liked
    ? ["Tú", ...withoutOne(state.likers, myName)]
    : state.likers;
  const count = names.length;
  const summary =
    count === 0
      ? null
      : count <= 2
        ? names.join(" y ")
        : `${names.slice(0, 2).join(", ")} y ${count - 2} más`;

  return (
    <div className="mt-4 border-t border-zinc-100 pt-3">
      <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          onClick={toggle}
          aria-pressed={state.liked}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
            state.liked
              ? "border-accent-pink/30 bg-accent-pink/10 text-accent-pink"
              : "border-zinc-200 text-zinc-600 hover:border-zinc-300 hover:bg-zinc-50"
          )}
        >
          <Heart className={cn("size-4 transition-transform", state.liked && "scale-110 fill-current")} />
          {count > 0 ? count : "Me gusta"}
        </button>
        {actions}
        {summary && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="min-w-0 text-left text-xs text-zinc-500 hover:text-zinc-800"
            title="Ver quiénes"
          >
            {summary}
          </button>
        )}
        {error && <span className="text-xs text-red-600">No se pudo guardar. Inténtalo otra vez.</span>}
      </div>
      {showAll && count > 2 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {names.map((n, i) => (
            <li key={`${n}-${i}`} className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs text-zinc-700">
              {n}
            </li>
          ))}
        </ul>
      )}
      {children}
    </div>
  );
}

function withoutOne(list: string[], name: string) {
  const i = list.indexOf(name);
  return i < 0 ? list : [...list.slice(0, i), ...list.slice(i + 1)];
}
