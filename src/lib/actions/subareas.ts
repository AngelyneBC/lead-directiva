"use server";

import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { areas, subareaMembers, subareas, userRoles } from "@/db/schema";
import { actionUser } from "@/lib/auth/session";
import { canManageSubareas } from "@/lib/auth/permissions";
import { logActivity, notify } from "@/lib/services/activity";
import { assert, errorMessage, str, strOrNull, uuid, uuidList, type ActionState } from "./_shared";

const schema = z.object({
  areaId: uuid,
  name: z.string().trim().min(2, "Escribe el nombre de la subárea.").max(120),
  slots: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : null))
    .pipe(z.number().int().min(0).max(100).nullable()),
});

export async function saveSubarea(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await actionUser();
    const id = str(fd, "id") || null;
    const data = schema.parse({ areaId: str(fd, "areaId"), name: str(fd, "name"), slots: str(fd, "slots") });
    assert(canManageSubareas(user, data.areaId), "Solo líderes y sublíderes del área (o la directiva) pueden editar subáreas.");

    // Solo integrantes del área
    const members = uuidList(fd, "members");
    const lead = str(fd, "lead") || null;
    if (members.length) {
      const inArea = await db
        .select({ userId: userRoles.userId })
        .from(userRoles)
        .where(and(eq(userRoles.areaId, data.areaId), inArray(userRoles.userId, members)));
      const ok = new Set(inArea.map((r) => r.userId));
      assert(members.every((m) => ok.has(m)), "Solo puedes asignar integrantes de esta área.");
    }

    const values = {
      name: data.name,
      purpose: strOrNull(fd, "purpose"),
      responsibilities: strOrNull(fd, "responsibilities"),
      deliverable: strOrNull(fd, "deliverable"),
      slots: data.slots,
    };

    let subId = id;
    let before: string[] = [];
    if (id) {
      const [cur] = await db.select().from(subareas).where(eq(subareas.id, uuid.parse(id))).limit(1);
      assert(cur && cur.areaId === data.areaId, "La subárea ya no existe.");
      before = (await db.select({ u: subareaMembers.userId }).from(subareaMembers).where(eq(subareaMembers.subareaId, id))).map((r) => r.u);
      await db.update(subareas).set({ ...values, updatedAt: new Date() }).where(eq(subareas.id, id));
    } else {
      const [created] = await db
        .insert(subareas)
        .values({ ...values, areaId: data.areaId, createdBy: user.id })
        .returning({ id: subareas.id });
      subId = created.id;
    }

    await db.delete(subareaMembers).where(eq(subareaMembers.subareaId, subId!));
    if (members.length)
      await db.insert(subareaMembers).values(members.map((userId) => ({ subareaId: subId!, userId, isLead: userId === lead })));

    const [area] = await db.select({ slug: areas.slug, name: areas.name }).from(areas).where(eq(areas.id, data.areaId)).limit(1);
    await notify(
      members.filter((m) => !before.includes(m)),
      {
        type: "subarea",
        title: `Te asignaron a la subárea ${data.name}`,
        body: `${area?.name ?? "Área"}${values.purpose ? ` · ${values.purpose}` : ""}`,
        link: `/areas/${area?.slug ?? ""}#subareas`,
      },
      user.id
    );
    await logActivity({
      userId: user.id,
      action: id ? "updated" : "created",
      entityType: "subarea",
      entityId: subId,
      summary: `${id ? "actualizó" : "creó"} la subárea “${data.name}”`,
      areaId: data.areaId,
    });
    revalidatePath(`/areas/${area?.slug ?? ""}`);
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo guardar la subárea.") };
  }
}

export async function deleteSubarea(id: string): Promise<ActionState> {
  try {
    const user = await actionUser();
    const [cur] = await db.select().from(subareas).where(eq(subareas.id, uuid.parse(id))).limit(1);
    if (!cur) return { error: "La subárea ya no existe." };
    assert(canManageSubareas(user, cur.areaId), "No puedes eliminar esta subárea.");
    await db.delete(subareas).where(eq(subareas.id, id));
    const [area] = await db.select({ slug: areas.slug }).from(areas).where(eq(areas.id, cur.areaId)).limit(1);
    await logActivity({ userId: user.id, action: "deleted", entityType: "subarea", entityId: id, summary: `eliminó la subárea “${cur.name}”`, areaId: cur.areaId });
    revalidatePath(`/areas/${area?.slug ?? ""}`);
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo eliminar la subárea.") };
  }
}
