import { pgEnum } from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", [
  "admin",
  "presidencia",
  "vicepresidencia",
  "chief_of_staff",
  "lider",
  "sublider",
  "miembro",
]);

export const areaStatusEnum = pgEnum("area_status", [
  "completado",
  "va_bien",
  "con_dificultades",
  "en_riesgo",
  "sin_novedades",
]);

export const novedadTipoEnum = pgEnum("novedad_tipo", [
  "avance",
  "dificultad",
  "pedido_de_apoyo",
  "acuerdo",
  "otro",
]);

export const agendaTipoEnum = pgEnum("agenda_tipo", [
  "reunion",
  "decision",
  "seguimiento",
  "gestion",
  "otro",
]);

export const agendaEstadoEnum = pgEnum("agenda_estado", [
  "por_hacer",
  "en_curso",
  "hecho",
  "cancelado",
]);

export const taskStatusEnum = pgEnum("task_status", [
  "pendiente",
  "en_proceso",
  "en_revision",
  "completado",
  "cancelado",
]);

export const taskPriorityEnum = pgEnum("task_priority", [
  "baja",
  "media",
  "alta",
  "urgente",
]);

export const eventVisibilityEnum = pgEnum("event_visibility", [
  "publico",
  "area",
  "privado",
  "lideres",
]);

export const calendarTypeEnum = pgEnum("calendar_type", [
  "general",
  "area",
  "private",
]);

/** Nivel de acceso a un calendario (inspirado en Vikunja: read / write / admin) */
export const accessLevelEnum = pgEnum("access_level", ["ver", "editar", "administrar"]);

export const attendanceStatusEnum = pgEnum("attendance_status", [
  "presente",
  "tarde",
  "ausente",
  "justificado",
]);

export const requestTypeEnum = pgEnum("request_type", [
  "apoyo",
  "difusion",
  "colaboracion",
  "aprobacion",
  "otro",
]);

export const requestStatusEnum = pgEnum("request_status", [
  "pendiente",
  "en_proceso",
  "aprobada",
  "rechazada",
  "completada",
  "cancelada",
]);
