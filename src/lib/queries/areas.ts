import { and, asc, eq, gte, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { calendars, events, eventAreas, tasks, userRoles, users } from "@/db/schema";
import { getAreaEvolution, getCurrentCycle } from "@/lib/queries/seguimiento";
import { cycleWeek, todayKey } from "@/lib/dates";
import type { AreaStatus } from "@/types";
import { emailColumns, readEmail } from "@/lib/auth/email-crypto";

export async function getAreaMembers(areaId?: string) {
  const rows = await db
    .select({
      userId: users.id,
      fullName: users.fullName,
      ...emailColumns,
      avatarUrl: users.avatarUrl,
      title: users.title,
      role: userRoles.role,
      areaId: userRoles.areaId,
    })
    .from(userRoles)
    .innerJoin(users, eq(users.id, userRoles.userId))
    .where(and(eq(users.isActive, true), areaId ? eq(userRoles.areaId, areaId) : sql`${userRoles.areaId} is not null`))
    .orderBy(sql`case ${userRoles.role} when 'lider' then 0 when 'sublider' then 1 else 2 end`, asc(users.fullName));
  return rows.map(({ emailEnc, emailPlain, ...m }) => ({ ...m, email: readEmail({ emailEnc, emailPlain }) }));
}

/** Slug del área reservada de la directiva */
export const DIRECTIVA_SLUG = "directiva";

/**
 * Integrantes de Directiva Superior: no tiene voluntarias, la forman quienes tienen rol de
 * Presidencia, Vicepresidencia o Chief of Staff (roles sin área).
 */
export async function getDirectivaMembers(areaId: string) {
  const rows = await db
    .select({
      userId: users.id,
      fullName: users.fullName,
      ...emailColumns,
      avatarUrl: users.avatarUrl,
      title: users.title,
      role: userRoles.role,
    })
    .from(userRoles)
    .innerJoin(users, eq(users.id, userRoles.userId))
    .where(and(eq(users.isActive, true), inArray(userRoles.role, ["presidencia", "vicepresidencia", "chief_of_staff"])))
    .orderBy(
      sql`case ${userRoles.role} when 'presidencia' then 0 when 'vicepresidencia' then 1 else 2 end`,
      asc(users.fullName)
    );
  return rows.map(({ emailEnc, emailPlain, ...m }) => ({ ...m, areaId, email: readEmail({ emailEnc, emailPlain }) }));
}

/** Integrantes de un área; en Directiva Superior, Presidencia, Vicepresidencia y Chief of Staff */
export async function getMembersOf(area: { id: string; slug: string }) {
  return area.slug === DIRECTIVA_SLUG ? getDirectivaMembers(area.id) : getAreaMembers(area.id);
}

/** Números por área: tareas abiertas / vencidas / completadas y eventos próximos (no privados) */
export async function getAreaStats(today: string) {
  const [taskRows, eventRows] = await Promise.all([
    db
      .select({
        areaId: tasks.areaId,
        open: sql<number>`count(*) filter (where ${tasks.status} not in ('completado','cancelado'))::int`,
        overdue: sql<number>`count(*) filter (where ${tasks.status} not in ('completado','cancelado') and ${tasks.dueDate} < ${today})::int`,
        done: sql<number>`count(*) filter (where ${tasks.status} = 'completado')::int`,
        /** En proceso / revisión y NO vencidas (para que los grupos no se solapen) */
        inProgress: sql<number>`count(*) filter (where ${tasks.status} in ('en_proceso','en_revision') and (${tasks.dueDate} is null or ${tasks.dueDate} >= ${today}))::int`,
        total: sql<number>`count(*) filter (where ${tasks.status} <> 'cancelado')::int`,
      })
      .from(tasks)
      .where(sql`${tasks.parentTaskId} is null and ${tasks.areaId} is not null`)
      .groupBy(tasks.areaId),
    db
      .select({
        areaId: sql<string>`coalesce(${eventAreas.areaId}, ${calendars.areaId})`,
        n: sql<number>`count(distinct ${events.id})::int`,
      })
      .from(events)
      .innerJoin(calendars, eq(calendars.id, events.calendarId))
      .leftJoin(eventAreas, eq(eventAreas.eventId, events.id))
      .where(and(gte(events.startAt, new Date()), sql`${calendars.type} <> 'private'`, eq(events.visibility, "publico")))
      .groupBy(sql`coalesce(${eventAreas.areaId}, ${calendars.areaId})`),
  ]);
  return { taskRows, eventRows };
}

/**
 * Estado semanal de cada área en el ciclo actual (lo que se registra en la Bitácora).
 * Es el "resumen" que ven quienes no pueden ver las tareas de un área.
 */
export async function getAreasWeekly() {
  const cycle = await getCurrentCycle();
  if (!cycle) return null;
  const rows = await getAreaEvolution(cycle.id);
  const currentWeek = Math.max(1, cycleWeek(todayKey(), cycle.startDate));
  const byArea = new Map<string, Map<number, AreaStatus>>();
  let maxWeek = currentWeek;
  for (const r of rows) {
    if (!byArea.has(r.areaId)) byArea.set(r.areaId, new Map());
    byArea.get(r.areaId)!.set(r.weekNumber, r.status);
    maxWeek = Math.max(maxWeek, r.weekNumber);
  }
  return {
    cycleName: cycle.name,
    currentWeek,
    weeks: Array.from({ length: Math.max(maxWeek, 8) }, (_, i) => i + 1),
    byArea,
  };
}

export type AreasWeekly = NonNullable<Awaited<ReturnType<typeof getAreasWeekly>>>;
