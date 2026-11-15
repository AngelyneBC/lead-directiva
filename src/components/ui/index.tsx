import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn, initials } from "@/lib/utils";
import { AvatarImg } from "./avatar-img";

/* ───────── Button ───────── */

type Variant = "primary" | "secondary" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-brand-600 text-white hover:bg-brand-700 shadow-xs",
  secondary: "bg-white text-zinc-800 border border-zinc-300 hover:bg-zinc-50 shadow-xs",
  ghost: "text-zinc-700 hover:bg-zinc-100",
  danger: "bg-white text-red-600 border border-red-200 hover:bg-red-50",
};
const base =
  "inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 whitespace-nowrap";

export function Button({
  variant = "primary",
  size,
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: "sm" }) {
  return (
    <button
      className={cn(base, variants[variant], size === "sm" && "px-2.5 py-1.5 text-xs", className)}
      {...props}
    />
  );
}

export function ButtonLink({
  variant = "primary",
  size,
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: "sm" }) {
  return (
    <Link
      className={cn(base, variants[variant], size === "sm" && "px-2.5 py-1.5 text-xs", className)}
      {...props}
    />
  );
}

/* ───────── Layout ───────── */

export function PageHeader({
  title,
  description,
  actions,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <span className="lead-gradient mb-2 block h-1 w-10 rounded-full" aria-hidden />
          <h1 className="text-2xl font-semibold tracking-tight text-brand-900">{title}</h1>
          {description && <p className="mt-1 text-sm text-zinc-500">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("card", className)} {...props} />;
}

export function CardHeader({
  title,
  action,
  className,
}: {
  title: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3 border-b border-zinc-100 px-4 sm:px-5 py-3.5", className)}>
      <h2 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-brand-900">
        <span className="h-3.5 w-1 shrink-0 rounded-full bg-accent-magenta" aria-hidden />
        <span className="min-w-0">{title}</span>
      </h2>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      {icon && <div className="mb-3 rounded-full bg-brand-50 p-3 text-brand-300 [&>svg]:size-7">{icon}</div>}
      <p className="text-sm font-medium text-zinc-700">{title}</p>
      {children && <div className="mt-1 text-sm text-zinc-500">{children}</div>}
    </div>
  );
}

/* ───────── Badges ───────── */

export function Badge({
  children,
  className,
  color,
}: {
  children: ReactNode;
  className?: string;
  /** color hex: genera un badge suave de ese color */
  color?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        !color && "bg-zinc-100 text-zinc-700",
        className
      )}
      style={color ? { backgroundColor: `${color}1A`, color } : undefined}
    >
      {children}
    </span>
  );
}

export function ColorDot({ color, className }: { color: string; className?: string }) {
  return <span className={cn("inline-block size-2.5 shrink-0 rounded-full", className)} style={{ backgroundColor: color }} />;
}

/* ───────── Avatar ───────── */

export function Avatar({
  name,
  src,
  size = 28,
  className,
}: {
  name: string;
  src?: string | null;
  size?: number;
  className?: string;
}) {
  const style = { width: size, height: size, fontSize: Math.max(10, size * 0.38) };
  const fallback = cn(
    "inline-flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-700 ring-2 ring-white",
    className
  );
  if (src) return <AvatarImg src={src} name={name} style={style} className={className} fallbackClassName={fallback} />;
  return (
    <span title={name} style={style} className={fallback}>
      {initials(name)}
    </span>
  );
}

export function AvatarStack({ people, max = 3 }: { people: { id: string; fullName: string; avatarUrl: string | null }[]; max?: number }) {
  if (people.length === 0) return <span className="text-xs text-zinc-400">Sin asignar</span>;
  return (
    <div className="flex -space-x-1.5">
      {people.slice(0, max).map((p) => (
        <Avatar key={p.id} name={p.fullName} src={p.avatarUrl} size={24} />
      ))}
      {people.length > max && (
        <span className="inline-flex size-6 items-center justify-center rounded-full bg-zinc-100 text-[10px] font-medium text-zinc-600 ring-2 ring-white">
          +{people.length - max}
        </span>
      )}
    </div>
  );
}

/* ───────── Tabs (links) ───────── */

export function Tabs({ items, active }: { items: { href: string; label: ReactNode; key: string }[]; active: string }) {
  return (
    <div className="scrollbar-thin -mx-1 flex gap-1 overflow-x-auto px-1">
      {items.map((it) => (
        <Link
          key={it.key}
          href={it.href}
          className={cn(
            "rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
            it.key === active ? "bg-brand-800 text-white" : "text-zinc-600 hover:bg-zinc-100"
          )}
        >
          {it.label}
        </Link>
      ))}
    </div>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{message}</p>;
}
