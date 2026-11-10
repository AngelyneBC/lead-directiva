/** Etiquetas y estilos compartidos (seguro para cliente y servidor) */

export const TASK_STATUS = {
  pendiente: { label: "Pendiente", cls: "bg-zinc-100 text-zinc-700", dot: "#a1a1aa" },
  en_proceso: { label: "En proceso", cls: "bg-blue-50 text-blue-700", dot: "#3b82f6" },
  en_revision: { label: "En revisión", cls: "bg-amber-50 text-amber-700", dot: "#f59e0b" },
  completado: { label: "Completado", cls: "bg-emerald-50 text-emerald-700", dot: "#10b981" },
  cancelado: { label: "Cancelado", cls: "bg-zinc-100 text-zinc-400 line-through", dot: "#d4d4d8" },
} as const;

export const BOARD_STATUSES = ["pendiente", "en_proceso", "en_revision", "completado"] as const;

export const TASK_PRIORITY = {
  urgente: { label: "Urgente", cls: "bg-red-50 text-red-700" },
  alta: { label: "Alta", cls: "bg-orange-50 text-orange-700" },
  media: { label: "Media", cls: "bg-zinc-100 text-zinc-600" },
  baja: { label: "Baja", cls: "bg-zinc-50 text-zinc-400" },
} as const;

export const REQUEST_TYPE = {
  apoyo: "Apoyo",
  difusion: "Difusión",
  colaboracion: "Colaboración",
  aprobacion: "Aprobación",
  otro: "Otro",
} as const;

export const REQUEST_STATUS = {
  pendiente: { label: "Pendiente", cls: "bg-zinc-100 text-zinc-700" },
  en_proceso: { label: "En proceso", cls: "bg-blue-50 text-blue-700" },
  aprobada: { label: "Aprobada", cls: "bg-emerald-50 text-emerald-700" },
  rechazada: { label: "Rechazada", cls: "bg-red-50 text-red-700" },
  completada: { label: "Completada", cls: "bg-emerald-50 text-emerald-700" },
  cancelada: { label: "Cancelada", cls: "bg-zinc-100 text-zinc-400" },
} as const;

export const ATTENDANCE = {
  presente: { label: "Presente", cls: "bg-emerald-50 text-emerald-700" },
  tarde: { label: "Tarde", cls: "bg-amber-50 text-amber-700" },
  ausente: { label: "Ausente", cls: "bg-red-50 text-red-700" },
  justificado: { label: "Justificado", cls: "bg-blue-50 text-blue-700" },
} as const;

export const VISIBILITY = {
  publico: { label: "Visible para todos", hint: "Aparece en el calendario general" },
  area: { label: "Solo áreas involucradas", hint: "Miembros, líderes y sublíderes de esas áreas, y la directiva" },
  lideres: { label: "Líderes y directiva", hint: "Líderes y sublíderes de todas las áreas, y la directiva" },
  privado: { label: "Privado", hint: "Solo responsables, participantes y editores del calendario" },
} as const;

export const REMINDER_OPTIONS = [
  { value: 15, label: "15 minutos antes" },
  { value: 60, label: "1 hora antes" },
  { value: 180, label: "3 horas antes" },
  { value: 1440, label: "1 día antes" },
  { value: 10080, label: "1 semana antes" },
] as const;

export function reminderLabel(min: number) {
  return REMINDER_OPTIONS.find((r) => r.value === min)?.label ?? `${min} min antes`;
}

export const ACCESS_LEVEL = {
  ver: "Ver",
  editar: "Editar",
  administrar: "Administrar",
} as const;

/* ───────────── Seguimiento / Bitácora ───────────── */

export const AREA_STATUS = {
  completado: { label: "Completado", cls: "bg-emerald-100 text-emerald-800 border-emerald-200", cell: "bg-emerald-500" },
  va_bien: { label: "Va bien", cls: "bg-green-100 text-green-800 border-green-200", cell: "bg-green-400" },
  con_dificultades: { label: "Con dificultades", cls: "bg-amber-100 text-amber-800 border-amber-200", cell: "bg-amber-400" },
  en_riesgo: { label: "En riesgo", cls: "bg-red-100 text-red-800 border-red-200", cell: "bg-red-500" },
  sin_novedades: { label: "Sin novedades", cls: "bg-zinc-100 text-zinc-600 border-zinc-200", cell: "bg-zinc-200" },
} as const;

export const NOVEDAD_TIPO = {
  avance: { label: "Avance", cls: "bg-blue-50 text-blue-700" },
  dificultad: { label: "Dificultad", cls: "bg-orange-50 text-orange-700" },
  pedido_de_apoyo: { label: "Pedido de apoyo", cls: "bg-purple-50 text-purple-700" },
  acuerdo: { label: "Acuerdo", cls: "bg-teal-50 text-teal-700" },
  otro: { label: "Otro", cls: "bg-zinc-50 text-zinc-600" },
} as const;

export const AGENDA_TIPO = {
  reunion: "Reunión",
  decision: "Decisión",
  seguimiento: "Seguimiento",
  gestion: "Gestión",
  otro: "Otro",
} as const;

export const AGENDA_ESTADO = {
  por_hacer: { label: "Por hacer", cls: "bg-zinc-100 text-zinc-700" },
  en_curso: { label: "En curso", cls: "bg-blue-100 text-blue-700" },
  hecho: { label: "Hecho", cls: "bg-emerald-100 text-emerald-700" },
  cancelado: { label: "Cancelado", cls: "bg-zinc-100 text-zinc-500 line-through" },
} as const;

/**
 * Antigüedad (en semanas) para limpiar notificaciones desde Administración.
 * El mínimo es 1 semana: pasado ese plazo, las alertas automáticas (vencidas, recordatorios) ya no se vuelven a crear.
 */
export const PURGE_WEEKS = [1, 2, 4, 8, 12] as const;
