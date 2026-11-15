import { redirect } from "next/navigation";
import { signOut } from "@/auth";
import { AppShell, type NavSection } from "@/components/shell/app-shell";
import { requireUser } from "@/lib/auth/session";
import { can, ROLE_LABELS, seesAllAreas } from "@/lib/auth/permissions";
import { syncAlertsForUser, unreadCount } from "@/lib/services/activity";
import { getRequestsToAttend } from "@/lib/queries/requests";
import { getTasksToReview } from "@/lib/queries/tasks";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  // Alertas automáticas (tareas por vencer / recordatorios) sin necesidad de cron
  await syncAlertsForUser(user.id).catch((e) => console.error("syncAlerts", e));
  const [unread, toAttend, toReview] = await Promise.all([unreadCount(user.id), getRequestsToAttend(user), getTasksToReview(user)]);

  const sections: NavSection[] = [
    {
      items: [
        { href: "/", label: "Inicio", icon: "home" },
        { href: "/calendario", label: "Calendario", icon: "calendar" },
        { href: "/tareas", label: "Tareas", icon: "tasks", badge: toReview.length },
        { href: "/solicitudes", label: "Solicitudes", icon: "requests", badge: toAttend.length },
        { href: "/comunicados", label: "Comunicados", icon: "announcements" },
        // Voluntarias: entran directo a su área
        { href: "/areas", label: seesAllAreas(user) || user.leadAreaIds.length ? "Áreas" : "Mi área", icon: "areas" },
      ],
    },
    {
      title: "Seguimiento",
      items: [
        ...(can(user, "seguimiento") ? [{ href: "/seguimiento", label: "Bitácora", icon: "seguimiento" as const }] : []),
        ...(can(user, "reports") ? [{ href: "/reportes", label: "Reportes", icon: "reports" as const }] : []),
        { href: "/historial", label: "Historial", icon: "history" },
      ],
    },
  ];
  if (can(user, "manage_users")) {
    sections.push({
      title: "Administración",
      items: [
        { href: "/admin/usuarios", label: "Usuarios", icon: "users" },
        { href: "/admin/areas", label: "Áreas", icon: "settings" },
        { href: "/admin/calendarios", label: "Calendarios", icon: "shield" },
        ...(user.isAdmin ? [{ href: "/admin/notificaciones", label: "Notificaciones", icon: "bell" as const }] : []),
      ],
    });
  }

  const mainRole = user.roles[0]?.role;

  async function signOutAction() {
    "use server";
    await signOut({ redirect: false });
    redirect("/login");
  }

  return (
    <AppShell
      user={{
        fullName: user.fullName,
        email: user.email,
        avatarUrl: user.avatarUrl,
        roleLabel: user.title || (mainRole ? ROLE_LABELS[mainRole] : user.email),
      }}
      sections={sections}
      unread={unread}
      signOutAction={signOutAction}
    >
      {children}
    </AppShell>
  );
}
