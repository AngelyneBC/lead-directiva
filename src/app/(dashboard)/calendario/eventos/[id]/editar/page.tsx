import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/permissions";
import { getActiveAreas, getActiveUsers, getCalendarsForUser, teamAreasFor, teamFor } from "@/lib/queries/common";
import { getEventDetail } from "@/lib/queries/events";
import { dayKey, toLocalInput } from "@/lib/dates";
import { EventForm } from "@/components/calendar/event-form";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Editar evento" };

export default async function EditEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ev = await getEventDetail(user, id);
  if (!ev || !ev.canEdit) notFound();
  const [cals, areas, users] = await Promise.all([getCalendarsForUser(user), getActiveAreas(), getActiveUsers()]);
  const editable = cals.filter((c) => atLeast(c.level, "editar") || c.id === ev.calendarId);

  const lastDay = dayKey(new Date(ev.endAt.getTime() - 1));
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Editar evento" description="Los participantes recibirán una notificación con el cambio." />
      <EventForm
        cancelHref={`/calendario/eventos/${id}`}
        calendars={editable}
        areas={areas}
        users={teamFor(user, users, [...ev.responsibles, ...ev.participants].map((p) => p.userId))}
        teams={teamAreasFor(user, areas)}
        values={{
          id,
          title: ev.title,
          description: ev.description ?? "",
          location: ev.location ?? "",
          calendarId: ev.calendarId,
          allDay: ev.allDay,
          start: toLocalInput(ev.startAt),
          end: toLocalInput(ev.endAt),
          startDate: dayKey(ev.startAt),
          endDate: lastDay < dayKey(ev.startAt) ? dayKey(ev.startAt) : lastDay,
          visibility: ev.visibility,
          areaIds: ev.areas.map((a) => a.id),
          responsibles: ev.responsibles.map((p) => p.userId),
          participants: ev.participants.map((p) => p.userId),
          reminders: ev.reminders,
          seriesId: ev.seriesId,
          recurrence: ev.recurrence,
        }}
      />
    </div>
  );
}
