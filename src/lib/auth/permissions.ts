import type { UserRole } from "@/types";

/* ───────────── Roles ───────────── */

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Administrador",
  presidencia: "Presidencia",
  vicepresidencia: "Vicepresidencia",
  chief_of_staff: "Chief of Staff",
  lider: "Líder",
  sublider: "Sublíder",
  miembro: "Miembro",
};

/** Roles que el admin puede asignar desde la interfaz */
export const ASSIGNABLE_ROLES: UserRole[] = [
  "admin",
  "presidencia",
  "vicepresidencia",
  "chief_of_staff",
  "lider",
  "sublider",
  "miembro",
];

/** Roles que siempre van ligados a un área */
export const AREA_ROLES: UserRole[] = ["lider", "sublider", "miembro"];

const DIRECTIVA: UserRole[] = ["admin", "presidencia", "vicepresidencia", "chief_of_staff"];

/* ───────────── Permisos personalizables ───────────── */

export const CAPABILITIES = [
  { key: "manage_users", label: "Administrar usuarios, áreas y calendarios" },
  { key: "manage_all_events", label: "Editar eventos de todas las áreas" },
  { key: "manage_all_tasks", label: "Crear y ver tareas de todas las áreas" },
  { key: "announce", label: "Publicar comunicados" },
  { key: "approve", label: "Aprobar propuestas y solicitudes" },
  { key: "reports", label: "Ver reportes" },
  { key: "view_all_activity", label: "Ver todo el historial" },
  { key: "seguimiento", label: "Acceso a Seguimiento / Bitácora" },
] as const;

export type Capability = (typeof CAPABILITIES)[number]["key"];

const ROLE_CAPS: Record<UserRole, Capability[]> = {
  admin: CAPABILITIES.map((c) => c.key),
  presidencia: ["manage_all_events", "manage_all_tasks", "announce", "approve", "reports", "view_all_activity", "seguimiento"],
  vicepresidencia: ["manage_all_events", "manage_all_tasks", "announce", "approve", "reports", "view_all_activity", "seguimiento"],
  // Chief of Staff tiene el mismo nivel que Vicepresidencia (también aprueba)
  chief_of_staff: ["manage_all_events", "manage_all_tasks", "announce", "approve", "reports", "view_all_activity", "seguimiento"],
  lider: ["announce", "reports", "seguimiento"],
  // El sublíder tiene el mismo nivel que el líder
  sublider: ["announce", "reports", "seguimiento"],
  miembro: [],
};

export function defaultCapsFor(roles: UserRole[]): Set<Capability> {
  const s = new Set<Capability>();
  roles.forEach((r) => ROLE_CAPS[r]?.forEach((c) => s.add(c)));
  return s;
}

/* ───────────── Usuario en sesión ───────────── */

export type SessionUser = {
  id: string;
  email: string;
  fullName: string;
  title: string | null;
  avatarUrl: string | null;
  roles: { role: UserRole; areaId: string | null }[];
  /** Áreas a las que pertenece (cualquier rol) */
  areaIds: string[];
  /** Áreas donde es líder o sublíder */
  leadAreaIds: string[];
  caps: Capability[];
  isAdmin: boolean;
  /** Admin, Presidencia, Vicepresidencia (y Chief of Staff) */
  isDirectiva: boolean;
  /** Entró con una contraseña temporal del admin: debe cambiarla */
  mustChangePassword?: boolean;
};

export function buildSessionUser(
  u: {
    id: string;
    email: string;
    fullName: string;
    title: string | null;
    avatarUrl: string | null;
    mustChangePassword?: boolean;
  },
  roles: { role: UserRole; areaId: string | null }[],
  overrides: { action: string; granted: boolean }[]
): SessionUser {
  const roleNames = roles.map((r) => r.role);
  const caps = defaultCapsFor(roleNames);
  for (const o of overrides) {
    if (!CAPABILITIES.some((c) => c.key === o.action)) continue;
    if (o.granted) caps.add(o.action as Capability);
    else caps.delete(o.action as Capability);
  }
  const isAdmin = roleNames.includes("admin");
  return {
    ...u,
    roles,
    areaIds: [...new Set(roles.map((r) => r.areaId).filter((x): x is string => !!x))],
    leadAreaIds: [
      ...new Set(
        roles
          .filter((r) => (r.role === "lider" || r.role === "sublider") && r.areaId)
          .map((r) => r.areaId as string)
      ),
    ],
    caps: [...caps],
    isAdmin,
    isDirectiva: roleNames.some((r) => DIRECTIVA.includes(r)),
  };
}

export function can(user: SessionUser, cap: Capability) {
  return user.isAdmin || user.caps.includes(cap);
}

/**
 * Solo miembro (voluntaria): no es líder, sublíder ni directiva y no tiene permisos globales.
 * Ve únicamente su propio calendario, sus tareas y sus solicitudes.
 */
export function isOnlyMember(user: SessionUser) {
  return (
    !user.isAdmin &&
    !user.isDirectiva &&
    user.leadAreaIds.length === 0 &&
    !can(user, "manage_all_events") &&
    !can(user, "manage_all_tasks") &&
    !can(user, "approve")
  );
}

export function hasRole(user: SessionUser, role: UserRole) {
  return user.roles.some((r) => r.role === role);
}

/** Bitácora mensual (PDF): solo Presidencia, Vicepresidencia y Chief of Staff (y el admin) */
export const MONTHLY_REPORT_ROLES: UserRole[] = ["presidencia", "vicepresidencia", "chief_of_staff"];

export function canSeeMonthlyReport(user: SessionUser) {
  return user.isAdmin || user.roles.some((r) => MONTHLY_REPORT_ROLES.includes(r.role));
}

/** Crear / editar subáreas y asignar voluntarias: líderes y sublíderes del área, y la directiva */
export function canManageSubareas(user: SessionUser, areaId: string) {
  return user.isAdmin || user.isDirectiva || user.leadAreaIds.includes(areaId);
}

/* ───────────── Calendarios ───────────── */

export type AccessLevel = "none" | "ver" | "editar" | "administrar";
const LEVEL_RANK: Record<AccessLevel, number> = { none: 0, ver: 1, editar: 2, administrar: 3 };
export const atLeast = (l: AccessLevel, min: AccessLevel) => LEVEL_RANK[l] >= LEVEL_RANK[min];
const maxLevel = (a: AccessLevel, b: AccessLevel) => (LEVEL_RANK[a] >= LEVEL_RANK[b] ? a : b);

export type CalendarLike = {
  id: string;
  type: "general" | "area" | "private";
  areaId: string | null;
  ownerId: string | null;
};
export type CalendarAccessRow = {
  calendarId: string;
  userId: string | null;
  role: UserRole | null;
  level: "ver" | "editar" | "administrar";
};

export function calendarLevel(user: SessionUser, cal: CalendarLike, access: CalendarAccessRow[]): AccessLevel {
  if (user.isAdmin) return "administrar";
  let level: AccessLevel = "none";
  if (cal.type === "general") {
    level = can(user, "manage_all_events") ? "editar" : "ver";
  } else if (cal.type === "area") {
    // Calendario de otra área: solo la directiva (o quien edita todos los eventos) lo ve.
    // Líderes, sublíderes y voluntarias solo ven el de sus áreas (y los eventos donde los agregaron).
    const ownArea = !!cal.areaId && user.areaIds.includes(cal.areaId);
    if (!ownArea && !user.isDirectiva && !can(user, "manage_all_events")) level = "none";
    else
      level =
        can(user, "manage_all_events") || (cal.areaId && user.leadAreaIds.includes(cal.areaId)) ? "editar" : "ver";
  } else if (cal.ownerId === user.id) {
    level = "administrar";
  }
  const roleNames = user.roles.map((r) => r.role);
  for (const a of access) {
    if (a.calendarId !== cal.id) continue;
    if (a.userId === user.id || (a.role && roleNames.includes(a.role))) level = maxLevel(level, a.level);
  }
  return level;
}

/* ───────────── Eventos ───────────── */

export type EventVisibility = "publico" | "area" | "lideres" | "privado";

export function canViewEvent(
  user: SessionUser,
  ev: { visibility: EventVisibility; createdBy: string | null },
  level: AccessLevel,
  areaIds: string[],
  participantIds: string[]
) {
  const involved = ev.createdBy === user.id || participantIds.includes(user.id);
  if (involved) return true;
  if (level === "none") return false;
  if (ev.visibility === "privado") return atLeast(level, "editar") || involved;
  if (ev.visibility === "lideres")
    return user.isDirectiva || user.leadAreaIds.length > 0 || atLeast(level, "editar") || involved;
  if (ev.visibility === "area")
    return user.isDirectiva || atLeast(level, "editar") || involved || areaIds.some((a) => user.areaIds.includes(a));
  return true;
}

export function canEditEvent(user: SessionUser, ev: { createdBy: string | null }, level: AccessLevel) {
  return atLeast(level, "editar") || (ev.createdBy === user.id && level !== "none");
}

/* ───────────── Tareas ───────────── */

type TaskLike = { isPrivate: boolean; areaId: string | null; createdBy: string | null };

/**
 * ¿Le asignaron esta tarea (y no la creó)? Entonces solo trabaja en ella: cambia el estado (al terminar va a
 * revisión), comenta, sube archivos y agrega subtareas. No la edita, no la reasigna, no la elimina ni la duplica,
 * aunque sea líder del área o de la directiva.
 * (Tareas antiguas sin creador registrado: el líder del área conserva el control.)
 */
export function isAssignedOnly(user: SessionUser, t: TaskLike, assigneeIds: string[]) {
  return !!t.createdBy && t.createdBy !== user.id && assigneeIds.includes(user.id);
}

/**
 * Editar una tarea (título, detalle, fechas, personas, estado final): quien la creó y los líderes y sublíderes
 * de su área que no estén asignados a ella. La directiva y el admin no editan tareas ajenas: solo pueden
 * borrarlas (ver canDeleteTask). Las personas asignadas solo trabajan en ella (ver canWorkOnTask).
 */
export function canManageTask(user: SessionUser, t: TaskLike, assigneeIds: string[] = []) {
  if (t.createdBy === user.id) return true;
  if (isAssignedOnly(user, t, assigneeIds)) return false;
  return !!t.areaId && user.leadAreaIds.includes(t.areaId);
}

/**
 * Cerrar una tarea (completarla / aprobarla / reabrirla) sin pasar por revisión: quien puede editarla.
 * Si a ti te la asignaron, al terminarla va a "En revisión" y la aprueba quien te la dio.
 */
export function canCloseTask(user: SessionUser, t: TaskLike, assigneeIds: string[]) {
  return canManageTask(user, t, assigneeIds);
}

/** Borrar una tarea: quien puede editarla, o la directiva / admin (nunca la persona a la que se le asignó) */
export function canDeleteTask(user: SessionUser, t: TaskLike, assigneeIds: string[] = []) {
  if (isAssignedOnly(user, t, assigneeIds)) return false;
  return canManageTask(user, t, assigneeIds) || user.isDirectiva || user.isAdmin;
}

/**
 * Ver una tarea:
 *  - Presidencia, Vicepresidencia y Chief of Staff (y el admin): todas.
 *  - Líderes y sublíderes: las de su área.
 *  - Todos: las que crearon o tienen asignadas.
 * Nadie más ve tareas ni pendientes de otras áreas.
 */
export function canViewTask(user: SessionUser, t: TaskLike, assigneeIds: string[]) {
  if (assigneeIds.includes(user.id) || t.createdBy === user.id) return true;
  if (seesAllAreas(user)) return true;
  return !!t.areaId && user.leadAreaIds.includes(t.areaId);
}

/* ───────────── Áreas ───────────── */

/** Integrante de Directiva Superior: Presidencia, Vicepresidencia o Chief of Staff */
export function isDirectivaSuperior(user: SessionUser) {
  return user.roles.some((r) => r.role === "presidencia" || r.role === "vicepresidencia" || r.role === "chief_of_staff");
}

/** Destinatarios extra de comunicados que solo puede elegir Directiva Superior: líderes y sublíderes de todas las áreas */
export const LEADER_AUDIENCE_ROLES: UserRole[] = ["lider", "sublider"];

/** Directiva Superior (área reservada): solo la ven Presidencia, Vicepresidencia, Chief of Staff y el admin */
export function seesRestrictedArea(user: SessionUser) {
  return user.isAdmin || user.roles.some((r) => r.role === "presidencia" || r.role === "vicepresidencia" || r.role === "chief_of_staff");
}

/** Presidencia, Vicepresidencia y Chief of Staff (y el admin): ven el detalle de todas las áreas */
export function seesAllAreas(user: SessionUser) {
  return user.isDirectiva || can(user, "manage_all_tasks");
}

/** Detalle completo de un área (tareas, pendientes, actividad): directiva o sus líderes y sublíderes */
export function canSeeAreaDetail(user: SessionUser, areaId: string) {
  return seesAllAreas(user) || user.leadAreaIds.includes(areaId);
}

/**
 * Resumen de un área (estado semanal, equipo, próximos eventos, sin tareas):
 * líderes y sublíderes ven el de cualquier área; las voluntarias, solo el de la suya.
 */
export function canSeeAreaSummary(user: SessionUser, areaId: string) {
  return canSeeAreaDetail(user, areaId) || user.leadAreaIds.length > 0 || user.areaIds.includes(areaId);
}

/** Puede cambiar estado, comentar, adjuntar y gestionar subtareas */
export function canWorkOnTask(user: SessionUser, t: TaskLike, assigneeIds: string[]) {
  return canManageTask(user, t) || assigneeIds.includes(user.id);
}

/** ¿Puede crear tareas para esta área? (null = tarea sin área / personal) */
export function canCreateTaskIn(user: SessionUser, areaId: string | null) {
  if (!areaId) return true;
  return can(user, "manage_all_tasks") || user.areaIds.includes(areaId);
}

/* ───────────── Solicitudes ───────────── */

type RequestLike = {
  createdBy: string | null;
  fromAreaId: string | null;
  /** Destino antiguo (un solo área o rol) */
  toAreaId?: string | null;
  toRole?: UserRole | null;
  toAreaIds?: string[] | null;
  toRoles?: UserRole[] | null;
  /** Solicitud dirigida a una persona */
  toUserId?: string | null;
  /** false = a las áreas destino solo les llega a su líder (no al sublíder) */
  includeSublider?: boolean | null;
};

/** ¿Es destinataria de la solicitud como líder (o sublíder, si se incluyó) de alguna de las áreas destino? */
function leadsRequestArea(user: SessionUser, r: RequestLike, areaIds: string[]) {
  const withSub = r.includeSublider !== false;
  return user.roles.some(
    (x) => !!x.areaId && areaIds.includes(x.areaId) && (x.role === "lider" || (withSub && x.role === "sublider"))
  );
}

/**
 * Estados que puede elegir quien envió la solicitud (además de los que tenga como destinataria).
 * Aprobar o rechazar una propuesta lo decide siempre quien la recibe.
 */
export function creatorStatusOptions(type: string) {
  return type === "aprobacion"
    ? (["pendiente", "en_proceso", "cancelada"] as const)
    : (["pendiente", "en_proceso", "completada", "cancelada"] as const);
}

const uniq = <T,>(xs: T[]) => [...new Set(xs)];

/** Áreas y roles de la directiva a los que va una solicitud (junta el formato antiguo y el nuevo) */
export function requestDestinations(r: RequestLike) {
  return {
    areaIds: uniq([...(r.toAreaIds ?? []), ...(r.toAreaId ? [r.toAreaId] : [])]),
    roles: uniq([...(r.toRoles ?? []), ...(r.toRole ? [r.toRole] : [])]),
  };
}

/** Roles de la directiva a los que líderes y sublíderes pueden enviar solicitudes */
export const REQUEST_ROLES: UserRole[] = ["presidencia", "vicepresidencia", "chief_of_staff"];

/** Áreas donde la persona es voluntaria (rol miembro) */
export function memberAreaIds(user: SessionUser) {
  return [...new Set(user.roles.filter((r) => r.role === "miembro" && r.areaId).map((r) => r.areaId as string))];
}

/**
 * A quién puede dirigir una solicitud (sin contar las personas, que dependen de quién está en cada área):
 *  - Voluntarias: a los líderes y sublíderes de su área, o a una persona de su área.
 *  - Líderes y sublíderes: a otras áreas (llega a sus líderes y sublíderes), a Presidencia, Vicepresidencia
 *    o Chief of Staff, o a una voluntaria de su propia área.
 *  - Presidencia, Vicepresidencia y Chief of Staff: solo a áreas (llega a líderes y sublíderes).
 *  - Admin: a todo.
 * Las solicitudes a un área NUNCA llegan a sus voluntarias.
 */
export function requestScope(user: SessionUser, allAreaIds: string[]) {
  if (user.isAdmin) return { areaIds: allAreaIds, roles: REQUEST_ROLES, peopleAreaIds: allAreaIds };
  const areaIds = new Set<string>();
  const roles = new Set<UserRole>();
  const peopleAreaIds = new Set<string>();
  if (user.roles.some((r) => REQUEST_ROLES.includes(r.role))) allAreaIds.forEach((a) => areaIds.add(a));
  if (user.leadAreaIds.length) {
    allAreaIds.filter((a) => !user.leadAreaIds.includes(a)).forEach((a) => areaIds.add(a));
    REQUEST_ROLES.forEach((r) => roles.add(r));
    user.leadAreaIds.forEach((a) => peopleAreaIds.add(a));
  }
  for (const a of memberAreaIds(user)) {
    if (user.leadAreaIds.includes(a)) continue;
    areaIds.add(a);
    peopleAreaIds.add(a);
  }
  return { areaIds: [...areaIds], roles: [...roles], peopleAreaIds: [...peopleAreaIds] };
}

/**
 * Personas a las que puede escribir dentro de un área:
 * líder o sublíder del área → solo a sus voluntarias; voluntaria → a cualquiera de su área.
 */
export function canRequestToPerson(
  user: SessionUser,
  areaId: string,
  target: { id: string; roles: { role: UserRole; areaId: string | null }[] }
) {
  if (target.id === user.id) return false;
  const inArea = target.roles.filter((r) => r.areaId === areaId).map((r) => r.role);
  if (inArea.length === 0) return false;
  if (user.isAdmin) return true;
  if (user.leadAreaIds.includes(areaId)) return inArea.includes("miembro") && !inArea.some((r) => r === "lider" || r === "sublider");
  return memberAreaIds(user).includes(areaId);
}

export function canViewRequest(user: SessionUser, r: RequestLike) {
  // Una voluntaria solo ve las que envió o las que van dirigidas a ella; las de un área no le llegan
  const dest = requestDestinations(r);
  return (
    user.isDirectiva ||
    can(user, "approve") ||
    r.createdBy === user.id ||
    (!!r.toUserId && r.toUserId === user.id) ||
    (!!r.fromAreaId && user.leadAreaIds.includes(r.fromAreaId)) ||
    leadsRequestArea(user, r, dest.areaIds) ||
    dest.roles.some((role) => hasRole(user, role))
  );
}

/** Editar una solicitud (título, detalle, fecha, destinatarios): solo quien la envió */
export function canEditRequest(user: SessionUser, r: RequestLike) {
  return !!r.createdBy && r.createdBy === user.id;
}

/** ¿Puede responder / cambiar el estado de la solicitud? */
export function canRespondRequest(user: SessionUser, r: RequestLike) {
  if (user.isAdmin) return true;
  if (r.toUserId) return r.toUserId === user.id;
  // Cualquiera de los destinatarios puede responder. A un área: su líder (y su sublíder, si se incluyó)
  const dest = requestDestinations(r);
  return dest.roles.some((role) => hasRole(user, role)) || leadsRequestArea(user, r, dest.areaIds);
}

/* ───────────── Comunicados ───────────── */

type AnnouncementLike = {
  /** Antiguo: un solo área */
  areaId?: string | null;
  areaIds?: string[] | null;
  roles?: UserRole[] | null;
  createdBy?: string | null;
};

/** Destinatarios de un comunicado. Sin áreas ni roles → toda la organización */
export function announcementAudience(a: AnnouncementLike) {
  const areaIds = uniq([...(a.areaIds ?? []), ...(a.areaId ? [a.areaId] : [])]);
  const roles = uniq(a.roles ?? []);
  return { areaIds, roles, orgWide: areaIds.length === 0 && roles.length === 0 };
}

export function canViewAnnouncement(user: SessionUser, a: AnnouncementLike) {
  const aud = announcementAudience(a);
  return (
    aud.orgWide ||
    user.isDirectiva ||
    (!!a.createdBy && a.createdBy === user.id) ||
    aud.areaIds.some((x) => user.areaIds.includes(x)) ||
    aud.roles.some((role) => hasRole(user, role))
  );
}

/**
 * Regla general: nadie edita lo que no escribió (ni el admin ni la directiva).
 * Editar un comunicado (texto y destinatarios): solo quien lo publicó.
 */
export function canEditAnnouncement(user: SessionUser, a: AnnouncementLike) {
  return !!a.createdBy && a.createdBy === user.id;
}

/** Borrar un comunicado: quien lo publicó, o el admin */
export function canDeleteAnnouncement(user: SessionUser, a: AnnouncementLike) {
  return canEditAnnouncement(user, a) || user.isAdmin;
}

/** Fijar comunicados arriba: admin, Presidencia, Vicepresidencia y Chief of Staff */
export function canPinAnnouncements(user: SessionUser) {
  return user.isDirectiva || user.isAdmin;
}

/** Cambiar a quién va un comunicado: solo quien lo publicó */
export function canChangeAnnouncementAudience(user: SessionUser, a: AnnouncementLike) {
  return canEditAnnouncement(user, a);
}
