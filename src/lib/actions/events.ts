"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { attachments, eventAreas, eventParticipants, eventReminders, events } from "@/db/schema";
import { actionUser } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/permissions";
import { getCalendarsForUser } from "@/lib/queries/common";
import { eventAccess } from "@/lib/services/access";
import { logActivity, notify } from "@/lib/services/activity";
import { addDays, formatDateTime, fromLocalInput, isValidKey, startOfDay } from "@/lib/dates";
import { assert, errorMessage, list, str, strOrNull, uuid, uuidList, type ActionState } from "./_shared";

const eventSchema = z.object({
  title: z.string().min(2, "El título es obligatorio.").max(200),
  calendarId: uuid,
  visibility: z.enum(["publico", "area", "lideres", "privado"]),
});

export async function saveEvent(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let eventId = str(fd, "id") || null;
  try {
    const user = await actionUser();
    const base = eventSchema.parse({
      title: str(fd, "title"),
      calendarId: str(fd, "calendarId"),
      visibility: str(fd, "visibility") || "publico",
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

    const values = {
      title: base.title,
      calendarId: base.calendarId,
      visibility: base.visibility,
      description: strOrNull(fd, "description"),
      location: strOrNull(fd, "location"),
      startAt,
      endAt,
      allDay,
    };

    let previousPeople: string[] = [];
    const isNew = !eventId;
    if (eventId) {
      assert(current?.canEdit, "No puedes editar este evento.");
      previousPeople = current.participantIds;
      await db
        .update(events)
        .set({ ...values, updatedBy: user.id, updatedAt: new Date() })
        .where(eq(events.id, eventId));
    } else {
      const [created] = await db
        .insert(events)
        .values({ ...values, createdBy: user.id, updatedBy: user.id })
        .returning({ id: events.id });
      eventId = created.id;
    }
    const id = eventId!;

    // Áreas
    await db.delete(eventAreas).where(eq(eventAreas.eventId, id));
    if (areaIds.length) await db.insert(eventAreas).values(areaIds.map((areaId) => ({ eventId: id, areaId })));

    // Personas (conservando la asistencia ya registrada)
    const existing = await db.select().from(eventParticipants).where(eq(eventParticipants.eventId, id));
    const wanted = new Map<string, string>([
      ...participants.map((u) => [u, "participant"] as [string, string]),
      ...responsibles.map((u) => [u, "responsible"] as [string, string]),
    ]);
    for (const p of existing) {
      if (!wanted.has(p.userId))
        await db
          .delete(eventParticipants)
          .where(and(eq(eventParticipants.eventId, id), eq(eventParticipants.userId, p.userId)));
      else if (wanted.get(p.userId) !== p.role)
        await db
          .update(eventParticipants)
          .set({ role: wanted.get(p.userId)! })
          .where(and(eq(eventParticipants.eventId, id), eq(eventParticipants.userId, p.userId)));
    }
    const toInsert = [...wanted].filter(([u]) => !existing.some((p) => p.userId === u));
    if (toInsert.length)
      await db.insert(eventParticipants).values(toInsert.map(([userId, role]) => ({ eventId: id, userId, role })));

    // Recordatorios
    await db.delete(eventReminders).where(eq(eventReminders.eventId, id));
    if (reminders.length)
      await db.insert(eventReminders).values(reminders.map((minutesBefore) => ({ eventId: id, minutesBefore })));

    // Notificaciones
    const everyone = [...wanted.keys()];
    const link = `/calendario/eventos/${id}`;
    if (isNew) {
      await notify(everyone, { type: "event_invite", title: `Nuevo evento: ${values.title}`, body: formatDateTime(startAt), link }, user.id);
    } else {
      const added = everyone.filter((u) => !previousPeople.includes(u));
      await notify(added, { type: "event_invite", title: `Te agregaron a: ${values.title}`, body: formatDateTime(startAt), link }, user.id);
      await notify(
        everyone.filter((u) => !added.includes(u)),
        { type: "event_updated", title: `Se modificó el evento: ${values.title}`, body: formatDateTime(startAt), link },
        user.id
      );
    }

    await logActivity({
      userId: user.id,
      action: isNew ? "created" : "updated",
      entityType: "event",
      entityId: id,
      summary: `${isNew ? "creó" : "editó"} el evento “${values.title}”`,
      areaId: cal.areaId ?? areaIds[0] ?? null,
    });
  } catch (e) {
    return { error: errorMessage(e, "No se pudo guardar el evento.") };
  }
  revalidatePath("/calendario");
  revalidatePath("/");
  redirect(`/calendario/eventos/${eventId}`);
}

export async function deleteEvent(id: string): Promise<ActionState> {
  try {
    const user = await actionUser();
    const access = await eventAccess(user, uuid.parse(id));
    assert(access?.canEdit, "No puedes eliminar este evento.");
    await db.delete(attachments).where(and(eq(attachments.entityType, "event"), eq(attachments.entityId, id)));
    await db.delete(events).where(eq(events.id, id));
    await notify(
      access.participantIds,
      { type: "event_updated", title: `Se canceló el evento: ${access.event.title}`, body: formatDateTime(access.event.startAt), link: "/calendario" },
      user.id
    );
    await logActivity({
      userId: user.id,
      action: "deleted",
      entityType: "event",
      entityId: id,
      summary: `eliminó el evento “${access.event.title}”`,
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
