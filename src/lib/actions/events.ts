"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, gte, inArray, notInArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { attachments, eventAreas, eventParticipants, eventReminders, events, notifications } from "@/db/schema";
import { actionUser } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/permissions";
import { getCalendarsForUser } from "@/lib/queries/common";
import { eventAccess } from "@/lib/services/access";
import { logActivity, notify } from "@/lib/services/activity";
import { addDays, formatDateTime, fromLocalInput, isValidKey, startOfDay } from "@/lib/dates";
import { occurrences, RECURRENCE, type Recurrence } from "@/lib/recurrence";
import { assert, errorMessage, list, str, strOrNull, uuid, uuidList, type ActionState } from "./_shared";

const eventSchema = z.object({
  title: z.string().min(2, "El título es obligatorio.").max(200),
  calendarId: uuid,
  visibility: z.enum(["publico", "area", "lideres", "privado"]),
  recurrence: z.enum(["none", "daily", "weekdays", "weekly", "biweekly", "monthly"]),
  scope: z.enum(["this", "future"]),
});

/** Áreas, personas y recordatorios iguales para todos los eventos indicados (conserva la asistencia) */
async function syncDetails(
  ids: string[],
  areaIds: string[],
  wanted: Map<string, string>,
  reminders: number[]
) {
  if (ids.length === 0) return;
  await db.delete(eventAreas).where(inArray(eventAreas.eventId, ids));
  if (areaIds.length)
    await db.insert(eventAreas).values(ids.flatMap((eventId) => areaIds.map((areaId) => ({ eventId, areaId }))));

  const people = [...wanted.keys()];
  await db
    .delete(eventParticipants)
    .where(
      people.length
        ? and(inArray(eventParticipants.eventId, ids), notInArray(eventParticipants.userId, people))
        : inArray(eventParticipants.eventId, ids)
    );
  for (const role of ["responsible", "participant"]) {
    const who = people.filter((u) => wanted.get(u) === role);
    if (who.length)
      await db
        .update(eventParticipants)
        .set({ role })
        .where(and(inArray(eventParticipants.eventId, ids), inArray(eventParticipants.userId, who)));
  }
  if (people.length)
    await db
      .insert(eventParticipants)
      .values(ids.flatMap((eventId) => people.map((userId) => ({ eventId, userId, role: wanted.get(userId)! }))))
      .onConflictDoNothing();

  await db.delete(eventReminders).where(inArray(eventReminders.eventId, ids));
  if (reminders.length)
    await db
      .insert(eventReminders)
      .values(ids.flatMap((eventId) => reminders.map((minutesBefore) => ({ eventId, minutesBefore }))));
}

export async function saveEvent(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let eventId = str(fd, "id") || null;
  try {
    const user = await actionUser();
    const base = eventSchema.parse({
      title: str(fd, "title"),
      calendarId: str(fd, "calendarId"),
      visibility: str(fd, "visibility") || "publico",
      recurrence: str(fd, "recurrence") || "none",
      scope: str(fd, "scope") || "this",
    });

    const allDay = fd.get("allDay") === "on";
    let startAt: Date, endAt: Date;
    if (allDay) {
      const s = str(fd, "startDate");
      const e = str(fd, "endDate") || s;
      if (!isValidKey(s) || !isValidKey(e)) return { error: "Indica las fechas del evento." };
      startAt = startOfDay(s);
      endAt = startOfDay(addDays(e, 1));
    } else {
      const s = str(fd, "start");
      const e = str(fd, "end");
      if (!s || !e) return { error: "Indica la hora de inicio y fin." };
      startAt = fromLocalInput(s);
      endAt = fromLocalInput(e);
    }
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) return { error: "Fechas inválidas." };
    if (endAt <= startAt) return { error: "La hora de fin debe ser posterior al inicio." };

    const rule: Recurrence = base.recurrence;
    const until = str(fd, "repeatUntil");
    if (rule !== "none" && !isValidKey(until)) return { error: "Indica hasta qué fecha se repite." };

    const cals = await getCalendarsForUser(user);
    const cal = cals.find((c) => c.id === base.calendarId);
    // Al editar se puede dejar el evento en su calendario actual aunque solo se tenga permiso por ser su creador
    const current = eventId ? await eventAccess(user, eventId) : null;
    const keepsCalendar = !!current?.canEdit && current.event.calendarId === base.calendarId;
    assert(cal && (keepsCalendar || atLeast(cal.level, "editar")), "No puedes guardar eventos en ese calendario.");

    const areaIds = uuidList(fd, "areaIds");
    const responsibles = uuidList(fd, "responsibles");
    const participants = uuidList(fd, "participants").filter((p) => !responsibles.includes(p));
    const reminders = list(fd, "reminders")
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0 && n <= 60 * 24 * 30);
    const wanted = new Map<string, string>([
      ...participants.map((u) => [u, "participant"] as [string, string]),
      ...responsibles.map((u) => [u, "responsible"] as [string, string]),
    ]);

    const values = {
      title: base.title,
      calendarId: base.calendarId,
      visibility: base.visibility,
      description: strOrNull(fd, "description"),
      location: strOrNull(fd, "location"),
      allDay,
    };

    const isNew = !eventId;
    let previousPeople: string[] = [];
    let affected: string[] = [];
    let repeatNote = "";

    if (eventId) {
      assert(current?.canEdit, "No puedes editar este evento.");
      previousPeople = current.participantIds;
      const ev = current.event;

      if (ev.seriesId && base.scope === "future") {
        // Este y los siguientes de la serie: se corre la hora igual que en este y se copian los datos
        const delta = startAt.getTime() - ev.startAt.getTime();
        const duration = endAt.getTime() - startAt.getTime();
        const rows = await db
          .update(events)
          .set({
            ...values,
            startAt: sql`${events.startAt} + (${sql.raw(String(Math.round(delta)))} * interval '1 millisecond')`,
            endAt: sql`${events.startAt} + (${sql.raw(String(Math.round(delta + duration)))} * interval '1 millisecond')`,
            updatedBy: user.id,
            updatedAt: new Date(),
          })
          .where(and(eq(events.seriesId, ev.seriesId), gte(events.startAt, ev.startAt)))
          .returning({ id: events.id });
        affected = rows.map((r) => r.id);
        repeatNote = ` (y ${affected.length - 1} fechas siguientes)`;
      } else {
        await db
          .update(events)
          .set({ ...values, startAt, endAt, updatedBy: user.id, updatedAt: new Date() })
          .where(eq(events.id, eventId));
        affected = [eventId];

        // Convertir un evento suelto en repetido: se crean las fechas siguientes
        if (!ev.seriesId && rule !== "none") {
          const seriesId = randomUUID();
          await db.update(events).set({ seriesId, recurrence: rule }).where(eq(events.id, eventId));
          const extra = occurrences(startAt, endAt, rule, until).slice(1);
          if (extra.length) {
            const created = await db
              .insert(events)
              .values(extra.map((o) => ({ ...values, ...o, seriesId, recurrence: rule, createdBy: user.id, updatedBy: user.id })))
              .returning({ id: events.id });
            affected.push(...created.map((c) => c.id));
          }
          repeatNote = ` · ${RECURRENCE[rule].toLowerCase()} (${affected.length} fechas)`;
        }
      }
    } else {
      const dates = occurrences(startAt, endAt, rule, rule === "none" ? "9999-12-31" : until);
      if (dates.length === 0) return { error: "La fecha de fin de la repetición es anterior al evento." };
      const seriesId = rule !== "none" ? randomUUID() : null;
      const created = await db
        .insert(events)
        .values(
          dates.map((o) => ({
            ...values,
            ...o,
            seriesId,
            recurrence: rule !== "none" ? rule : null,
            createdBy: user.id,
            updatedBy: user.id,
          }))
        )
        .returning({ id: events.id });
      affected = created.map((c) => c.id);
      eventId = affected[0];
      if (rule !== "none") repeatNote = ` · ${RECURRENCE[rule].toLowerCase()} (${affected.length} fechas)`;
    }
    const id = eventId!;

    await syncDetails(affected, areaIds, wanted, reminders);

    // Notificaciones (una sola por serie)
    const everyone = [...wanted.keys()];
    const link = `/calendario/eventos/${id}`;
    const when = formatDateTime(startAt) + repeatNote;
    if (isNew) {
      await notify(everyone, { type: "event_invite", title: `Nuevo evento: ${values.title}`, body: when, link }, user.id);
    } else {
      const added = everyone.filter((u) => !previousPeople.includes(u));
      await notify(added, { type: "event_invite", title: `Te agregaron a: ${values.title}`, body: when, link }, user.id);
      await notify(
        everyone.filter((u) => !added.includes(u)),
        { type: "event_updated", title: `Se modificó el evento: ${values.title}`, body: when, link },
        user.id
      );
      // A quienes sacaron del evento también se les avisa
      await notify(
        previousPeople.filter((u) => !everyone.includes(u)),
        { type: "event_updated", title: `Ya no estás en: ${values.title}`, body: when, link: "/calendario" },
        user.id
      );
    }

    await logActivity({
      userId: user.id,
      action: isNew ? "created" : "updated",
      entityType: "event",
      entityId: id,
      summary: `${isNew ? "creó" : "editó"} el evento “${values.title}”${repeatNote}`,
      areaId: cal.areaId ?? areaIds[0] ?? null,
    });
  } catch (e) {
    return { error: errorMessage(e, "No se pudo guardar el evento.") };
  }
  revalidatePath("/calendario");
  revalidatePath("/");
  redirect(`/calendario/eventos/${eventId}`);
}

/** scope: "this" (solo este), "future" (este y los siguientes) o "all" (toda la serie) */
export async function deleteEvent(id: string, scope: "this" | "future" | "all" = "this"): Promise<ActionState> {
  try {
    const user = await actionUser();
    const access = await eventAccess(user, uuid.parse(id));
    assert(access?.canEdit, "No puedes eliminar este evento.");
    const ev = access.event;

    let ids = [id];
    if (ev.seriesId && scope !== "this") {
      const rows = await db
        .select({ id: events.id })
        .from(events)
        .where(
          scope === "all"
            ? eq(events.seriesId, ev.seriesId)
            : and(eq(events.seriesId, ev.seriesId), gte(events.startAt, ev.startAt))
        );
      ids = rows.map((r) => r.id);
    }
    await db.delete(attachments).where(and(eq(attachments.entityType, "event"), inArray(attachments.entityId, ids)));
    // Invitaciones y recordatorios que apuntaban a estas fechas
    await db.delete(notifications).where(inArray(notifications.link, ids.map((e) => `/calendario/eventos/${e}`)));
    await db.delete(events).where(inArray(events.id, ids));
    const extra = ids.length > 1 ? ` (${ids.length} fechas)` : "";
    await notify(
      access.participantIds,
      {
        type: "event_updated",
        title: `Se canceló el evento: ${ev.title}`,
        body: formatDateTime(ev.startAt) + (scope === "future" && ids.length > 1 ? " y las fechas siguientes" : extra),
        link: "/calendario",
      },
      user.id
    );
    await logActivity({
      userId: user.id,
      action: "deleted",
      entityType: "event",
      entityId: id,
      summary: `eliminó el evento “${ev.title}”${extra}`,
    });
  } catch (e) {
    return { error: errorMessage(e, "No se pudo eliminar el evento.") };
  }
  revalidatePath("/calendario");
  revalidatePath("/");
  redirect("/calendario");
}

const attendanceSchema = z.enum(["presente", "tarde", "ausente", "justificado", ""]);

export async function setAttendance(eventId: string, userId: string, status: string): Promise<ActionState> {
  try {
    const user = await actionUser();
    const value = attendanceSchema.parse(status);
    const access = await eventAccess(user, uuid.parse(eventId));
    assert(access?.canTakeAttendance, "No puedes registrar asistencia en este evento.");
    await db
      .update(eventParticipants)
      .set({ attendance: value || null, attendanceAt: value ? new Date() : null })
      .where(and(eq(eventParticipants.eventId, eventId), eq(eventParticipants.userId, uuid.parse(userId))));
    revalidatePath(`/calendario/eventos/${eventId}`);
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo registrar la asistencia.") };
  }
}
