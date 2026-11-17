import {
  pgTable,
  uuid,
  text,
  boolean,
  timestamp,
  date,
  index,
  primaryKey,
  integer,
  jsonb,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";
import { requestStatusEnum, requestTypeEnum, userRoleEnum } from "./enums";
import { areas } from "./areas";
import { users } from "./users";

/**
 * Comunicados. Destinatarios: áreas (areaIds) y/o roles de la directiva (roles).
 * Sin áreas ni roles → para toda la organización.
 * body: HTML con formato (limpiado al guardar) o texto plano en los comunicados antiguos.
 */
export const announcements = pgTable("announcements", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  /** Antiguo: un solo área. Los comunicados nuevos usan areaIds. */
  areaId: uuid("area_id").references(() => areas.id, { onDelete: "cascade" }),
  areaIds: uuid("area_ids").array().notNull().default(sql`'{}'::uuid[]`),
  roles: userRoleEnum("roles").array().notNull().default(sql`'{}'::user_role[]`),
  pinned: boolean("pinned").notNull().default(false),
  /** Enlaces adjuntos (Drive, Docs, Sheets…) */
  links: jsonb("links").$type<{ url: string; title: string }[]>().notNull().default(sql`'[]'::jsonb`),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** "Me gusta" en comunicados: una fila por persona y comunicado */
export const announcementReactions = pgTable(
  "announcement_reactions",
  {
    announcementId: uuid("announcement_id")
      .notNull()
      .references(() => announcements.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.announcementId, t.userId] })]
);

/** Comentarios en comunicados (content: HTML con formato, limpiado al guardar) */
export const announcementComments = pgTable(
  "announcement_comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    announcementId: uuid("announcement_id")
      .notNull()
      .references(() => announcements.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    content: text("content").notNull(),
    /** Respuesta: comentario principal del hilo (null = comentario principal) */
    parentId: uuid("parent_id").references((): AnyPgColumn => announcementComments.id, { onDelete: "cascade" }),
    /** Comentario al que responde directamente (puede ser otra respuesta del hilo) */
    replyToId: uuid("reply_to_id").references((): AnyPgColumn => announcementComments.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    /** Última edición (null = nunca se editó) */
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (t) => [index("announcement_comments_ann_idx").on(t.announcementId, t.createdAt)]
);

/** Encuesta de un comunicado (una por comunicado) */
export const announcementPolls = pgTable("announcement_polls", {
  id: uuid("id").primaryKey().defaultRandom(),
  announcementId: uuid("announcement_id")
    .notNull()
    .unique()
    .references(() => announcements.id, { onDelete: "cascade" }),
  question: text("question").notNull(),
  /** Se pueden elegir varias opciones */
  multiple: boolean("multiple").notNull().default(false),
  /** No se muestra quién votó qué */
  anonymous: boolean("anonymous").notNull().default(false),
  closed: boolean("closed").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const announcementPollOptions = pgTable(
  "announcement_poll_options",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    pollId: uuid("poll_id")
      .notNull()
      .references(() => announcementPolls.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => [index("announcement_poll_options_poll_idx").on(t.pollId)]
);

export const announcementPollVotes = pgTable(
  "announcement_poll_votes",
  {
    pollId: uuid("poll_id")
      .notNull()
      .references(() => announcementPolls.id, { onDelete: "cascade" }),
    optionId: uuid("option_id")
      .notNull()
      .references(() => announcementPollOptions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.optionId, t.userId] }), index("announcement_poll_votes_poll_idx").on(t.pollId, t.userId)]
);

/**
 * Solicitudes entre áreas (apoyo, difusión, colaboración) y
 * propuestas enviadas a Presidencia / Vicepresidencia para aprobación.
 * Destino: una o varias áreas (toAreaIds → sus líderes y sublíderes) y/o roles de la directiva
 * (toRoles: presidencia / vicepresidencia / chief_of_staff), o una persona (toUserId).
 * toAreaId y toRole son los campos antiguos (un solo destino); se siguen leyendo.
 */
export const requests = pgTable(
  "requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    description: text("description"),
    type: requestTypeEnum("type").notNull(),
    status: requestStatusEnum("status").notNull().default("pendiente"),
    fromAreaId: uuid("from_area_id").references(() => areas.id, { onDelete: "set null" }),
    toAreaId: uuid("to_area_id").references(() => areas.id, { onDelete: "set null" }),
    toRole: userRoleEnum("to_role"),
    toAreaIds: uuid("to_area_ids").array().notNull().default(sql`'{}'::uuid[]`),
    toRoles: userRoleEnum("to_roles").array().notNull().default(sql`'{}'::user_role[]`),
    /** Solicitud a una persona (voluntaria, líder o sublíder) */
    toUserId: uuid("to_user_id").references(() => users.id, { onDelete: "set null" }),
    /**
     * ¿A las áreas destino también les llega a sus sublíderes? (false = solo al líder).
     * Directiva Superior envía por defecto solo al líder; el resto, a líder y sublíder.
     */
    includeSublider: boolean("include_sublider").notNull().default(true),
    dueDate: date("due_date"),
    createdBy: uuid("created_by").references(() => users.id),
    decidedBy: uuid("decided_by").references(() => users.id),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decisionNote: text("decision_note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("requests_to_area_idx").on(t.toAreaId),
    index("requests_from_area_idx").on(t.fromAreaId),
    index("requests_to_user_idx").on(t.toUserId),
  ]
);

/** Seguimiento de la solicitud: comentarios y cambios de estado */
export const requestComments = pgTable("request_comments", {
  id: uuid("id").primaryKey().defaultRandom(),
  requestId: uuid("request_id")
    .notNull()
    .references(() => requests.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id),
  content: text("content"),
  statusChange: requestStatusEnum("status_change"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(), // task_assigned | announcement | event_updated | request | reminder | task_overdue ...
    title: text("title").notNull(),
    body: text("body"),
    link: text("link"),
    /** Evita duplicados en alertas automáticas (recordatorios, vencidas) */
    dedupeKey: text("dedupe_key").unique(),
    readAt: timestamp("read_at", { withTimezone: true }),
    /** Cuándo se envió el correo (null = pendiente) */
    emailedAt: timestamp("emailed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notifications_user_idx").on(t.userId, t.createdAt)]
);

/** Historial de actividades y modificaciones */
export const activityLog = pgTable(
  "activity_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(), // created | updated | deleted | status | commented | ...
    entityType: text("entity_type").notNull(), // task | event | announcement | request | user | area | calendar
    entityId: uuid("entity_id"),
    summary: text("summary").notNull(),
    areaId: uuid("area_id").references(() => areas.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("activity_created_idx").on(t.createdAt), index("activity_entity_idx").on(t.entityType, t.entityId)]
);

export const announcementsRelations = relations(announcements, ({ one }) => ({
  area: one(areas, { fields: [announcements.areaId], references: [areas.id] }),
  author: one(users, { fields: [announcements.createdBy], references: [users.id] }),
}));

export const requestsRelations = relations(requests, ({ many }) => ({
  comments: many(requestComments),
}));

export const requestCommentsRelations = relations(requestComments, ({ one }) => ({
  request: one(requests, { fields: [requestComments.requestId], references: [requests.id] }),
  user: one(users, { fields: [requestComments.userId], references: [users.id] }),
}));
