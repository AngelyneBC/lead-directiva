import { db } from "@/db";
import { attachments, fileBlobs } from "@/db/schema";

/** Tamaño máximo por envío (el límite de las server actions es 5 MB) */
export const MAX_FILE_BYTES = 4 * 1024 * 1024;

/** Guarda un archivo adjunto (los permisos se revisan antes de llamar a esta función) */
export async function storeAttachment(opts: { entityType: string; entityId: string; file: File; userId: string }) {
  const { file } = opts;
  const data = Buffer.from(await file.arrayBuffer()).toString("base64");
  const [a] = await db
    .insert(attachments)
    .values({
      entityType: opts.entityType,
      entityId: opts.entityId,
      fileName: file.name.slice(0, 200),
      mimeType: file.type || "application/octet-stream",
      size: file.size,
      uploadedBy: opts.userId,
    })
    .returning({ id: attachments.id });
  await db.insert(fileBlobs).values({ attachmentId: a.id, data });
  return a.id;
}
