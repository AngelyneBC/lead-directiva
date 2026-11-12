"use client";

import { useState, useTransition } from "react";
import { BarChart3, Check, Lock } from "lucide-react";
import { setPollClosed, votePoll } from "@/lib/actions/collab";
import { cn } from "@/lib/utils";

export type PollData = {
  id: string;
  question: string;
  multiple: boolean;
  anonymous: boolean;
  closed: boolean;
  voters: number;
  myVotes: string[];
  options: { id: string; label: string; count: number; names: string[] }[];
};

/**
 * Encuesta de un comunicado. Se ven los resultados después de votar, al cerrarse,
 * o siempre si eres quien la publicó.
 */
export function PollView({ poll, isAuthor }: { poll: PollData; isAuthor: boolean }) {
  const [pending, start] = useTransition();
  const [selected, setSelected] = useState<string[]>(poll.myVotes);
  const [changing, setChanging] = useState(false);
  const [openNames, setOpenNames] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const voted = poll.myVotes.length > 0;
  // Votando: si aún no vota (quien la publicó ve primero los resultados), o si eligió cambiar su voto
  const voteMode = !poll.closed && (changing || (!voted && !isAuthor));
  const total = poll.options.reduce((n, o) => n + o.count, 0);

  const send = (ids: string[]) =>
    start(async () => {
      setError(null);
      const r = await votePoll(poll.id, ids);
      if (r?.error) setError(r.error);
      else setChanging(false);
    });

  const toggle = (id: string) => {
    if (!poll.multiple) {
      setSelected([id]);
      send([id]);
      return;
    }
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };

  return (
    <div className="mt-4 rounded-xl bg-gradient-to-br from-brand-50 via-white to-white p-3 ring-1 ring-brand-100 sm:p-4">
      <div className="mb-3 flex items-start gap-2">
        <span className="lead-gradient flex size-7 shrink-0 items-center justify-center rounded-lg text-white shadow-xs">
          <BarChart3 className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-brand-900">{poll.question}</p>
          <p className="text-xs text-zinc-500">
            {poll.multiple ? "Puedes elegir varias opciones" : "Elige una opción"}
            {poll.anonymous && " · Anónima"}
            {poll.closed && " · Cerrada"}
          </p>
        </div>
        {poll.closed && <Lock className="size-4 shrink-0 text-zinc-400" />}
      </div>

      <ul className="space-y-1.5">
        {poll.options.map((o) => {
          const mine = poll.myVotes.includes(o.id);
          const pct = total ? Math.round((o.count / total) * 100) : 0;
          if (voteMode)
            return (
              <li key={o.id}>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => toggle(o.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors disabled:opacity-60",
                    selected.includes(o.id)
                      ? "border-brand-500 bg-brand-50 text-brand-900"
                      : "border-zinc-200 bg-white text-zinc-700 hover:border-brand-300 hover:bg-brand-50/40"
                  )}
                >
                  <span
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center border",
                      poll.multiple ? "rounded" : "rounded-full",
                      selected.includes(o.id) ? "border-brand-600 bg-brand-600 text-white" : "border-zinc-300"
                    )}
                  >
                    {selected.includes(o.id) && <Check className="size-3" />}
                  </span>
                  <span className="min-w-0 flex-1 break-words">{o.label}</span>
                  {(voted || isAuthor) && <span className="text-xs text-zinc-500 tabular-nums">{pct}%</span>}
                </button>
              </li>
            );
          return (
            <li key={o.id}>
              <div className={cn("relative overflow-hidden rounded-lg bg-white ring-1", mine ? "ring-accent-magenta/40" : "ring-zinc-200")}>
                <div
                  className={cn("absolute inset-y-0 left-0 transition-all duration-500", mine ? "bg-accent-magenta/15" : "bg-brand-50")}
                  style={{ width: `${pct}%` }}
                />
                <div className="relative flex items-center gap-2 px-3 py-2 text-sm">
                  {mine && <Check className="size-4 shrink-0 text-accent-magenta" />}
                  <span className={cn("min-w-0 flex-1 break-words", mine ? "font-medium text-zinc-900" : "text-zinc-700")}>
                    {o.label}
                  </span>
                  <span className="shrink-0 text-sm font-semibold text-brand-800 tabular-nums">{pct}%</span>
                </div>
              </div>
              {o.count > 0 && (
                <button
                  type="button"
                  disabled={poll.anonymous}
                  onClick={() => setOpenNames(openNames === o.id ? null : o.id)}
                  className="mt-0.5 ml-1 text-[11px] text-zinc-500 enabled:hover:text-zinc-800"
                >
                  {o.count} {o.count === 1 ? "voto" : "votos"}
                  {!poll.anonymous && (openNames === o.id ? `: ${o.names.join(", ")}` : " · ver quiénes")}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-zinc-500">
        <span>
          {poll.voters} {poll.voters === 1 ? "persona votó" : "personas votaron"}
        </span>
        {poll.multiple && voteMode && (
          <button
            type="button"
            disabled={pending || selected.length === 0}
            onClick={() => send(selected)}
            className="rounded-lg bg-brand-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-900 disabled:opacity-50"
          >
            {pending ? "Guardando…" : "Votar"}
          </button>
        )}
        {!poll.closed && !voteMode && (
          <button type="button" onClick={() => setChanging(true)} className="font-medium text-brand-700 hover:underline">
            {voted ? "Cambiar mi voto" : "Votar"}
          </button>
        )}
        {changing && (
          <>
            {voted && (
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  setSelected([]);
                  send([]);
                }}
                className="hover:text-zinc-800"
              >
                Quitar mi voto
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setChanging(false);
                setSelected(poll.myVotes);
              }}
              className="hover:text-zinc-800"
            >
              Cancelar
            </button>
          </>
        )}
        {isAuthor && (
          <button
            type="button"
            disabled={pending}
            onClick={() => start(async () => void (await setPollClosed(poll.id, !poll.closed)))}
            className="ml-auto font-medium text-zinc-600 hover:text-zinc-900"
          >
            {poll.closed ? "Reabrir encuesta" : "Cerrar encuesta"}
          </button>
        )}
      </div>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}
