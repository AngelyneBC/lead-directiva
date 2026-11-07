import Link from "next/link";
import { CalendarPlus, ChevronLeft, ChevronRight, Lock, Plus, SlidersHorizontal } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/permissions";
import { getCalendarsForUser } from "@/lib/queries/common";
import { getEventsInRange } from "@/lib/queries/events";
import {
  addDays,
  addMonths,
  formatKey,
  isValidKey,
  startOfDay,
  startOfMonth,
  startOfWeek,
  todayKey,
} from "@/lib/dates";
import { MonthView, TimeGridView } from "@/components/calendar/views";
import { ButtonLink, ColorDot } from "@/components/ui";
import { cn } from "@/lib/utils";

export const metadata = { title: "Calendario" };

type View = "month" | "week" | "day";

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; date?: string; cal?: string }>;
}) {
  const sp = await searchParams;
  const user = await requireUser();
  const view: View = sp.view === "week" || sp.view === "day" ? sp.view : "month";
  const today = todayKey();
  const date = isValidKey(sp.date) ? sp.date : today;

  const calendars = await getCalendarsForUser(user);
  const allIds = calendars.map((c) => c.id);
  const selected = sp.cal ? sp.cal.split(",").filter((id) => allIds.includes(id)) : allIds;

  let days: string[];
  let title: string;
  let prev: string, next: string;
  if (view === "month") {
    const gridStart = startOfWeek(startOfMonth(date));
    days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
    title = formatKey(date, { month: "long", year: "numeric" });
    prev = addMonths(date, -1);
    next = addMonths(date, 1);
  } else if (view === "week") {
    const ws = startOfWeek(date);
    days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
    title = `${formatKey(days[0])} – ${formatKey(days[6], { day: "numeric", month: "short", year: "numeric" })}`;
    prev = addDays(date, -7);
    next = addDays(date, 7);
  } else {
    days = [date];
    title = formatKey(date, { weekday: "long", day: "numeric", month: "long" });
    prev = addDays(date, -1);
    next = addDays(date, 1);
  }

  // Vista general: sin filtro, así también salen los eventos de otros calendarios donde participa
  const events = selected.length
    ? await getEventsInRange(
        user,
        startOfDay(days[0]),
        startOfDay(addDays(days[days.length - 1], 1)),
        selected.length === allIds.length ? undefined : selected
      )
    : [];

  const href = (o: { view?: View; date?: string; cal?: string[] | null }) => {
    const p = new URLSearchParams();
    p.set("view", o.view ?? view);
    p.set("date", o.date ?? date);
    const cal = o.cal === undefined ? (sp.cal ? selected : null) : o.cal;
    if (cal && cal.length !== allIds.length) p.set("cal", cal.join(",") || "none");
    return `/calendario?${p}`;
  };
  const dayHref = (k: string) => href({ view: "day", date: k });
  const canCreate = calendars.some((c) => atLeast(c.level, "editar"));
  const isAll = selected.length === allIds.length;

  const groups = [
    { title: "General", items: calendars.filter((c) => c.type === "general") },
    { title: "Áreas", items: calendars.filter((c) => c.type === "area") },
    { title: "Privados", items: calendars.filter((c) => c.type === "private") },
  ].filter((g) => g.items.length);

  const filters = (
    <div className="space-y-4">
      <Link
        href={href({ cal: null })}
        className={cn(
          "flex items-center justify-between rounded-lg px-2.5 py-2 text-sm font-medium",
          isAll ? "bg-zinc-900 text-white" : "text-zinc-700 hover:bg-zinc-100"
        )}
      >
        Vista general
        <span className={cn("text-xs", isAll ? "text-zinc-300" : "text-zinc-400")}>todas</span>
      </Link>
      {groups.map((g) => (
        <div key={g.title}>
          <p className="mb-1 px-2.5 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">{g.title}</p>
          <ul className="space-y-0.5">
            {g.items.map((c) => {
              const on = selected.includes(c.id);
              const nextSel = on ? selected.filter((x) => x !== c.id) : [...selected, c.id];
              return (
                <li key={c.id} className="group flex items-center">
                  <Link
                    href={href({ cal: nextSel })}
                    className="flex flex-1 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm text-zinc-700 hover:bg-zinc-100"
                  >
                    <span
                      className="flex size-4 items-center justify-center rounded border-2"
                      style={{ borderColor: c.color, backgroundColor: on ? c.color : "transparent" }}
                    >
                      {on && <span className="size-1.5 rounded-full bg-white" />}
                    </span>
                    <span className="flex-1 truncate">{c.name}</span>
                    {c.type === "private" && <Lock className="size-3 text-zinc-400" />}
                  </Link>
                  <Link
                    href={href({ cal: [c.id] })}
                    className="hidden rounded px-1.5 py-1 text-[11px] text-zinc-400 group-hover:block hover:bg-zinc-100 hover:text-zinc-700"
                    title="Ver solo este calendario"
                  >
                    solo
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );

  return (
    <div className="flex gap-6">
      <aside className="hidden w-56 shrink-0 xl:block">
        {canCreate && (
          <ButtonLink href={`/calendario/nuevo?date=${date}`} className="mb-5 w-full">
            <Plus className="size-4" /> Nuevo evento
          </ButtonLink>
        )}
        {filters}
        <Link
          href="/calendario/suscribir"
          className="mt-5 flex items-center gap-2 rounded-lg border border-zinc-200 px-2.5 py-2 text-sm text-zinc-700 hover:bg-zinc-100"
        >
          <CalendarPlus className="size-4" /> Agregar a Google Calendar
        </Link>
      </aside>

      <div className="min-w-0 flex-1 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="mr-auto text-xl font-semibold tracking-tight capitalize sm:text-2xl">{title}</h1>
          <div className="flex items-center rounded-lg border border-zinc-200 bg-white p-0.5 shadow-xs">
            {(["month", "week", "day"] as const).map((v) => (
              <Link
                key={v}
                href={href({ view: v })}
                className={cn(
                  "rounded-md px-3 py-1 text-sm font-medium",
                  v === view ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-100"
                )}
              >
                {{ month: "Mes", week: "Semana", day: "Día" }[v]}
              </Link>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <Link href={href({ date: prev })} className="rounded-lg border border-zinc-200 bg-white p-1.5 shadow-xs hover:bg-zinc-50" aria-label="Anterior">
              <ChevronLeft className="size-4" />
            </Link>
            <Link href={href({ date: today })} className="rounded-lg border border-zinc-200 bg-white px-3 py-1 text-sm font-medium shadow-xs hover:bg-zinc-50">
              Hoy
            </Link>
            <Link href={href({ date: next })} className="rounded-lg border border-zinc-200 bg-white p-1.5 shadow-xs hover:bg-zinc-50" aria-label="Siguiente">
              <ChevronRight className="size-4" />
            </Link>
          </div>
          {canCreate && (
            <ButtonLink href={`/calendario/nuevo?date=${date}`} className="xl:hidden" size="sm">
              <Plus className="size-4" /> Evento
            </ButtonLink>
          )}
        </div>

        {/* Filtros en pantallas pequeñas */}
        <details className="card xl:hidden">
          <summary className="flex cursor-pointer items-center gap-2 px-4 py-2.5 text-sm font-medium text-zinc-700">
            <SlidersHorizontal className="size-4" />
            Calendarios
            <span className="ml-auto flex -space-x-0.5">
              {calendars
                .filter((c) => selected.includes(c.id))
                .slice(0, 8)
                .map((c) => (
                  <ColorDot key={c.id} color={c.color} className="ring-2 ring-white" />
                ))}
            </span>
          </summary>
          <div className="border-t border-zinc-100 p-3">
            {filters}
            <Link href="/calendario/suscribir" className="mt-4 flex items-center gap-2 px-2.5 text-sm text-zinc-700">
              <CalendarPlus className="size-4" /> Agregar a Google Calendar
            </Link>
          </div>
        </details>

        {view === "month" ? (
          <MonthView days={days} monthKey={date} today={today} events={events} dayHref={dayHref} />
        ) : (
          <TimeGridView days={days} today={today} events={events} dayHref={dayHref} />
        )}

        {view === "day" && events.length === 0 && (
          <p className="text-center text-sm text-zinc-500">No hay eventos este día.</p>
        )}
      </div>
    </div>
  );
}
