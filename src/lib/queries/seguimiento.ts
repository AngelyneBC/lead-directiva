import { seesRestrictedAreas } from "@/lib/queries/common";
import { db } from "@/db";
import {
  areas,
  bitacoraEntries,
  directiveAgenda,
  areaWeeklyStatus,
  cycles,
} from "@/db/schema";
import { eq, desc, and, asc, sql, or } from "drizzle-orm";

/** Obtiene el ciclo actual */
export async function getCurrentCycle() {
  const [cycle] = await db
    .select()
    .from(cycles)
    .where(eq(cycles.isCurrent, true))
    .limit(1);
  return cycle ?? null;
}

/** Todas las áreas activas ordenadas */
export async function getAreas() {
  const showRestricted = await seesRestrictedAreas();
  return db
    .select()
    .from(areas)
    .where(showRestricted ? eq(areas.isActive, true) : and(eq(areas.isActive, true), eq(areas.restricted, false)))
    .orderBy(asc(areas.sortOrder), asc(areas.name));
}

/** Estado actual de cada área en el ciclo (último registro con estado) */
export async function getCurrentAreaStatuses(cycleId: string) {
  // Usamos una subquery para obtener el último status por área
  const result = await db.execute(sql`
    SELECT DISTINCT ON (b.area_id)
      b.area_id,
      a.name AS area_name,
      a.color AS area_color,
      b.area_status,
      b.date,
      b.what_happened,
      b.next_step,
      b.tipo
    FROM bitacora_entries b
    JOIN areas a ON a.id = b.area_id
    WHERE b.area_status IS NOT NULL
      AND b.cycle_id = ${cycleId}
      AND a.is_active = true
    ORDER BY b.area_id, b.date DESC, b.created_at DESC
  `);
  return result.rows as {
    area_id: string;
    area_name: string;
    area_color: string;
    area_status: string;
    date: string;
    what_happened: string;
    next_step: string | null;
    tipo: string;
  }[];
}

/** Temas abiertos (dificultades y pedidos de apoyo no resueltos) */
/** Filtro: oculta Directiva Superior a quien no la puede ver */
async function visibleAreaCond() {
  return (await seesRestrictedAreas()) ? undefined : eq(areas.restricted, false);
}

export async function getOpenIssues() {
  const hide = await visibleAreaCond();
  return db
    .select({
      id: bitacoraEntries.id,
      date: bitacoraEntries.date,
      tipo: bitacoraEntries.tipo,
      whatHappened: bitacoraEntries.whatHappened,
      nextStep: bitacoraEntries.nextStep,
      areaId: bitacoraEntries.areaId,
      areaName: areas.name,
      areaColor: areas.color,
      createdAt: bitacoraEntries.createdAt,
    })
    .from(bitacoraEntries)
    .innerJoin(areas, eq(bitacoraEntries.areaId, areas.id))
    .where(
      and(
        or(
          eq(bitacoraEntries.tipo, "dificultad"),
          eq(bitacoraEntries.tipo, "pedido_de_apoyo")
        ),
        sql`coalesce(${bitacoraEntries.isResolved}, false) = false`,
        hide
      )
    )
    .orderBy(asc(bitacoraEntries.date));
}

/** Entradas de bitácora de una semana concreta */
export async function getBitacoraByWeek(cycleId: string, weekNumber: number) {
  const hide = await visibleAreaCond();
  return db
    .select({
      id: bitacoraEntries.id,
      date: bitacoraEntries.date,
      weekNumber: bitacoraEntries.weekNumber,
      tipo: bitacoraEntries.tipo,
      whatHappened: bitacoraEntries.whatHappened,
      nextStep: bitacoraEntries.nextStep,
      areaStatus: bitacoraEntries.areaStatus,
      isResolved: bitacoraEntries.isResolved,
      commentDirective: bitacoraEntries.commentDirective,
      areaId: bitacoraEntries.areaId,
      areaName: areas.name,
      areaColor: areas.color,
      createdBy: bitacoraEntries.createdBy,
      createdAt: bitacoraEntries.createdAt,
    })
    .from(bitacoraEntries)
    .innerJoin(areas, eq(bitacoraEntries.areaId, areas.id))
    .where(
      and(
        eq(bitacoraEntries.cycleId, cycleId),
        eq(bitacoraEntries.weekNumber, weekNumber),
        hide
      )
    )
    .orderBy(desc(bitacoraEntries.date), desc(bitacoraEntries.createdAt));
}

/** Últimas N entradas de bitácora (para vista general) */
export async function getRecentBitacora(limit = 30) {
  const hide = await visibleAreaCond();
  return db
    .select({
      id: bitacoraEntries.id,
      date: bitacoraEntries.date,
      weekNumber: bitacoraEntries.weekNumber,
      tipo: bitacoraEntries.tipo,
      whatHappened: bitacoraEntries.whatHappened,
      nextStep: bitacoraEntries.nextStep,
      areaStatus: bitacoraEntries.areaStatus,
      isResolved: bitacoraEntries.isResolved,
      areaId: bitacoraEntries.areaId,
      areaName: areas.name,
      areaColor: areas.color,
      createdAt: bitacoraEntries.createdAt,
    })
    .from(bitacoraEntries)
    .innerJoin(areas, eq(bitacoraEntries.areaId, areas.id))
    .where(hide)
    .orderBy(desc(bitacoraEntries.date), desc(bitacoraEntries.createdAt))
    .limit(limit);
}

/** Agenda de la directiva de una semana */
export async function getDirectiveAgendaByWeek(
  cycleId: string,
  weekNumber: number
) {
  return db
    .select({
      id: directiveAgenda.id,
      weekNumber: directiveAgenda.weekNumber,
      day: directiveAgenda.day,
      activity: directiveAgenda.activity,
      responsibleLabel: directiveAgenda.responsibleLabel,
      tipo: directiveAgenda.tipo,
      status: directiveAgenda.status,
      result: directiveAgenda.result,
      relatedAreaId: directiveAgenda.relatedAreaId,
      relatedAreaName: areas.name,
    })
    .from(directiveAgenda)
    .leftJoin(areas, eq(directiveAgenda.relatedAreaId, areas.id))
    .where(
      and(
        eq(directiveAgenda.cycleId, cycleId),
        eq(directiveAgenda.weekNumber, weekNumber)
      )
    )
    .orderBy(sql`${directiveAgenda.day} asc nulls last`, asc(directiveAgenda.createdAt));
}

/** Pendientes de semanas anteriores (no hechos ni cancelados) */
export async function getPendingDirectiveItems(
  cycleId: string,
  currentWeek: number
) {
  return db
    .select({
      id: directiveAgenda.id,
      weekNumber: directiveAgenda.weekNumber,
      day: directiveAgenda.day,
      activity: directiveAgenda.activity,
      responsibleLabel: directiveAgenda.responsibleLabel,
      tipo: directiveAgenda.tipo,
      status: directiveAgenda.status,
      relatedAreaName: areas.name,
    })
    .from(directiveAgenda)
    .leftJoin(areas, eq(directiveAgenda.relatedAreaId, areas.id))
    .where(
      and(
        eq(directiveAgenda.cycleId, cycleId),
        sql`${directiveAgenda.weekNumber} < ${currentWeek}`,
        or(
          eq(directiveAgenda.status, "por_hacer"),
          eq(directiveAgenda.status, "en_curso")
        )
      )
    )
    .orderBy(asc(directiveAgenda.weekNumber));
}

/** Evolución de estados por semana (para la matriz de colores) */
export async function getAreaEvolution(cycleId: string) {
  const hide = await visibleAreaCond();
  return db
    .select({
      areaId: areaWeeklyStatus.areaId,
      areaName: areas.name,
      weekNumber: areaWeeklyStatus.weekNumber,
      status: areaWeeklyStatus.status,
    })
    .from(areaWeeklyStatus)
    .innerJoin(areas, eq(areaWeeklyStatus.areaId, areas.id))
    .where(and(eq(areaWeeklyStatus.cycleId, cycleId), hide))
    .orderBy(asc(areas.sortOrder), asc(areaWeeklyStatus.weekNumber));
}

/** Resumen semanal completo (para el dashboard de seguimiento) */
export async function getWeeklySummary(cycleId: string, weekNumber: number) {
  const [statuses, entries, agenda, openIssues, pending, activeAreas] = await Promise.all([
    getCurrentAreaStatuses(cycleId),
    getBitacoraByWeek(cycleId, weekNumber),
    getDirectiveAgendaByWeek(cycleId, weekNumber),
    getOpenIssues(),
    getPendingDirectiveItems(cycleId, weekNumber),
    getAreas(),
  ]);

  const areasWithNews = new Set(entries.map((e) => e.areaId)).size;
  const completadoOVaBien = statuses.filter(
    (s) => s.area_status === "completado" || s.area_status === "va_bien"
  ).length;
  const conDificultades = statuses.filter(
    (s) => s.area_status === "con_dificultades"
  ).length;
  const enRiesgo = statuses.filter((s) => s.area_status === "en_riesgo").length;

  return {
    statuses,
    entries,
    agenda,
    openIssues,
    pending,
    stats: {
      areasWithNews,
      totalAreas: activeAreas.length,
      completadoOVaBien,
      conDificultades,
      enRiesgo,
      openIssuesCount: openIssues.length,
      agendaDone: agenda.filter((a) => a.status === "hecho").length,
      agendaTotal: agenda.length,
    },
  };
}
