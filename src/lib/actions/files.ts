"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { attachments, fileBlobs } from "@/db/schema";
import { actionUser } from "@/lib/auth/session";
import { attachmentAccess } from "@/lib/services/access";
import { logActivity } from "@/lib/services/activity";
import { assert, errorMessage, str, uuid, type ActionState } from "./_shared";

const MAX_FILE_BYTES = 4 * 1024 * 1024;

const entitySchema = z.enum(["task", "event", "request", "announcement"]);
const PATHS: Record<z.infer<typeof entitySchema>, string> = {
  task: "/tareas/",
  event: "/calendario/eventos/",
  request: "/solicitudes/",
  announcement: "/comunicados",
};

export async function uploadAttachment(_prev: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const user = await actionUser();
    const entityType = entitySchema.parse(str(fd, "entityType"));
    const entityId = uuid.parse(str(fd, "entityId"));
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) return { error: "Selecciona un archivo." };
    if (file.size > MAX_FILE_BYTES) return { error: "El archivo supera los 4 MB." };

    const access = await attachmentAccess(user, entityType, entityId);
    assert(access.canUpload, "No puedes adjuntar archivos aquí.");

    const data = Buffer.from(await file.arrayBuffer()).toString("base64");
    const [a] = await db
      .insert(attachments)
      .values({
        entityType,
        entityId,
        fileName: file.name.slice(0, 200),
        mimeType: file.type || "application/octet-stream",
        size: file.size,
        uploadedBy: user.id,
      })
      .returning({ id: attachments.id });
    await db.insert(fileBlobs).values({ attachmentId: a.id, data });
    await logActivity({
      userId: user.id,
      action: "attached",
      entityType,
      entityId,
      summary: `adjuntó “${file.name}”`,
    });
    revalidatePath(PATHS[entityType] + (entityType === "announcement" ? "" : entityId));
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo subir el archivo.") };
  }
}

export async function deleteAttachment(id: string): Promise<ActionState> {
  try {
    const user = await actionUser();
    const [a] = await db.select().from(attachments).where(eq(attachments.id, uuid.parse(id))).limit(1);
    assert(a);
    // Solo quien lo subió (si todavía tiene acceso a esa tarea / evento / solicitud), o el admin
    const access = await attachmentAccess(user, a.entityType, a.entityId);
    assert(user.isAdmin || (a.uploadedBy === user.id && access.canView), "Solo quien subió el archivo (o el admin) puede eliminarlo.");
    await db.delete(attachments).where(eq(attachments.id, id));
    const type = entitySchema.safeParse(a.entityType);
    if (type.success) revalidatePath(PATHS[type.data] + (type.data === "announcement" ? "" : a.entityId));
    return { ok: true };
  } catch (e) {
    return { error: errorMessage(e, "No se pudo eliminar el archivo.") };
  }
}
