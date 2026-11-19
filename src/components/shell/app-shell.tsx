"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import {
  Bell,
  BarChart3,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  History,
  Home,
  Inbox,
  LayoutGrid,
  LogOut,
  Megaphone,
  Menu,
  Search,
  Settings2,
  Shield,
  Users,
  X,
} from "lucide-react";
import { cn, initials } from "@/lib/utils";
import { Toaster } from "@/components/toast";
import { AvatarImg } from "@/components/ui/avatar-img";
import { LiveRefresh } from "@/components/live-refresh";

const ICONS = {
  home: Home,
  calendar: CalendarDays,
  tasks: CheckSquare,
  requests: Inbox,
  announcements: Megaphone,
  areas: LayoutGrid,
  seguimiento: ClipboardList,
  reports: BarChart3,
  history: History,
  users: Users,
  shield: Shield,
  settings: Settings2,
  bell: Bell,
} as const;

export type NavItem = { href: string; label: string; icon: keyof typeof ICONS; badge?: number };
export type NavSection = { title?: string; items: NavItem[] };

type ShellUser = { fullName: string; email: string; avatarUrl: string | null; roleLabel: string };

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

export function AppShell({
  user,
  sections,
  unread,
  signOutAction,
  children,
}: {
  user: ShellUser;
  sections: NavSection[];
  unread: number;
  signOutAction: () => Promise<void>;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  const nav = (
    <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4 scrollbar-thin">
      {sections.map((s, i) => (
        <div key={i}>
          {s.title && (
            <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-zinc-400 uppercase">{s.title}</p>
          )}
          <ul className="space-y-0.5">
            {s.items.map((it) => {
              const Icon = ICONS[it.icon];
              const active = isActive(pathname, it.href);
              return (
                <li key={it.href}>
                  <Link
                    href={it.href}
                    className={cn(
                      "relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-brand-50 font-semibold text-brand-800 before:absolute before:inset-y-1.5 before:left-0 before:w-1 before:rounded-full before:bg-accent-magenta"
                        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                    )}
                  >
                    <Icon className="size-4.5 shrink-0" strokeWidth={active ? 2.25 : 1.75} />
                    <span className="flex-1 truncate">{it.label}</span>
                    {!!it.badge && (
                      <span className="rounded-full bg-accent-pink px-1.5 text-[11px] font-semibold text-white">{it.badge}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const userBox = (
    <div className="border-t border-zinc-200 p-3">
      <div className="flex items-center gap-1">
        <Link href="/cuenta" title="Mi cuenta" className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-2 hover:bg-zinc-100">
        {user.avatarUrl ? (
          <AvatarImg
            src={user.avatarUrl}
            name={user.fullName}
            style={{ width: 32, height: 32 }}
            className="ring-0"
            fallbackClassName="flex size-8 items-center justify-center rounded-full bg-brand-800 text-xs font-semibold text-white"
          />
        ) : (
          <span className="flex size-8 items-center justify-center rounded-full bg-brand-800 text-xs font-semibold text-white">
            {initials(user.fullName)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-zinc-900">{user.fullName}</p>
          <p className="truncate text-xs text-zinc-500">Mi cuenta · {user.roleLabel}</p>
        </div>
        </Link>
        <form action={signOutAction}>
          <button title="Cerrar sesión" className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700">
            <LogOut className="size-4" />
          </button>
        </form>
      </div>
    </div>
  );

  const brand = (
    <Link href="/" className="flex items-center gap-2.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-lead.png" alt="LeadSpace" className="size-9 object-contain" />
      <span className="leading-tight">
        <span className="block text-sm font-bold text-brand-900">LeadSpace</span>
        <span className="block text-[11px] text-zinc-500">LEAD at ULima</span>
      </span>
    </Link>
  );

  // Mismos contadores que el menú lateral (ej. tareas por aprobar, solicitudes por atender)
  const badgeOf = (href: string) => sections.flatMap((s) => s.items).find((i) => i.href === href)?.badge;
  const mobileTabs: NavItem[] = [
    { href: "/", label: "Inicio", icon: "home" },
    { href: "/calendario", label: "Calendario", icon: "calendar" },
    { href: "/tareas", label: "Tareas", icon: "tasks", badge: badgeOf("/tareas") },
    { href: "/solicitudes", label: "Solicitudes", icon: "requests", badge: badgeOf("/solicitudes") },
  ];

  return (
    <div className="min-h-dvh">
      {/* Sidebar escritorio */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-zinc-200 bg-white lg:flex">
        <div className="lead-gradient h-1 shrink-0" />
        <div className="flex h-16 items-center px-6">{brand}</div>
        {nav}
        {userBox}
      </aside>

      {/* Drawer móvil */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-zinc-900/30 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col bg-white shadow-xl">
            <div className="lead-gradient h-1 shrink-0" />
            <div className="flex h-14 items-center justify-between px-4">
              {brand}
              <button onClick={() => setOpen(false)} className="rounded-md p-2 text-zinc-500 hover:bg-zinc-100" aria-label="Cerrar menú">
                <X className="size-5" />
              </button>
            </div>
            {nav}
            {userBox}
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        {/* Barra superior */}
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-zinc-200 bg-white/85 px-4 backdrop-blur lg:h-16 lg:px-8">
          <button
            onClick={() => setOpen(true)}
            className="-ml-1 rounded-md p-2 text-zinc-600 hover:bg-zinc-100 lg:hidden"
            aria-label="Abrir menú"
          >
            <Menu className="size-5" />
          </button>
          <form action="/buscar" className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
            <input
              name="q"
              placeholder="Buscar eventos, tareas, comunicados…"
              className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 pr-3 pl-9 text-sm placeholder:text-zinc-400 focus:border-brand-500 focus:bg-white focus:ring-2 focus:ring-brand-500/20 focus:outline-none"
            />
          </form>
          <div className="ml-auto flex items-center gap-1">
            <Link
              href="/notificaciones"
              className={cn(
                "relative rounded-lg p-2 text-zinc-600 hover:bg-zinc-100",
                isActive(pathname, "/notificaciones") && "bg-zinc-100"
              )}
              aria-label="Notificaciones"
            >
              <Bell className="size-5" />
              {unread > 0 && (
                <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-accent-pink px-1 text-[10px] leading-4 font-semibold text-white">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 pt-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">{children}</main>
      </div>

      <Suspense>
        <Toaster />
      </Suspense>
      <LiveRefresh />

      {/* Barra inferior móvil */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 backdrop-blur lg:hidden">
        <ul className="grid grid-cols-5">
          {mobileTabs.map((it) => {
            const Icon = ICONS[it.icon];
            const active = isActive(pathname, it.href);
            return (
              <li key={it.href}>
                <Link
                  href={it.href}
                  className={cn(
                    "flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium",
                    active ? "text-brand-700" : "text-zinc-500"
                  )}
                >
                  <span className="relative">
                    <Icon className="size-5" strokeWidth={active ? 2.25 : 1.75} />
                    {!!it.badge && (
                      <span className="absolute -top-1.5 -right-2.5 min-w-4 rounded-full bg-accent-pink px-1 text-center text-[10px] leading-4 font-semibold text-white">
                        {it.badge > 99 ? "99+" : it.badge}
                      </span>
                    )}
                  </span>
                  {it.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button onClick={() => setOpen(true)} className="flex w-full flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-zinc-500">
              <Menu className="size-5" strokeWidth={1.75} />
              Más
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
