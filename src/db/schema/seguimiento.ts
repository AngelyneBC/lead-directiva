import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  timestamp,
  date,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { novedadTipoEnum, areaStatusEnum, agendaTipoEnum, agendaEstadoEnum } from "./enums";
import { cycles } from "./cycles";
import { areas } from "./areas";
import { users } from "./users";

export const bitacoraEntries = pgTable("bitacora_entries", {
  id: uuid("id").primaryKey().defaultRandom(),
  cycleId: uuid("cycle_id")
    .notNull()
    .references(() => cycles.id),
  areaId: uuid("area_id")
    .notNull()
    .references(() => areas.id),
  date: date("date").notNull(),
  weekNumber: integer("week_number"),

  tipo: novedadTipoEnum("tipo").notNull(),
  whatHappened: text("what_happened").notNull(),
  nextStep: text("next_step"),
  areaStatus: areaStatusEnum("area_status"),
  isResolved: boolean("is_resolved").default(false),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),

  createdBy: uuid("created_by").references(() => users.id),
  commentDirective: text("comment_directive"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const directiveAgenda = pgTable("directive_agenda", {
  id: uuid("id").primaryKey().defaultRandom(),
  cycleId: uuid("cycle_id")
    .notNull()
    .references(() => cycles.id),
  weekNumber: integer("week_number").notNull(),
  day: date("day"),
  activity: text("activity").notNull(),
  responsibleId: uuid("responsible_id").references(() => users.id),
  responsibleLabel: text("responsible_label"),
  tipo: agendaTipoEnum("tipo").notNull(),
  relatedAreaId: uuid("related_area_id").references(() => areas.id),
  status: agendaEstadoEnum("status").notNull().default("por_hacer"),
  result: text("result"),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const areaWeeklyStatus = pgTable(
  "area_weekly_status",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cycleId: uuid("cycle_id")
      .notNull()
      .references(() => cycles.id),
    areaId: uuid("area_id")
      .notNull()
      .references(() => areas.id),
    weekNumber: integer("week_number").notNull(),
    status: areaStatusEnum("status").notNull(),
    notes: text("notes"),
    recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("area_weekly_unique").on(table.cycleId, table.areaId, table.weekNumber),
  ]
);

// Relations
export const bitacoraEntriesRelations = relations(bitacoraEntries, ({ one }) => ({
  cycle: one(cycles, { fields: [bitacoraEntries.cycleId], references: [cycles.id] }),
  area: one(areas, { fields: [bitacoraEntries.areaId], references: [areas.id] }),
  createdByUser: one(users, { fields: [bitacoraEntries.createdBy], references: [users.id] }),
}));

export const directiveAgendaRelations = relations(directiveAgenda, ({ one }) => ({
  cycle: one(cycles, { fields: [directiveAgenda.cycleId], references: [cycles.id] }),
  relatedArea: one(areas, { fields: [directiveAgenda.relatedAreaId], references: [areas.id] }),
  responsible: one(users, { fields: [directiveAgenda.responsibleId], references: [users.id] }),
}));
