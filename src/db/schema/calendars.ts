import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  timestamp,
  primaryKey,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import {
  accessLevelEnum,
  attendanceStatusEnum,
  calendarTypeEnum,
  eventVisibilityEnum,
  userRoleEnum,
} from "./enums";
import { areas } from "./areas";
import { users } from "./users";

/**
 * Tipos de calendario:
 * - general: calendario institucional (además, la vista "General" agrega todos los de área)
 * - area: uno por área, con el color del área
 * - private: Presidencia, Vicepresidencia, reuniones internas... solo con acceso explícito
 */
export const calendars = pgTable("calendars", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  type: calendarTypeEnum("type").notNull(),
  areaId: uuid("area_id").references(() => areas.id, { onDelete: "cascade" }),
  ownerId: uuid("owner_id").references(() => users.id, { onDelete: "cascade" }),
  color: text("color"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Acceso explícito a un calendario, por persona o por rol.
 * Sirve para los calendarios privados y para dar permisos extra en los de área.
 */
export const calendarAccess = pgTable(
  "calendar_access",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    calendarId: uuid("calendar_id")
      .notNull()
      .references(() => calendars.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    role: userRoleEnum("role"),
    level: accessLevelEnum("level").notNull().default("ver"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("calendar_access_calendar_idx").on(t.calendarId)]
);

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    calendarId: uuid("calendar_id")
      .notNull()
      .references(() => calendars.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    location: text("location"),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    endAt: timestamp("end_at", { withTimezone: true }).notNull(),
    allDay: boolean("all_day").notNull().default(false),
    visibility: eventVisibilityEnum("visibility").notNull().default("publico"),
    /** Eventos repetidos: todas las fechas de una serie comparten seriesId */
    seriesId: uuid("series_id"),
    /** daily | weekly | biweekly | monthly (solo informativo) */
    recurrence: text("recurrence"),
    createdBy: uuid("created_by").references(() => users.id),
    updatedBy: uuid("updated_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("events_start_idx").on(t.startAt), index("events_series_idx").on(t.seriesId)]
);

/** Áreas involucradas (actividades multi-área) */
export const eventAreas = pgTable(
  "event_areas",
  {
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    areaId: uuid("area_id")
      .notNull()
      .references(() => areas.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.eventId, table.areaId] })]
);

/** Responsables y participantes, con registro de asistencia */
export const eventParticipants = pgTable(
  "event_participants",
  {
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("participant"), // 'responsible' | 'participant'
    attendance: attendanceStatusEnum("attendance"),
    attendanceAt: timestamp("attendance_at", { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.eventId, table.userId] })]
);

/** Recordatorios: minutos antes del inicio */
export const eventReminders = pgTable(
  "event_reminders",
  {
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    minutesBefore: integer("minutes_before").notNull(),
  },
  (table) => [primaryKey({ columns: [table.eventId, table.minutesBefore] })]
);

// Relations
export const calendarsRelations = relations(calendars, ({ one, many }) => ({
  area: one(areas, { fields: [calendars.areaId], references: [areas.id] }),
  owner: one(users, { fields: [calendars.ownerId], references: [users.id] }),
  events: many(events),
  access: many(calendarAccess),
}));

export const calendarAccessRelations = relations(calendarAccess, ({ one }) => ({
  calendar: one(calendars, { fields: [calendarAccess.calendarId], references: [calendars.id] }),
  user: one(users, { fields: [calendarAccess.userId], references: [users.id] }),
}));

export const eventsRelations = relations(events, ({ one, many }) => ({
  calendar: one(calendars, { fields: [events.calendarId], references: [calendars.id] }),
  createdByUser: one(users, { fields: [events.createdBy], references: [users.id] }),
  areas: many(eventAreas),
  participants: many(eventParticipants),
  reminders: many(eventReminders),
}));

export const eventAreasRelations = relations(eventAreas, ({ one }) => ({
  event: one(events, { fields: [eventAreas.eventId], references: [events.id] }),
  area: one(areas, { fields: [eventAreas.areaId], references: [areas.id] }),
}));

export const eventParticipantsRelations = relations(eventParticipants, ({ one }) => ({
  event: one(events, { fields: [eventParticipants.eventId], references: [events.id] }),
  user: one(users, { fields: [eventParticipants.userId], references: [users.id] }),
}));

export const eventRemindersRelations = relations(eventReminders, ({ one }) => ({
  event: one(events, { fields: [eventReminders.eventId], references: [events.id] }),
}));
