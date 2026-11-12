import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { RequestItem } from "@/lib/queries/requests";
import { formatKey, formatRelative } from "@/lib/dates";
import { REQUEST_STATUS, REQUEST_TYPE } from "@/lib/labels";
import { Badge } from "@/components/ui";

export function RequestRow({ r }: { r: RequestItem }) {
  const to =
    r.recipients.length > 3
      ? `${r.recipients.slice(0, 2).map((x) => x.name).join(", ")} y ${r.recipients.length - 2} más`
      : r.recipients.map((x) => x.name).join(", ") || "—";
  return (
    <li>
      <Link href={`/solicitudes/${r.id}`} className="group block border-l-2 border-l-transparent px-4 py-3.5 transition-colors hover:border-l-accent-magenta hover:bg-brand-50/40 sm:px-5">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            {/* En el celular el título puede ocupar dos líneas; en pantalla grande, una */}
            <p className="line-clamp-2 text-sm font-medium break-words text-zinc-900 group-hover:text-brand-800 sm:line-clamp-1">{r.title}</p>
            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-zinc-500">
              <Badge>{REQUEST_TYPE[r.type]}</Badge>
              <span className="inline-flex min-w-0 items-center gap-1">
                <span className="max-w-[45%] shrink-0 truncate">{r.fromAreaName ?? r.creatorName ?? "—"}</span>
                <ArrowRight className="size-3 shrink-0" />
                <span className="truncate font-medium text-zinc-700">{to}</span>
              </span>
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              {formatRelative(r.createdAt)}
              {r.dueDate && <> · para el {formatKey(r.dueDate)}</>}
            </p>
          </div>
          <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${REQUEST_STATUS[r.status].cls}`}>
            {REQUEST_STATUS[r.status].label}
          </span>
        </div>
      </Link>
    </li>
  );
}
