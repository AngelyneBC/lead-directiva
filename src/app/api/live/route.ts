import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getCurrentUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/**
 * "¿Cambió algo?": una huella corta de los últimos cambios (tareas, comentarios, solicitudes, comunicados,
 * eventos, reacciones, votos y las notificaciones de la persona). La pantalla la consulta cada pocos segundos
 * y solo se actualiza cuando la huella cambia, así no hay que recargar para ver lo que hacen los demás.
 * No devuelve datos: solo la huella.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });

  const r = await db.execute(sql`
    select concat_ws('|',
      (select extract(epoch from max(updated_at)) from tasks),
      (select count(*) from tasks),
      (select count(*) || ':' || coalesce(extract(epoch from max(assigned_at)), 0) from task_assignees),
      (select count(*) || ':' || coalesce(extract(epoch from max(created_at)), 0) from task_comments),
      (select extract(epoch from max(updated_at)) from requests),
      (select count(*) || ':' || coalesce(extract(epoch from max(created_at)), 0) from request_comments),
      (select count(*) || ':' || coalesce(extract(epoch from max(updated_at)), 0) from announcements),
      (select count(*) || ':' || coalesce(extract(epoch from max(created_at)), 0) from announcement_comments),
      (select count(*) from announcement_reactions),
      (select count(*) from announcement_poll_votes),
      (select count(*) || ':' || coalesce(extract(epoch from max(updated_at)), 0) from events),
      (select extract(epoch from max(created_at)) from activity_log),
      (select count(*) || ':' || count(*) filter (where read_at is null) || ':' || coalesce(extract(epoch from max(created_at)), 0)
         from notifications where user_id = ${user.id})
    ) as v
  `);
  const v = String((r.rows[0] as { v?: string } | undefined)?.v ?? "");
  return Response.json({ v }, { headers: { "Cache-Control": "no-store" } });
}
