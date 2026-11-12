import {
  pgTable,
  uuid,
  text,
  boolean,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { userRoleEnum } from "./enums";
import { areas } from "./areas";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Formato antiguo (texto plano). Vacío cuando el correo está cifrado (ver lib/auth/email-crypto.ts) */
    email: text("email").unique(),
    /** Correo cifrado (AES-256-GCM) */
    emailEnc: text("email_enc"),
    /** Huella HMAC del correo, para buscar al iniciar sesión */
    emailHash: text("email_hash"),
    fullName: text("full_name").notNull(),
    avatarUrl: text("avatar_url"),
    /** Cargo visible, ej. "Directora de Marketing" */
    title: text("title"),
    isActive: boolean("is_active").notNull().default(true),
    /** Hash bcrypt de la contraseña (null = solo entra con Google / Microsoft) */
    passwordHash: text("password_hash"),
    /** Último cambio de una contraseña existente: cierra las sesiones abiertas antes de esa fecha */
    passwordChangedAt: timestamp("password_changed_at", { withTimezone: true }),
    /** Contraseña temporal puesta por el admin: debe cambiarla al entrar */
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("users_email_hash_idx").on(t.emailHash)]
);

export const userRoles = pgTable(
  "user_roles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: userRoleEnum("role").notNull(),
    areaId: uuid("area_id").references(() => areas.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("user_roles_unique").on(table.userId, table.role, table.areaId),
  ]
);

export const usersRelations = relations(users, ({ many }) => ({
  roles: many(userRoles),
}));

export const userRolesRelations = relations(userRoles, ({ one }) => ({
  user: one(users, {
    fields: [userRoles.userId],
    references: [users.id],
  }),
  area: one(areas, {
    fields: [userRoles.areaId],
    references: [areas.id],
  }),
}));
