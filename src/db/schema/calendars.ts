import {
  pgTable,
  uuid,
  text,
  boolean,
  timestamp,
  primaryKey,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { calendarTypeEnum, eventVisibilityEnum } from "./enums";
import { areas } from "./areas";
import { users } from "./users";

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

export const events = pgTable("events", {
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
  visibility: eventVisibilityEnum("visibility").notNull().default("area"),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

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
  },
  (table) => [primaryKey({ columns: [table.eventId, table.userId] })]
);

// Relations
export const calendarsRelations = relations(calendars, ({ one, many }) => ({
  area: one(areas, { fields: [calendars.areaId], references: [areas.id] }),
  owner: one(users, { fields: [calendars.ownerId], references: [users.id] }),
  events: many(events),
}));

export const eventsRelations = relations(events, ({ one, many }) => ({
  calendar: one(calendars, { fields: [events.calendarId], references: [calendars.id] }),
  createdByUser: one(users, { fields: [events.createdBy], references: [users.id] }),
  areas: many(eventAreas),
  participants: many(eventParticipants),
}));

export const eventAreasRelations = relations(eventAreas, ({ one }) => ({
  event: one(events, { fields: [eventAreas.eventId], references: [events.id] }),
  area: one(areas, { fields: [eventAreas.areaId], references: [areas.id] }),
}));

export const eventParticipantsRelations = relations(eventParticipants, ({ one }) => ({
  event: one(events, { fields: [eventParticipants.eventId], references: [events.id] }),
  user: one(users, { fields: [eventParticipants.userId], references: [users.id] }),
}));
