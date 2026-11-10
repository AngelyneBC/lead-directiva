import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { notifications } from "@/db/schema";
import { requireCapability } from "@/lib/auth/session";
import { formatDate } from "@/lib/dates";
import { PurgeNotificationsForm } from "@/components/admin/admin-forms";
import { Card, CardHeader, PageHeader } from "@/components/ui";

export const metadata = { title: "Limpieza de notificaciones" };

export default async function NotificationsAdminPage() {
  const me = await requireCapability("manage_users");
  if (!me.isAdmin) notFound();

  const week = (n: number) => sql`${new Date(Date.now() - n * 7 * 86400000).toISOString()}::timestamptz`;
  const [stats] = await db
    .select({
      total: sql<number>`count(*)::int`,
      read: sql<number>`count(${notifications.readAt})::int`,
      older1: sql<number>`count(*) filter (where ${notifications.createdAt} < ${week(1)})::int`,
      older4: sql<number>`count(*) filter (where ${notifications.createdAt} < ${week(4)})::int`,
      oldest: sql<Date | null>`min(${notifications.createdAt})`,
    })
    .from(notifications);

  const items = [
    { label: "En total", value: stats.total },
    { label: "Leídas", value: stats.read },
    { label: "Sin leer", value: stats.total - stats.read },
    { label: "De más de 1 semana", value: stats.older1 },
    { label: "De más de 4 semanas", value: stats.older4 },
  ];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Limpieza de notificaciones"
        description="Borra de la base de datos las notificaciones antiguas de todas las personas para que no se acumulen."
      />
      <Card>
        <CardHeader title="Estado actual" />
        <dl className="grid grid-cols-2 gap-px bg-zinc-100 sm:grid-cols-5">
          {items.map((i) => (
            <div key={i.label} className="bg-white px-4 py-3">
              <dt className="text-xs text-zinc-500">{i.label}</dt>
              <dd className="mt-0.5 text-lg font-semibold text-zinc-900">{i.value}</dd>
            </div>
          ))}
        </dl>
        <p className="border-t border-zinc-100 px-4 py-3 text-xs text-zinc-500 sm:px-5">
          {stats.oldest ? `La más antigua es del ${formatDate(new Date(stats.oldest))}.` : "No hay notificaciones guardadas."}
        </p>
      </Card>
      <Card className="p-5">
        <PurgeNotificationsForm />
        <p className="mt-4 text-xs text-zinc-500">
          Solo se borran las notificaciones (los avisos de la campana). Las tareas, eventos, solicitudes, comunicados y el historial no se
          tocan. Las alertas automáticas borradas no se vuelven a crear.
        </p>
      </Card>
    </div>
  );
}
