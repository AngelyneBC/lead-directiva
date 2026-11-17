import { and, asc, desc, eq, ilike, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { areas, requestComments, requests, userRoles, users } from "@/db/schema";
import {
  canRequestToPerson,
  canRespondRequest,
  canViewRequest,
  requestDestinations,
  requestScope,
  type SessionUser,
} from "@/lib/auth/permissions";
import { getActiveAreas, getAreaLookup, recipientLabels, type Recipient } from "@/lib/queries/common";
import type { UserRole } from "@/types";

const fromArea = alias(areas, "from_area");
const toUser = alias(users, "to_user");

const listSelect = {
  id: requests.id,
  title: requests.title,
  description: requests.description,
  type: requests.type,
  status: requests.status,
  fromAreaId: requests.fromAreaId,
  toAreaId: requests.toAreaId,
  toRole: requests.toRole,
  toAreaIds: requests.toAreaIds,
  toRoles: requests.toRoles,
  toUserId: requests.toUserId,
  toUserName: toUser.fullName,
  includeSublider: requests.includeSublider,
  dueDate: requests.dueDate,
  createdBy: requests.createdBy,
  createdAt: requests.createdAt,
  updatedAt: requests.updatedAt,
  decidedAt: requests.decidedAt,
  decisionNote: requests.decisionNote,
  fromAreaName: fromArea.name,
  fromAreaColor: fromArea.color,
  creatorName: users.fullName,
};

function baseQuery() {
  return db
    .select(listSelect)
    .from(requests)
    .leftJoin(fromArea, eq(fromArea.id, requests.fromAreaId))
    .leftJoin(toUser, eq(toUser.id, requests.toUserId))
    .leftJoin(users, eq(users.id, requests.createdBy));
}

type Row = Awaited<ReturnType<typeof baseQuery>>[number];

/** Une el destino antiguo y el nuevo, y agrega las etiquetas de destinatarios */
function withDestinations(user: SessionUser, r: Row, lookup: Awaited<ReturnType<typeof getAreaLookup>>) {
  const dest = requestDestinations(r);
  const recipients: Recipient[] = r.toUserId
    ? [{ key: r.toUserId, name: r.toUserName ?? "Persona", color: null }]
    : recipientLabels(lookup, dest.areaIds, dest.roles);
  return {
    ...r,
    toAreaIds: dest.areaIds,
    toRoles: dest.roles,
    recipients,
    canRespond: canRespondRequest(user, r),
  };
}

export type RequestItem = Awaited<ReturnType<typeof getVisibleRequests>>[number];

export async function getVisibleRequests(user: SessionUser, q?: string) {
  const [rows, lookup] = await Promise.all([
    (q ? baseQuery().where(or(ilike(requests.title, `%${q}%`), ilike(requests.description, `%${q}%`))) : baseQuery())
      .orderBy(desc(requests.updatedAt))
      .limit(q ? 30 : 300),
    getAreaLookup(),
  ]);
  return rows.filter((r) => canViewRequest(user, r)).map((r) => withDestinations(user, r, lookup));
}

const OPEN = ["pendiente", "en_proceso"];

/** Solicitudes abiertas que el usuario debe atender */
export async function getRequestsToAttend(user: SessionUser) {
  const all = await getVisibleRequests(user);
  return all.filter((r) => r.canRespond && OPEN.includes(r.status) && r.createdBy !== user.id);
}

/**
 * Solicitudes estancadas (para la directiva): abiertas y sin movimiento hace más de 3 días, o con la fecha vencida.
 * `staleDays`: días sin movimiento; `overdue`: ya pasó su fecha.
 */
export async function getStalledRequests(user: SessionUser, today: string) {
  const limit = Date.now() - 3 * 86400000;
  const all = await getVisibleRequests(user);
  return all
    .filter((r) => OPEN.includes(r.status))
    .map((r) => ({
      ...r,
      staleDays: Math.floor((Date.now() - r.updatedAt.getTime()) / 86400000),
      overdue: !!r.dueDate && r.dueDate < today,
    }))
    .filter((r) => r.overdue || r.updatedAt.getTime() < limit)
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || b.staleDays - a.staleDays);
}

export async function getRequestDetail(user: SessionUser, id: string) {
  const [[r], lookup] = await Promise.all([baseQuery().where(eq(requests.id, id)).limit(1), getAreaLookup()]);
  if (!r || !canViewRequest(user, r)) return null;
  const timeline = await db
    .select({
      id: requestComments.id,
      content: requestComments.content,
      statusChange: requestComments.statusChange,
      createdAt: requestComments.createdAt,
      fullName: users.fullName,
      avatarUrl: users.avatarUrl,
    })
    .from(requestComments)
    .leftJoin(users, eq(users.id, requestComments.userId))
    .where(eq(requestComments.requestId, id))
    .orderBy(asc(requestComments.createdAt));
  return { ...withDestinations(user, r, lookup), timeline };
}


export type RequestTargets = {
  /** Áreas a las que puede escribir (llega a sus líderes y sublíderes) */
  areas: { id: string; name: string }[];
  /** Roles de la directiva */
  roles: UserRole[];
  /** Personas a las que puede escribir, por área */
  people: { areaId: string; areaName: string; people: { id: string; name: string; role: string }[] }[];
};

/** Destinos permitidos para una nueva solicitud (ver requestScope) */
export async function getRequestTargets(user: SessionUser): Promise<RequestTargets> {
  const allAreas = await getActiveAreas();
  const scope = requestScope(user, allAreas.map((a) => a.id));
  let people: RequestTargets["people"] = [];
  if (scope.peopleAreaIds.length) {
    const rows = await db
      .select({ id: users.id, name: users.fullName, role: userRoles.role, areaId: userRoles.areaId })
      .from(userRoles)
      .innerJoin(users, eq(users.id, userRoles.userId))
      .where(and(eq(users.isActive, true)))
      .orderBy(asc(users.fullName));
    const rolesOf = new Map<string, { role: UserRole; areaId: string | null }[]>();
    for (const r of rows) rolesOf.set(r.id, [...(rolesOf.get(r.id) ?? []), { role: r.role, areaId: r.areaId }]);
    const names = new Map(rows.map((r) => [r.id, r.name]));
    people = allAreas
      .filter((a) => scope.peopleAreaIds.includes(a.id))
      .map((a) => ({
        areaId: a.id,
        areaName: a.name,
        people: [...rolesOf.entries()]
          .filter(([id, roles]) => canRequestToPerson(user, a.id, { id, roles }))
          .map(([id, roles]) => {
            const inArea = roles.filter((r) => r.areaId === a.id).map((r) => r.role);
            const role = inArea.includes("lider") ? "Líder" : inArea.includes("sublider") ? "Sublíder" : "Voluntaria";
            return { id, name: names.get(id) ?? "—", role };
          }),
      }))
      .filter((g) => g.people.length > 0);
  }
  return {
    areas: allAreas.filter((a) => scope.areaIds.includes(a.id)).map((a) => ({ id: a.id, name: a.name })),
    roles: scope.roles,
    people,
  };
}
