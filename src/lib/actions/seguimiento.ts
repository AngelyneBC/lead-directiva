"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { areas, areaWeeklyStatus, bitacoraEntries, directiveAgenda } from "@/db/schema";
import { actionUser } from "@/lib/auth/session";
import { can, type SessionUser } from "@/lib/auth/permissions";
import { getCurrentCycle } from "@/lib/queries/seguimiento";
import { directivaIds, logActivity, notify } from "@/lib/services/activity";
import { AREA_STATUS, NOVEDAD_TIPO } from "@/lib/labels";
import { cycleWeek, isValidKey } from "@/lib/dates";
import { errorMessage, ForbiddenError } from "./_shared";

type Result = { error?: string; success?: boolean };

/** Solo quienes tienen acceso a Seguimiento pueden escribir */
async function seguimientoUser() {
  const user = await actionUser();
  if (!can(user, "seguimiento")) throw new ForbiddenError("No tienes acceso a Seguimiento.");
  return user;
}

/** La directiva registra para cualquier área; el resto, solo para las suyas */
function canWriteArea(user: SessionUser, areaId: string) {
  return user.isDirectiva || user.areaIds.includes(areaId);
}

function revalidateSeguimiento() {
  revalidatePath("/seguimiento", "layout");
}

const dateKey = z.string().refine((v) => isValidKey(v), "Fecha inválida.");
const optionalText = (max: number) =>
  z
    .string()
    .max(max)
    .optional()
    .transform((v) => (v?.trim() ? v.trim() : null));

/* ───────────── Bitácora ───────────── */

const bitacoraSchema = z.object({
  areaId: z.string().uuid("Elige un área."),
  date: dateKey,
  tipo: z.enum(["avance", "dificultad", "pedido_de_apoyo", "acuerdo", "otro"]),
  whatHappened: z.string().trim().min(3, "Describe qué pasó.").max(2000),
  nextStep: optionalText(1000),
  areaStatus: z
    .enum(["completado", "va_bien", "con_dificultades", "en_riesgo", "sin_novedades"])
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  commentDirective: optionalText(2000),
});

export type CreateBitacoraInput = z.input<typeof bitacoraSchema>;

export async function createBitacoraEntry(input: CreateBitacoraInput): Promise<Result> {
  try {
    const user = await seguimientoUser();
    const data = bitacoraSchema.parse(input);
    if (!canWriteArea(user, data.areaId)) throw new ForbiddenError("Solo puedes registrar novedades de tus áreas.");
    const cycle = await getCurrentCycle();
    if (!cycle) return { error: "No hay un ciclo activo configurado." };

    const weekNumber = cycleWeek(data.date, cycle.startDate);
    if (weekNumber === 0) return { error: "La fecha es anterior al inicio del ciclo actual." };

    const [entry] = await db
      .insert(bitacoraEntries)
      .values({
        cycleId: cycle.id,
        areaId: data.areaId,
        date: data.date,
        weekNumber,
        tipo: data.tipo,
        whatHappened: data.whatHappened,
        nextStep: data.nextStep,
        areaStatus: data.areaStatus,
        createdBy: user.id,
        commentDirective: data.commentDirective,
      })
      .returning({ id: bitacoraEntries.id });

    // Si se registró un estado, actualizamos el resumen semanal del área
    if (data.areaStatus) {
      await db
        .insert(areaWeeklyStatus)
        .values({ cycleId: cycle.id, areaId: data.areaId, weekNumber, status: data.areaStatus })
        .onConflictDoUpdate({
          target: [areaWeeklyStatus.cycleId, areaWeeklyStatus.areaId, areaWeeklyStatus.weekNumber],
          set: { status: data.areaStatus, recordedAt: new Date() },
        });
    }

    await logActivity({
      userId: user.id,
      action: "created",
      entityType: "bitacora",
      entityId: entry.id,
      summary: `registró una novedad en la bitácora (semana ${weekNumber})`,
      areaId: data.areaId,
    });
    const [area] = await db.select({ name: areas.name }).from(areas).where(eq(areas.id, data.areaId)).limit(1);
    await notify(
      await directivaIds(),
      {
        type: "bitacora",
        title: `Bitácora · ${area?.name ?? "Área"}: ${NOVEDAD_TIPO[data.tipo].label}`,
        body:
          `${user.fullName}: ${data.whatHappened.slice(0, 200)}` +
          (data.areaStatus ? `\nEstado del área: ${AREA_STATUS[data.areaStatus].label}` : ""),
        link: "/seguimiento/bitacora",
      },
      user.id
    );
    revalidateSeguimiento();
    return { success: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo guardar la novedad.") };
  }
}

export async function resolveBitacoraEntry(id: string): Promise<Result> {
  try {
    const user = await seguimientoUser();
    const [entry] = await db
      .select({ areaId: bitacoraEntries.areaId, what: bitacoraEntries.whatHappened })
      .from(bitacoraEntries)
      .where(eq(bitacoraEntries.id, z.string().uuid().parse(id)))
      .limit(1);
    if (!entry) return { error: "La novedad ya no existe." };
    if (!canWriteArea(user, entry.areaId)) throw new ForbiddenError();

    await db
      .update(bitacoraEntries)
      .set({ isResolved: true, resolvedAt: new Date(), updatedAt: new Date() })
      .where(eq(bitacoraEntries.id, id));
    await notify(
      await directivaIds(),
      { type: "bitacora", title: `${user.fullName} marcó como resuelta una novedad`, body: entry.what.slice(0, 200), link: "/seguimiento/bitacora" },
      user.id
    );
    revalidateSeguimiento();
    return { success: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo marcar como resuelto.") };
  }
}

/* ───────────── Agenda de la directiva ───────────── */

const agendaSchema = z.object({
  weekNumber: z.coerce.number().int().min(1, "Semana inválida.").max(60, "Semana inválida."),
  day: z
    .string()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v === null || isValidKey(v), "Día inválido."),
  activity: z.string().trim().min(3, "Escribe la actividad.").max(500),
  responsibleLabel: optionalText(120),
  tipo: z.enum(["reunion", "decision", "seguimiento", "gestion", "otro"]),
  relatedAreaId: z
    .string()
    .optional()
    .transform((v) => (v ? v : null))
    .pipe(z.string().uuid().nullable()),
});

export type CreateAgendaInput = z.input<typeof agendaSchema>;

export async function createDirectiveAgendaItem(input: CreateAgendaInput): Promise<Result> {
  try {
    const user = await seguimientoUser();
    if (!user.isDirectiva) throw new ForbiddenError("Solo la directiva puede editar su agenda.");
    const data = agendaSchema.parse(input);
    const cycle = await getCurrentCycle();
    if (!cycle) return { error: "No hay un ciclo activo configurado." };
    if (data.day && cycleWeek(data.day, cycle.startDate) !== data.weekNumber)
      return { error: `El día elegido no cae en la semana ${data.weekNumber} del ciclo.` };

    await db.insert(directiveAgenda).values({
      cycleId: cycle.id,
      weekNumber: data.weekNumber,
      day: data.day,
      activity: data.activity,
      responsibleLabel: data.responsibleLabel,
      tipo: data.tipo,
      relatedAreaId: data.relatedAreaId,
      createdBy: user.id,
      status: "por_hacer",
    });
    await notify(
      await directivaIds(),
      { type: "bitacora", title: "Nueva actividad en la agenda de la directiva", body: `${user.fullName}: ${data.activity}`, link: "/seguimiento/agenda" },
      user.id
    );
    revalidateSeguimiento();
    return { success: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo guardar la actividad.") };
  }
}

const agendaStatusSchema = z.enum(["por_hacer", "en_curso", "hecho", "cancelado"]);

export async function updateAgendaStatus(
  id: string,
  status: z.infer<typeof agendaStatusSchema>,
  result?: string
): Promise<Result> {
  try {
    const user = await seguimientoUser();
    if (!user.isDirectiva) throw new ForbiddenError("Solo la directiva puede editar su agenda.");
    const s = agendaStatusSchema.parse(status);
    await db
      .update(directiveAgenda)
      .set({
        status: s,
        // Solo se toca el resultado si se envía uno (antes se borraba en cada cambio de estado)
        ...(result !== undefined ? { result: result.trim() || null } : {}),
        updatedAt: new Date(),
      })
      .where(eq(directiveAgenda.id, z.string().uuid().parse(id)));
    await notify(
      await directivaIds(),
      { type: "bitacora", title: `Agenda de la directiva: una actividad pasó a "${s.replace("_", " ")}"`, body: result?.trim() || null, link: "/seguimiento/agenda" },
      user.id
    );
    revalidateSeguimiento();
    return { success: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo actualizar el estado.") };
  }
}
