import {
  pgTable,
  uuid,
  text,
  boolean,
  timestamp,
} from "drizzle-orm/pg-core";
import { userRoleEnum } from "./enums";
import { users } from "./users";

export const permissions = pgTable("permissions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
  role: userRoleEnum("role"),
  resourceType: text("resource_type").notNull(), // 'area' | 'calendar' | 'event' | 'document' | 'bitacora'...
  resourceId: uuid("resource_id"), // null = todos los de ese tipo
  action: text("action").notNull(), // 'view' | 'create' | 'edit' | 'delete' | 'manage'
  granted: boolean("granted").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
