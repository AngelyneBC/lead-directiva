import { AlarmClock, Bell, BookOpen, CalendarDays, CheckSquare, FileText, Inbox, Megaphone, MessageSquare, Users } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getNotifications } from "@/lib/queries/collab";
import { markNotificationsRead, openNotification } from "@/lib/actions/collab";
import { formatRelative } from "@/lib/dates";
import { ActionButton } from "@/components/forms";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { cn } from "@/lib/utils";

export const metadata = { title: "Notificaciones" };

const ICON: Record<string, typeof Bell> = {
  task_assigned: CheckSquare,
  task_status: CheckSquare,
  task_comment: MessageSquare,
  task_due: AlarmClock,
  task_overdue: AlarmClock,
  announcement: Megaphone,
  event_invite: CalendarDays,
  event_updated: CalendarDays,
  reminder: AlarmClock,
  request: Inbox,
  bitacora: BookOpen,
  monthly_report: FileText,
  subarea: Users,
};

export default async function NotificationsPage() {
  const user = await requireUser();
  const list = await getNotifications(user.id);
  const unread = list.filter((n) => !n.readAt).length;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Notificaciones"
        description={unread ? `${unread} sin leer` : "Estás al día"}
        actions={
          unread > 0 ? (
            <ActionButton
              action={markNotificationsRead.bind(null, undefined)}
              success="Todo marcado como leído ✓"
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium shadow-xs hover:bg-zinc-50"
            >
              Marcar todo como leído
            </ActionButton>
          ) : null
        }
      />
      <Card>
        {list.length === 0 ? (
          <EmptyState icon={<Bell className="size-10" />} title="No tienes notificaciones" />
        ) : (
          <ul className="divide-y divide-zinc-100">
            {list.map((n) => {
              const Icon = ICON[n.type] ?? Bell;
              const urgent = n.type === "task_overdue";
              return (
                <li key={n.id}>
                  <form action={openNotification.bind(null, n.id)}>
                    <button className={cn("flex w-full items-start gap-3 px-4 py-3.5 text-left hover:bg-zinc-50 sm:px-5", !n.readAt && "bg-brand-50/40")}>
                      <span
                        className={cn(
                          "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full",
                          urgent ? "bg-red-50 text-red-600" : "bg-zinc-100 text-zinc-500"
                        )}
                      >
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cn("block text-sm", n.readAt ? "text-zinc-700" : "font-medium text-zinc-900")}>{n.title}</span>
                        {n.body && <span className="mt-0.5 block truncate text-sm text-zinc-500">{n.body}</span>}
                        <span className="mt-0.5 block text-xs text-zinc-400">{formatRelative(n.createdAt)}</span>
                      </span>
                      {!n.readAt && <span className="mt-2 size-2 shrink-0 rounded-full bg-brand-600" />}
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
