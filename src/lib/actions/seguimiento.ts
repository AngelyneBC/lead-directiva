"use server";

import { db } from "@/db";
import {
  bitacoraEntries,
  directiveAgenda,
  areaWeeklyStatus,
  cycles,
} from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getWeekNumber } from "@/lib/utils";
import { getCurrentCycle } from "@/lib/queries/seguimiento";

export type CreateBitacoraInput = {
  areaId: string;
  date: string; // YYYY-MM-DD
  tipo: "avance" | "dificultad" | "pedido_de_apoyo" | "acuerdo" | "otro";
  whatHappened: string;
  nextStep?: string;
  areaStatus?: "completado" | "va_bien" | "con_dificultades" | "en_riesgo" | "sin_novedades" | null;
  commentDirective?: string;
  createdBy?: string;
};

export async function createBitacoraEntry(input: CreateBitacoraInput) {
  const cycle = await getCurrentCycle();
  if (!cycle) {
    return { error: "No hay un ciclo activo configurado." };
  }

  const dateObj = new Date(input.date);
  const weekNumber = getWeekNumber(dateObj, new Date(cycle.startDate));

  try {
    const [entry] = await db
      .insert(bitacoraEntries)
      .values({
        cycleId: cycle.id,
        areaId: input.areaId,
        date: input.date,
        weekNumber,
        tipo: input.tipo,
        whatHappened: input.whatHappened,
        nextStep: input.nextStep || null,
        areaStatus: input.areaStatus || null,
        createdBy: input.createdBy || null,
        commentDirective: input.commentDirective || null,
      })
      .returning();

    // Si se registró un cambio de estado, actualizamos el snapshot semanal
    if (input.areaStatus) {
      await db
        .insert(areaWeeklyStatus)
        .values({
          cycleId: cycle.id,
          areaId: input.areaId,
          weekNumber,
          status: input.areaStatus,
        })
        .onConflictDoUpdate({
          target: [
            areaWeeklyStatus.cycleId,
            areaWeeklyStatus.areaId,
            areaWeeklyStatus.weekNumber,
          ],
          set: {
            status: input.areaStatus,
            recordedAt: new Date(),
          },
        })
        .catch(async () => {
          // Fallback si el constraint aún no existe
          await db
            .update(areaWeeklyStatus)
            .set({ status: input.areaStatus!, recordedAt: new Date() })
            .where(
              and(
                eq(areaWeeklyStatus.cycleId, cycle.id),
                eq(areaWeeklyStatus.areaId, input.areaId),
                eq(areaWeeklyStatus.weekNumber, weekNumber)
              )
            );
        });
    }

    revalidatePath("/seguimiento");
    revalidatePath("/seguimiento/bitacora");
    return { success: true, entry };
  } catch (error) {
    console.error("Error creating bitacora entry:", error);
    return { error: "No se pudo guardar la novedad." };
  }
}

export async function resolveBitacoraEntry(id: string) {
  try {
    await db
      .update(bitacoraEntries)
      .set({
        isResolved: true,
        resolvedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(bitacoraEntries.id, id));

    revalidatePath("/seguimiento");
    revalidatePath("/seguimiento/bitacora");
    return { success: true };
  } catch (error) {
    console.error("Error resolving entry:", error);
    return { error: "No se pudo marcar como resuelto." };
  }
}

export type CreateAgendaInput = {
  weekNumber: number;
  day?: string;
  activity: string;
  responsibleLabel?: string;
  responsibleId?: string;
  tipo: "reunion" | "decision" | "seguimiento" | "gestion" | "otro";
  relatedAreaId?: string;
  createdBy?: string;
};

export async function createDirectiveAgendaItem(input: CreateAgendaInput) {
  const cycle = await getCurrentCycle();
  if (!cycle) {
    return { error: "No hay un ciclo activo configurado." };
  }

  try {
    const [item] = await db
      .insert(directiveAgenda)
      .values({
        cycleId: cycle.id,
        weekNumber: input.weekNumber,
        day: input.day || null,
        activity: input.activity,
        responsibleLabel: input.responsibleLabel || null,
        responsibleId: input.responsibleId || null,
        tipo: input.tipo,
        relatedAreaId: input.relatedAreaId || null,
        createdBy: input.createdBy || null,
        status: "por_hacer",
      })
      .returning();

    revalidatePath("/seguimiento");
    revalidatePath("/seguimiento/agenda");
    return { success: true, item };
  } catch (error) {
    console.error("Error creating agenda item:", error);
    return { error: "No se pudo guardar la actividad." };
  }
}

export async function updateAgendaStatus(
  id: string,
  status: "por_hacer" | "en_curso" | "hecho" | "cancelado",
  result?: string
) {
  try {
    await db
      .update(directiveAgenda)
      .set({
        status,
        result: result || null,
        updatedAt: new Date(),
      })
      .where(eq(directiveAgenda.id, id));

    revalidatePath("/seguimiento");
    revalidatePath("/seguimiento/agenda");
    return { success: true };
  } catch (error) {
    console.error("Error updating agenda status:", error);
    return { error: "No se pudo actualizar el estado." };
  }
}
