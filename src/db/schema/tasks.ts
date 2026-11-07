import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  timestamp,
  date,
  primaryKey,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { taskStatusEnum, taskPriorityEnum } from "./enums";
import { areas } from "./areas";
import { users } from "./users";
import { events } from "./calendars";
import { bitacoraEntries } from "./seguimiento";
import { subareas } from "./subareas";

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    description: text("description"),
    status: taskStatusEnum("status").notNull().default("pendiente"),
    priority: taskPriorityEnum("priority").notNull().default("media"),
    dueDate: date("due_date"),
    areaId: uuid("area_id").references(() => areas.id),
    /** Subárea del área (opcional) */
    subareaId: uuid("subarea_id").references(() => subareas.id, { onDelete: "set null" }),
    parentTaskId: uuid("parent_task_id"),
    /** Tarea privada: solo la ven quien la creó, sus asignados y la directiva */
    isPrivate: boolean("is_private").notNull().default(false),
    createdBy: uuid("created_by").references(() => users.id),
    /** Columna antigua (una sola persona). Se usa task_assignees en su lugar. */
    assignedTo: uuid("assigned_to").references(() => users.id),
    relatedEventId: uuid("related_event_id").references(() => events.id, {
      onDelete: "set null",
    }),
    relatedBitacoraId: uuid("related_bitacora_id").references(() => bitacoraEntries.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [index("tasks_parent_idx").on(t.parentTaskId), index("tasks_area_idx").on(t.areaId)]
);

/** Varias personas pueden estar asignadas a una tarea */
export const taskAssignees = pgTable(
  "task_assignees",
  {
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    assignedAt: timestamp("assigned_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.taskId, t.userId] })]
);

export const taskComments = pgTable("task_comments", {
  id: uuid("id").primaryKey().defaultRandom(),
  taskId: uuid("task_id")
    .notNull()
    .references(() => tasks.id, { onDelete: "cascade" }),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  content: text("content").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Archivos adjuntos (tareas, eventos, comunicados, solicitudes).
 * El contenido va en file_blobs para no cargarlo al listar.
 */
export const attachments = pgTable(
  "attachments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    entityType: text("entity_type").notNull(), // 'task' | 'event' | 'announcement' | 'request'
    entityId: uuid("entity_id").notNull(),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    size: integer("size").notNull(),
    uploadedBy: uuid("uploaded_by").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("attachments_entity_idx").on(t.entityType, t.entityId)]
);

export const fileBlobs = pgTable("file_blobs", {
  attachmentId: uuid("attachment_id")
    .primaryKey()
    .references(() => attachments.id, { onDelete: "cascade" }),
  /** Contenido en base64 */
  data: text("data").notNull(),
});

export const tasksRelations = relations(tasks, ({ one, many }) => ({
  area: one(areas, { fields: [tasks.areaId], references: [areas.id] }),
  createdByUser: one(users, {
    fields: [tasks.createdBy],
    references: [users.id],
    relationName: "taskCreator",
  }),
  assignedToUser: one(users, {
    fields: [tasks.assignedTo],
    references: [users.id],
    relationName: "taskAssignee",
  }),
  parentTask: one(tasks, {
    fields: [tasks.parentTaskId],
    references: [tasks.id],
    relationName: "subTasks",
  }),
  comments: many(taskComments),
  assignees: many(taskAssignees),
}));

export const taskAssigneesRelations = relations(taskAssignees, ({ one }) => ({
  task: one(tasks, { fields: [taskAssignees.taskId], references: [tasks.id] }),
  user: one(users, { fields: [taskAssignees.userId], references: [users.id] }),
}));

export const taskCommentsRelations = relations(taskComments, ({ one }) => ({
  task: one(tasks, { fields: [taskComments.taskId], references: [tasks.id] }),
  user: one(users, { fields: [taskComments.userId], references: [users.id] }),
}));
