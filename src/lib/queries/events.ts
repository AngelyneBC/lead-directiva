import { and, asc, eq, gt, ilike, inArray, lt, or } from "drizzle-orm";
import { db } from "@/db";
import { eventAreas, eventParticipants, eventReminders, events, users } from "@/db/schema";
import { canEditEvent, canViewEvent, type EventVisibility, type SessionUser } from "@/lib/auth/permissions";
import { getActiveAreas, getAllCalendarsWithLevel, getCalendarsForUser, type CalendarWithLevel } from "./common";

export type EventItem = {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  startAt: Date;
  endAt: Date;
  allDay: boolean;
  visibility: EventVisibility;
  calendarId: string;
  calendarName: string;
  calendarType: CalendarWithLevel["type"];
  color: string;
  areas: { id: string; name: string; color: string }[];
  participantIds: string[];
  isMine: boolean;
  canEdit: boolean;
};

type EventRow = typeof events.$inferSelect;

async function enrich(user: SessionUser, rows: EventRow[]): Promise<EventItem[]> {
  if (rows.length === 0) return [];
  const [cals, allAreas] = await Promise.all([getAllCalendarsWithLevel(user), getActiveAreas()]);
  const calById = new Map(cals.map((c) => [c.id, c]));
  const areaById = new Map(allAreas.map((a) => [a.id, a]));
  const ids = rows.map((r) => r.id);
  const [ea, ep] = await Promise.all([
    db.select().from(eventAreas).where(inArray(eventAreas.eventId, ids)),
    db
      .select({ eventId: eventParticipants.eventId, userId: eventParticipants.userId })
      .from(eventParticipants)
      .where(inArray(eventParticipants.eventId, ids)),
  ]);

  const out: EventItem[] = [];
  for (const r of rows) {
    const cal = calById.get(r.calendarId);
    if (!cal) continue;
    const areaIds = ea.filter((x) => x.eventId === r.id).map((x) => x.areaId);
    if (cal.areaId && !areaIds.includes(cal.areaId)) areaIds.unshift(cal.areaId);
    const participantIds = ep.filter((x) => x.eventId === r.id).map((x) => x.userId);
    if (!canViewEvent(user, r, cal.level, areaIds, participantIds)) continue;
    out.push({
      id: r.id,
      title: r.title,
      description: r.description,
      location: r.location,
      startAt: r.startAt,
      endAt: r.endAt,
      allDay: r.allDay,
      visibility: r.visibility,
      calendarId: cal.id,
      calendarName: cal.name,
      calendarType: cal.type,
      color: cal.color,
      areas: areaIds.map((id) => areaById.get(id)).filter((a): a is NonNullable<typeof a> => !!a),
      participantIds,
      isMine: participantIds.includes(user.id) || r.createdBy === user.id,
      canEdit: canEditEvent(user, r, cal.level),
    });
  }
  return out;
}

/** Eventos visibles que se cruzan con [from, to) */
export async function getEventsInRange(user: SessionUser, from: Date, to: Date, calendarIds?: string[]) {
  const cals = await getCalendarsForUser(user);
  let ids = cals.map((c) => c.id);
  if (calendarIds?.length) ids = ids.filter((id) => calendarIds.includes(id));
  // Además, eventos de otros calendarios en los que participa (solo en la vista sin filtro)
  const mine = db.select({ id: eventParticipants.eventId }).from(eventParticipants).where(eq(eventParticipants.userId, user.id));
  const scope = calendarIds?.length
    ? ids.length
      ? inArray(events.calendarId, ids)
      : undefined
    : ids.length
      ? or(inArray(events.calendarId, ids), inArray(events.id, mine))
      : inArray(events.id, mine);
  if (!scope) return [];
  const rows = await db
    .select()
    .from(events)
    .where(and(scope, lt(events.startAt, to), gt(events.endAt, from)))
    .orderBy(asc(events.startAt));
  return enrich(user, rows);
}

export async function getUpcomingEvents(user: SessionUser, days = 7, limit = 8) {
  const now = new Date();
  const list = await getEventsInRange(user, now, new Date(now.getTime() + days * 86400000));
  return list.slice(0, limit);
}

export async function searchEvents(user: SessionUser, q: string) {
  const cals = await getCalendarsForUser(user);
  if (cals.length === 0) return [];
  const p = `%${q}%`;
  const rows = await db
    .select()
    .from(events)
    .where(
      and(
        inArray(
          events.calendarId,
          cals.map((c) => c.id)
        ),
        or(ilike(events.title, p), ilike(events.description, p), ilike(events.location, p))
      )
    )
    .orderBy(asc(events.startAt))
    .limit(30);
  return enrich(user, rows);
}

/** Detalle completo de un evento (null si no existe o no tiene acceso) */
export async function getEventDetail(user: SessionUser, id: string) {
  const [row] = await db.select().from(events).where(eq(events.id, id)).limit(1);
  if (!row) return null;
  const [item] = await enrich(user, [row]);
  if (!item) return null;

  const [people, reminders, creator] = await Promise.all([
    db
      .select({
        userId: users.id,
        fullName: users.fullName,
        email: users.email,
        avatarUrl: users.avatarUrl,
        role: eventParticipants.role,
        attendance: eventParticipants.attendance,
      })
      .from(eventParticipants)
      .innerJoin(users, eq(users.id, eventParticipants.userId))
      .where(eq(eventParticipants.eventId, id))
      .orderBy(asc(users.fullName)),
    db.select().from(eventReminders).where(eq(eventReminders.eventId, id)).orderBy(asc(eventReminders.minutesBefore)),
    row.createdBy
      ? db.select({ fullName: users.fullName }).from(users).where(eq(users.id, row.createdBy)).limit(1)
      : Promise.resolve([]),
  ]);

  return {
    ...item,
    createdBy: row.createdBy,
    createdByName: creator[0]?.fullName ?? null,
    updatedAt: row.updatedAt,
    seriesId: row.seriesId,
    recurrence: row.recurrence,
    responsibles: people.filter((p) => p.role === "responsible"),
    participants: people.filter((p) => p.role !== "responsible"),
    reminders: reminders.map((r) => r.minutesBefore),
  };
}
