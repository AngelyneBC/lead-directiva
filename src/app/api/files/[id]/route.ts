import { eq } from "drizzle-orm";
import { db } from "@/db";
import { attachments, fileBlobs } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth/session";
import { attachmentAccess } from "@/lib/services/access";

const INLINE = /^(image\/(png|jpe?g|gif|webp)|application\/pdf|text\/plain)$/;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return new Response("No autorizado", { status: 401 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("No encontrado", { status: 404 });

  const [a] = await db.select().from(attachments).where(eq(attachments.id, id)).limit(1);
  if (!a) return new Response("No encontrado", { status: 404 });
  const access = await attachmentAccess(user, a.entityType, a.entityId);
  if (!access.canView) return new Response("No encontrado", { status: 404 });

  const [blob] = await db.select().from(fileBlobs).where(eq(fileBlobs.attachmentId, id)).limit(1);
  if (!blob) return new Response("No encontrado", { status: 404 });

  const disposition = INLINE.test(a.mimeType) ? "inline" : "attachment";
  return new Response(Buffer.from(blob.data, "base64"), {
    headers: {
      "Content-Type": INLINE.test(a.mimeType) ? a.mimeType : "application/octet-stream",
      "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(a.fileName)}`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
