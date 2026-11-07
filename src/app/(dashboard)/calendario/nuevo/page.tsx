import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/permissions";
import { getActiveAreas, getActiveUsers, getCalendarsForUser, teamAreasFor, teamFor } from "@/lib/queries/common";
import { isValidKey, todayKey } from "@/lib/dates";
import { EventForm } from "@/components/calendar/event-form";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Nuevo evento" };

export default async function NewEventPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; calendar?: string }>;
}) {
  const sp = await searchParams;
  const user = await requireUser();
  const [cals, areas, users] = await Promise.all([getCalendarsForUser(user), getActiveAreas(), getActiveUsers()]);
  const editable = cals.filter((c) => atLeast(c.level, "editar"));
  if (editable.length === 0) notFound();

  const date = isValidKey(sp.date) ? sp.date : todayKey();
  // Por defecto: el calendario del área del usuario, si puede editarlo
  const preferred =
    editable.find((c) => c.id === sp.calendar) ??
    editable.find((c) => c.areaId && user.leadAreaIds.includes(c.areaId)) ??
    editable[0];

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Nuevo evento" description="Se mostrará en el calendario elegido y en la vista general." />
      <EventForm
        cancelHref="/calendario"
        calendars={editable}
        areas={areas}
        users={teamFor(user, users, [])}
        teams={teamAreasFor(user, areas)}
        values={{
          title: "",
          description: "",
          location: "",
          calendarId: preferred.id,
          allDay: false,
          start: `${date}T09:00`,
          end: `${date}T10:00`,
          startDate: date,
          endDate: date,
          visibility: preferred.type === "private" ? "privado" : "publico",
          areaIds: preferred.areaId ? [preferred.areaId] : [],
          responsibles: [user.id],
          participants: [],
          reminders: [60, 1440],
        }}
      />
    </div>
  );
}
