import { pgTable, uuid, text, integer, boolean, timestamp, primaryKey, index } from "drizzle-orm/pg-core";
import { areas } from "./areas";
import { users } from "./users";

/**
 * Subáreas (frentes / roles de voluntarias) dentro de un área.
 * Las crean y editan líderes y sublíderes del área (y la directiva).
 */
export const subareas = pgTable(
  "subareas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    areaId: uuid("area_id")
      .notNull()
      .references(() => areas.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Propósito en una línea, ej. "Puente entre la comunidad y el entorno profesional" */
    purpose: text("purpose"),
    /** Funciones, una por línea */
    responsibilities: text("responsibilities"),
    deliverable: text("deliverable"),
    /** Cupos previstos (para mostrar "y N por asignar") */
    slots: integer("slots"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("subareas_area_idx").on(t.areaId)]
);

export const subareaMembers = pgTable(
  "subarea_members",
  {
    subareaId: uuid("subarea_id")
      .notNull()
      .references(() => subareas.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Encargada de la subárea */
    isLead: boolean("is_lead").notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.subareaId, t.userId] })]
);
