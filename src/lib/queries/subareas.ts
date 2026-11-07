import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { subareaMembers, subareas, users } from "@/db/schema";

export type SubareaItem = Awaited<ReturnType<typeof getSubareas>>[number];

/** Subáreas de un área con sus integrantes (encargada primero) */
export async function getSubareas(areaId: string | string[]) {
  const ids = Array.isArray(areaId) ? areaId : [areaId];
  if (ids.length === 0) return [];
  const rows = await db
    .select()
    .from(subareas)
    .where(ids.length === 1 ? eq(subareas.areaId, ids[0]) : inArray(subareas.areaId, ids))
    .orderBy(asc(subareas.sortOrder), asc(subareas.createdAt));
  if (rows.length === 0) return [];
  const members = await db
    .select({
      subareaId: subareaMembers.subareaId,
      userId: users.id,
      fullName: users.fullName,
      avatarUrl: users.avatarUrl,
      isLead: subareaMembers.isLead,
    })
    .from(subareaMembers)
    .innerJoin(users, eq(users.id, subareaMembers.userId))
    .where(inArray(subareaMembers.subareaId, rows.map((r) => r.id)))
    .orderBy(asc(users.fullName));
  return rows.map((r) => {
    const m = members
      .filter((x) => x.subareaId === r.id)
      .sort((a, b) => Number(b.isLead) - Number(a.isLead));
    return { ...r, members: m, open: Math.max(0, (r.slots ?? 0) - m.length) };
  });
}

/** Versión liviana para formularios: subáreas con los ids de sus integrantes */
export async function getSubareaOptions(areaIds: string[]) {
  const subs = await getSubareas(areaIds);
  return subs.map((s) => ({ id: s.id, areaId: s.areaId, name: s.name, memberIds: s.members.map((m) => m.userId) }));
}

export type SubareaOption = Awaited<ReturnType<typeof getSubareaOptions>>[number];
