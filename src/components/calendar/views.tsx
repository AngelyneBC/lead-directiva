import Link from "next/link";
import { Lock, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { addDays, dayKey, formatKey, formatTime, minutesOfDay, startOfDay } from "@/lib/dates";
import type { EventItem } from "@/lib/queries/events";

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function eventDays(e: EventItem) {
  // Días (clave) que toca el evento; el fin es exclusivo
  const first = dayKey(e.startAt);
  const lastInstant = new Date(e.endAt.getTime() - 1);
  const last = dayKey(lastInstant < e.startAt ? e.startAt : lastInstant);
  return { first, last };
}

function onDay(e: EventItem, key: string) {
  const { first, last } = eventDays(e);
  return first <= key && key <= last;
}

function isMultiDay(e: EventItem) {
  const { first, last } = eventDays(e);
  return e.allDay || first !== last;
}

function Chip({ e, compact }: { e: EventItem; compact?: boolean }) {
  return (
    <Link
      href={`/calendario/eventos/${e.id}`}
      className="group flex items-center gap-1.5 truncate rounded-md px-1.5 py-0.5 text-xs leading-5 transition-colors hover:brightness-95"
      style={{ backgroundColor: `${e.color}1F`, color: "#18181b" }}
      title={e.title}
    >
      <span className="h-3 w-0.5 shrink-0 rounded-full" style={{ backgroundColor: e.color }} />
      {!e.allDay && !compact && <span className="shrink-0 text-zinc-500 tabular-nums">{formatTime(e.startAt)}</span>}
      <span className="truncate font-medium">{e.title}</span>
      {e.visibility === "privado" && <Lock className="size-3 shrink-0 text-zinc-400" />}
    </Link>
  );
}

/* ───────────── Mes ───────────── */

export function MonthView({
  days,
  monthKey,
  today,
  events,
  dayHref,
}: {
  days: string[];
  monthKey: string;
  today: string;
  events: EventItem[];
  dayHref: (key: string) => string;
}) {
  const month = monthKey.slice(0, 7);
  return (
    <div className="card overflow-hidden">
      <div className="grid grid-cols-7 border-b border-zinc-200 bg-zinc-50/60">
        {WEEKDAYS.map((d) => (
          <div key={d} className="px-2 py-2 text-center text-xs font-medium text-zinc-500">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((key, i) => {
          const dayEvents = events.filter((e) => onDay(e, key));
          const inMonth = key.slice(0, 7) === month;
          return (
            <div
              key={key}
              className={cn(
                "min-h-16 border-zinc-100 p-1 sm:min-h-28 sm:p-1.5",
                i % 7 !== 6 && "border-r",
                i < days.length - 7 && "border-b",
                !inMonth && "bg-zinc-50/70"
              )}
            >
              <Link
                href={dayHref(key)}
                className={cn(
                  "mb-1 flex size-6 items-center justify-center rounded-full text-xs font-medium hover:bg-zinc-100",
                  key === today ? "bg-brand-600 text-white hover:bg-brand-700" : inMonth ? "text-zinc-800" : "text-zinc-400"
                )}
              >
                {Number(key.slice(8))}
              </Link>
              {/* Escritorio: chips */}
              <div className="hidden space-y-0.5 sm:block">
                {dayEvents.slice(0, 3).map((e) => (
                  <Chip key={e.id} e={e} />
                ))}
                {dayEvents.length > 3 && (
                  <Link href={dayHref(key)} className="block px-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-800">
                    +{dayEvents.length - 3} más
                  </Link>
                )}
              </div>
              {/* Móvil: puntos */}
              {dayEvents.length > 0 && (
                <Link href={dayHref(key)} className="flex flex-wrap gap-0.5 px-1 sm:hidden">
                  {dayEvents.slice(0, 4).map((e) => (
                    <span key={e.id} className="size-1.5 rounded-full" style={{ backgroundColor: e.color }} />
                  ))}
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ───────────── Semana / Día ───────────── */

const START_HOUR = 7;
const END_HOUR = 23;
const HOUR_PX = 52;

type Placed = { e: EventItem; top: number; height: number; lane: number; lanes: number };

function layoutDay(events: EventItem[], key: string): Placed[] {
  const dayStart = startOfDay(key).getTime();
  const dayEnd = startOfDay(addDays(key, 1)).getTime();
  const items = events
    .filter((e) => !isMultiDay(e) && onDay(e, key))
    .map((e) => {
      const s = Math.max(e.startAt.getTime(), dayStart);
      const en = Math.min(e.endAt.getTime(), dayEnd);
      const sMin = s === dayStart ? 0 : minutesOfDay(new Date(s));
      const eMin = en === dayEnd ? 24 * 60 : minutesOfDay(new Date(en));
      return { e, sMin, eMin: Math.max(eMin, sMin + 20) };
    })
    .sort((a, b) => a.sMin - b.sMin || b.eMin - a.eMin);

  // Agrupa eventos que se solapan y reparte carriles
  const placed: Placed[] = [];
  let group: typeof items = [];
  let groupEnd = -1;
  const flush = () => {
    const laneEnds: number[] = [];
    const lanesOf: number[] = [];
    for (const it of group) {
      let lane = laneEnds.findIndex((end) => end <= it.sMin);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(it.eMin);
      } else laneEnds[lane] = it.eMin;
      lanesOf.push(lane);
    }
    group.forEach((it, i) => {
      // Fuera del horario visible (antes de 7:00 o desde 23:00) se pega al borde para que siga viéndose
      const visibleStart = Math.min(Math.max(it.sMin, START_HOUR * 60), END_HOUR * 60 - 30);
      const top = ((visibleStart - START_HOUR * 60) / 60) * HOUR_PX;
      const bottom = ((Math.min(Math.max(it.eMin, START_HOUR * 60 + 30), END_HOUR * 60) - START_HOUR * 60) / 60) * HOUR_PX;
      placed.push({ e: it.e, top, height: Math.max(bottom - top, 22), lane: lanesOf[i], lanes: laneEnds.length });
    });
    group = [];
    groupEnd = -1;
  };
  for (const it of items) {
    if (group.length && it.sMin >= groupEnd) flush();
    group.push(it);
    groupEnd = Math.max(groupEnd, it.eMin);
  }
  if (group.length) flush();
  return placed;
}

export function TimeGridView({
  days,
  today,
  events,
  dayHref,
}: {
  days: string[];
  today: string;
  events: EventItem[];
  dayHref: (key: string) => string;
}) {
  const hours = Array.from({ length: END_HOUR - START_HOUR }, (_, i) => START_HOUR + i);
  const multi = days.map((k) => events.filter((e) => isMultiDay(e) && onDay(e, k)));
  const hasMulti = multi.some((m) => m.length);
  const cols = { gridTemplateColumns: `3.25rem repeat(${days.length}, minmax(${days.length > 1 ? "6.5rem" : "0"}, 1fr))` };

  return (
    <div className="card overflow-x-auto scrollbar-thin">
      <div className={days.length > 1 ? "min-w-[720px]" : ""}>
        {/* Encabezado */}
        <div className="sticky top-0 z-10 grid border-b border-zinc-200 bg-white" style={cols}>
          <div />
          {days.map((k) => (
            <Link key={k} href={dayHref(k)} className="flex flex-col items-center py-2 hover:bg-zinc-50">
              <span className="text-[11px] font-medium text-zinc-500 uppercase">{formatKey(k, { weekday: "short" })}</span>
              <span
                className={cn(
                  "mt-0.5 flex size-7 items-center justify-center rounded-full text-sm font-semibold",
                  k === today ? "bg-brand-600 text-white" : "text-zinc-800"
                )}
              >
                {Number(k.slice(8))}
              </span>
            </Link>
          ))}
        </div>

        {/* Todo el día / varios días */}
        {hasMulti && (
          <div className="grid border-b border-zinc-200 bg-zinc-50/50" style={cols}>
            <div className="px-1 py-1.5 text-right text-[10px] text-zinc-400">todo el día</div>
            {multi.map((list, i) => (
              <div key={days[i]} className="space-y-0.5 border-l border-zinc-100 p-1">
                {list.map((e) => (
                  <Chip key={e.id} e={e} compact />
                ))}
              </div>
            ))}
          </div>
        )}

        {/* Grilla de horas */}
        <div className="relative grid" style={cols}>
          <div>
            {hours.map((h) => (
              <div key={h} style={{ height: HOUR_PX }} className="relative">
                <span className="absolute -top-2 right-2 text-[10px] text-zinc-400 tabular-nums">{String(h).padStart(2, "0")}:00</span>
              </div>
            ))}
          </div>
          {days.map((k) => (
            <div key={k} className={cn("relative border-l border-zinc-100", k === today && "bg-brand-50/30")}>
              {hours.map((h) => (
                <div key={h} style={{ height: HOUR_PX }} className="border-t border-zinc-100" />
              ))}
              {layoutDay(events, k).map(({ e, top, height, lane, lanes }) => (
                <Link
                  key={e.id}
                  href={`/calendario/eventos/${e.id}`}
                  className="absolute overflow-hidden rounded-md border-l-[3px] px-1.5 py-1 text-xs shadow-xs transition hover:z-10 hover:shadow-md"
                  style={{
                    top,
                    height,
                    left: `calc(${(lane / lanes) * 100}% + 2px)`,
                    width: `calc(${100 / lanes}% - 4px)`,
                    backgroundColor: `${e.color}26`,
                    borderLeftColor: e.color,
                  }}
                  title={e.title}
                >
                  <p className="truncate font-semibold text-zinc-900">
                    {e.visibility === "privado" && <Lock className="mr-0.5 inline size-3 text-zinc-500" />}
                    {e.title}
                  </p>
                  {height > 34 && (
                    <p className="truncate text-zinc-600 tabular-nums">
                      {formatTime(e.startAt)} – {formatTime(e.endAt)}
                    </p>
                  )}
                  {height > 52 && e.location && (
                    <p className="truncate text-zinc-500">
                      <MapPin className="mr-0.5 inline size-3" />
                      {e.location}
                    </p>
                  )}
                </Link>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
