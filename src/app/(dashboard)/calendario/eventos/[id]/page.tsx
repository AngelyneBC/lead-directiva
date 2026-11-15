import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Bell, CalendarDays, Clock, Lock, MapPin, Pencil, Repeat, Trash2, Users } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getEventDetail } from "@/lib/queries/events";
import { getAttachments } from "@/lib/queries/tasks";
import { eventAccess } from "@/lib/services/access";
import { deleteEvent } from "@/lib/actions/events";
import { dayKey, formatDateLong, formatDateTime, formatKey, formatTime } from "@/lib/dates";
import { ATTENDANCE, reminderLabel, VISIBILITY } from "@/lib/labels";
import { RECURRENCE, type Recurrence } from "@/lib/recurrence";
import { ActionButton, Attachments } from "@/components/forms";
import { AttendanceSelect } from "@/components/calendar/attendance-select";
import { Avatar, Badge, ButtonLink, Card, CardHeader } from "@/components/ui";

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await requireUser();
  const ev = await getEventDetail(user, id);
  if (!ev) notFound();
  const [access, files] = await Promise.all([eventAccess(user, id), getAttachments("event", id)]);
  const canAttendance = !!access?.canTakeAttendance;

  const sameDay = dayKey(ev.startAt) === dayKey(new Date(ev.endAt.getTime() - 1));
  const when = ev.allDay
    ? sameDay
      ? formatDateLong(ev.startAt)
      : `${formatKey(dayKey(ev.startAt), { day: "numeric", month: "long" })} – ${formatKey(dayKey(new Date(ev.endAt.getTime() - 1)), { day: "numeric", month: "long" })}`
    : sameDay
      ? `${formatDateLong(ev.startAt)} · ${formatTime(ev.startAt)} – ${formatTime(ev.endAt)}`
      : `${formatDateTime(ev.startAt)} – ${formatDateTime(ev.endAt)}`;

  const people = [...ev.responsibles, ...ev.participants];
  const attended = people.filter((p) => p.attendance === "presente" || p.attendance === "tarde").length;
  const recorded = people.filter((p) => p.attendance).length;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        href={`/calendario?view=week&date=${dayKey(ev.startAt)}`}
        className="inline-flex items-center gap-1.5 text-sm text-zinc-500 hover:text-zinc-800"
      >
        <ArrowLeft className="size-4" /> Calendario
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge color={ev.color}>{ev.calendarName}</Badge>
            {ev.visibility !== "publico" && (
              <Badge>
                <Lock className="size-3" /> {VISIBILITY[ev.visibility].label}
              </Badge>
            )}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{ev.title}</h1>
        </div>
        {ev.canEdit && (
          <div className="flex shrink-0 items-center gap-2">
            <ButtonLink href={`/calendario/eventos/${id}/editar`} variant="secondary">
              <Pencil className="size-4" /> Editar
            </ButtonLink>
            {ev.seriesId ? (
              <details className="relative">
                <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50">
                  <Trash2 className="size-4" /> Eliminar
                </summary>
                <div className="absolute right-0 z-20 mt-1 w-56 space-y-0.5 rounded-lg border border-zinc-200 bg-white p-1 shadow-lg">
                  {(
                    [
                      ["this", "Solo este evento"],
                      ["future", "Este y los siguientes"],
                      ["all", "Todas las fechas"],
                    ] as const
                  ).map(([scope, label]) => (
                    <ActionButton
                      key={scope}
                      action={deleteEvent.bind(null, id, scope)}
                      confirm={`¿Eliminar: ${label.toLowerCase()}? Se avisará a los participantes.`}
                      className="w-full rounded-md px-2.5 py-1.5 text-left text-sm text-zinc-700 hover:bg-red-50 hover:text-red-700"
                    >
                      {label}
                    </ActionButton>
                  ))}
                </div>
              </details>
            ) : (
              <ActionButton
                action={deleteEvent.bind(null, id)}
                confirm="¿Eliminar este evento? Se avisará a los participantes."
                className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
              >
                <Trash2 className="size-4" /> Eliminar
              </ActionButton>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="space-y-4 p-5">
            <div className="flex items-start gap-3 text-sm">
              <Clock className="mt-0.5 size-4 shrink-0 text-zinc-400" />
              <span className="capitalize">{when}</span>
            </div>
            {ev.seriesId && (
              <div className="flex items-start gap-3 text-sm">
                <Repeat className="mt-0.5 size-4 shrink-0 text-zinc-400" />
                <span>
                  Se repite
                  {ev.recurrence && ev.recurrence in RECURRENCE
                    ? `: ${RECURRENCE[ev.recurrence as Recurrence].toLowerCase()}`
                    : ""}
                </span>
              </div>
            )}
            {ev.location && (
              <div className="flex items-start gap-3 text-sm">
                <MapPin className="mt-0.5 size-4 shrink-0 text-zinc-400" />
                {/^https?:\/\//.test(ev.location) ? (
                  <a href={ev.location} target="_blank" rel="noreferrer" className="break-all text-brand-700 hover:underline">
                    {ev.location}
                  </a>
                ) : (
                  <span>{ev.location}</span>
                )}
              </div>
            )}
            {ev.areas.length > 0 && (
              <div className="flex items-start gap-3 text-sm">
                <CalendarDays className="mt-0.5 size-4 shrink-0 text-zinc-400" />
                <div className="flex flex-wrap gap-1.5">
                  {ev.areas.map((a) => (
                    <Badge key={a.id} color={a.color}>
                      {a.name}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
            {ev.reminders.length > 0 && (
              <div className="flex items-start gap-3 text-sm text-zinc-600">
                <Bell className="mt-0.5 size-4 shrink-0 text-zinc-400" />
                {ev.reminders.map(reminderLabel).join(" · ")}
              </div>
            )}
            {ev.description && (
              <div className="border-t border-zinc-100 pt-4 text-sm leading-relaxed whitespace-pre-wrap text-zinc-700">
                {ev.description}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader
              title={
                <span className="flex items-center gap-2">
                  <Users className="size-4 text-zinc-400" /> Asistencia
                </span>
              }
              action={
                recorded > 0 ? (
                  <span className="text-xs text-zinc-500">
                    {attended} de {people.length} asistieron
                  </span>
                ) : null
              }
            />
            {people.length === 0 ? (
              <p className="px-4 sm:px-5 py-6 text-sm text-zinc-500">No hay personas registradas en este evento.</p>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {people.map((p) => (
                  <li key={p.userId} className="flex items-center gap-3 px-4 sm:px-5 py-2.5">
                    <Avatar name={p.fullName} src={p.avatarUrl} size={30} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-zinc-800">{p.fullName}</p>
                      <p className="text-xs text-zinc-500">{p.role === "responsible" ? "Responsable" : "Participante"}</p>
                    </div>
                    {canAttendance ? (
                      <AttendanceSelect eventId={id} userId={p.userId} value={p.attendance} />
                    ) : p.attendance ? (
                      <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${ATTENDANCE[p.attendance].cls}`}>
                        {ATTENDANCE[p.attendance].label}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Archivos" />
            <div className="p-4">
              <Attachments entityType="event" entityId={id} files={files} canUpload={!!access?.canEdit || canAttendance} />
            </div>
          </Card>
          <p className="px-1 text-xs text-zinc-400">
            {ev.createdByName ? `Creado por ${ev.createdByName}. ` : ""}Última modificación {formatDateTime(ev.updatedAt)}.
          </p>
        </div>
      </div>
    </div>
  );
}
