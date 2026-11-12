import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  timestamp,
  date,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { users } from "./users";

export const areas = pgTable("areas", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  slug: text("slug").notNull().unique(),
  color: text("color").notNull().default("#3B82F6"),
  description: text("description"),
  isActive: boolean("is_active").notNull().default(true),
  /** Área reservada: solo la ven Presidencia, Vicepresidencia, Chief of Staff y el admin */
  restricted: boolean("restricted").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const areaLeaders = pgTable("area_leaders", {
  id: uuid("id").primaryKey().defaultRandom(),
  areaId: uuid("area_id")
    .notNull()
    .references(() => areas.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  isPrimary: boolean("is_primary").notNull().default(true),
  startDate: date("start_date").notNull().defaultNow(),
  endDate: date("end_date"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const areasRelations = relations(areas, ({ many }) => ({
  leaders: many(areaLeaders),
}));

export const areaLeadersRelations = relations(areaLeaders, ({ one }) => ({
  area: one(areas, {
    fields: [areaLeaders.areaId],
    references: [areas.id],
  }),
  user: one(users, {
    fields: [areaLeaders.userId],
    references: [users.id],
  }),
}));
