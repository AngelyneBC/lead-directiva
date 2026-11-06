import { asc, desc, eq, ilike, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { areas, requestComments, requests, users } from "@/db/schema";
import { canRespondRequest, canViewRequest, type SessionUser } from "@/lib/auth/permissions";

const fromArea = alias(areas, "from_area");
const toArea = alias(areas, "to_area");

const listSelect = {
  id: requests.id,
  title: requests.title,
  description: requests.description,
  type: requests.type,
  status: requests.status,
  fromAreaId: requests.fromAreaId,
  toAreaId: requests.toAreaId,
  toRole: requests.toRole,
  dueDate: requests.dueDate,
  createdBy: requests.createdBy,
  createdAt: requests.createdAt,
  updatedAt: requests.updatedAt,
  decidedAt: requests.decidedAt,
  decisionNote: requests.decisionNote,
  fromAreaName: fromArea.name,
  fromAreaColor: fromArea.color,
  toAreaName: toArea.name,
  toAreaColor: toArea.color,
  creatorName: users.fullName,
};

function baseQuery() {
  return db
    .select(listSelect)
    .from(requests)
    .leftJoin(fromArea, eq(fromArea.id, requests.fromAreaId))
    .leftJoin(toArea, eq(toArea.id, requests.toAreaId))
    .leftJoin(users, eq(users.id, requests.createdBy));
}

export type RequestItem = Awaited<ReturnType<typeof getVisibleRequests>>[number];

export async function getVisibleRequests(user: SessionUser, q?: string) {
  const rows = await (q
    ? baseQuery().where(or(ilike(requests.title, `%${q}%`), ilike(requests.description, `%${q}%`)))
    : baseQuery()
  )
    .orderBy(desc(requests.updatedAt))
    .limit(q ? 30 : 300);
  return rows
    .filter((r) => canViewRequest(user, r))
    .map((r) => ({ ...r, canRespond: canRespondRequest(user, r) }));
}

const OPEN = ["pendiente", "en_proceso"];

/** Solicitudes abiertas que el usuario debe atender */
export async function getRequestsToAttend(user: SessionUser) {
  const all = await getVisibleRequests(user);
  return all.filter((r) => r.canRespond && OPEN.includes(r.status) && r.createdBy !== user.id);
}

export async function getRequestDetail(user: SessionUser, id: string) {
  const [r] = await baseQuery().where(eq(requests.id, id)).limit(1);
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
  return { ...r, canRespond: canRespondRequest(user, r), timeline };
}

