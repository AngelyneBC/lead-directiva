import Link from "next/link";
import { desc, ilike } from "drizzle-orm";
import { CalendarDays, CheckSquare, FileText, Inbox, Megaphone, Search } from "lucide-react";
import { db } from "@/db";
import { attachments } from "@/db/schema";
import { requireUser } from "@/lib/auth/session";
import { searchEvents } from "@/lib/queries/events";
import { getTasks } from "@/lib/queries/tasks";
import { getVisibleRequests } from "@/lib/queries/requests";
import { activityHref, getAnnouncements } from "@/lib/queries/collab";
import { attachmentAccess } from "@/lib/services/access";
import { formatDate, formatDateTime } from "@/lib/dates";
import { REQUEST_STATUS, TASK_STATUS } from "@/lib/labels";
import { formatBytes } from "@/lib/utils";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Buscar" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q: raw } = await searchParams;
  const user = await requireUser();
  const q = (raw ?? "").trim().slice(0, 100);

  if (q.length < 2)
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title="Buscar" />
        <SearchBox q={q} />
        <p className="mt-4 text-sm text-zinc-500">Escribe al menos 2 caracteres.</p>
      </div>
    );

  const [events, tasks, news, reqs, fileRows] = await Promise.all([
    searchEvents(user, q),
    getTasks(user, { q, includeClosed: true, limit: 30 }),
    getAnnouncements(user, { q, limit: 20 }),
    getVisibleRequests(user, q),
    db
      .select()
      .from(attachments)
      .where(ilike(attachments.fileName, `%${q}%`))
      .orderBy(desc(attachments.createdAt))
      .limit(40),
  ]);
  const files = (
    await Promise.all(
      fileRows.map(async (f) => ((await attachmentAccess(user, f.entityType, f.entityId)).canView ? f : null))
    )
  ).filter((f): f is NonNullable<typeof f> => !!f);

  const total = events.length + tasks.length + news.length + reqs.length + files.length;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="Buscar" description={`${total} resultado${total === 1 ? "" : "s"} para “${q}”`} />
      <SearchBox q={q} />

      {total === 0 && (
        <Card>
          <EmptyState icon={<Search className="size-10" />} title="Sin resultados" />
        </Card>
      )}

      {events.length > 0 && (
        <Section title="Eventos" icon={<CalendarDays className="size-4" />}>
          {events.map((e) => (
            <Row key={e.id} href={`/calendario/eventos/${e.id}`} title={e.title} meta={`${formatDateTime(e.startAt)} · ${e.calendarName}`} color={e.color} />
          ))}
        </Section>
      )}
      {tasks.length > 0 && (
        <Section title="Tareas" icon={<CheckSquare className="size-4" />}>
          {tasks.map((t) => (
            <Row
              key={t.id}
              href={`/tareas/${t.id}`}
              title={t.title}
              meta={`${TASK_STATUS[t.status].label}${t.areaName ? ` · ${t.areaName}` : ""}`}
              color={t.areaColor ?? undefined}
            />
          ))}
        </Section>
      )}
      {news.length > 0 && (
        <Section title="Comunicados" icon={<Megaphone className="size-4" />}>
          {news.map((n) => (
            <Row key={n.id} href={`/comunicados#${n.id}`} title={n.title} meta={`${n.authorName ?? ""} · ${formatDate(n.createdAt)}`} />
          ))}
        </Section>
      )}
      {reqs.length > 0 && (
        <Section title="Solicitudes" icon={<Inbox className="size-4" />}>
          {reqs.map((r) => (
            <Row key={r.id} href={`/solicitudes/${r.id}`} title={r.title} meta={REQUEST_STATUS[r.status].label} />
          ))}
        </Section>
      )}
      {files.length > 0 && (
        <Section title="Documentos" icon={<FileText className="size-4" />}>
          {files.map((f) => (
            <Row
              key={f.id}
              href={activityHref(f.entityType, f.entityId) ?? `/api/files/${f.id}`}
              title={f.fileName}
              meta={`${formatBytes(f.size)} · ${formatDate(f.createdAt)}`}
              download={`/api/files/${f.id}`}
            />
          ))}
        </Section>
      )}
    </div>
  );
}

function SearchBox({ q }: { q: string }) {
  return (
    <form className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
      <input name="q" defaultValue={q} autoFocus placeholder="Eventos, tareas, documentos, comunicados…" className="field h-11 pl-9 text-base" />
    </form>
  );
}

function Section({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader
        title={
          <span className="flex items-center gap-2">
            <span className="text-zinc-400">{icon}</span>
            {title}
          </span>
        }
      />
      <ul className="divide-y divide-zinc-100">{children}</ul>
    </Card>
  );
}

function Row({ href, title, meta, color, download }: { href: string; title: string; meta: string; color?: string; download?: string }) {
  return (
    <li className="flex items-center gap-3 px-4 sm:px-5 py-2.5 hover:bg-zinc-50/70">
      {color && <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />}
      <Link href={href} className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-zinc-900">{title}</span>
        <span className="block truncate text-xs text-zinc-500">{meta}</span>
      </Link>
      {download && (
        <a href={download} className="text-xs font-medium text-brand-700 hover:underline">
          Descargar
        </a>
      )}
    </li>
  );
}
