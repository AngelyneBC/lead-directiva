import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { RequestItem } from "@/lib/queries/requests";
import { formatKey, formatRelative } from "@/lib/dates";
import { REQUEST_STATUS, REQUEST_TYPE } from "@/lib/labels";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { Badge } from "@/components/ui";

export function RequestRow({ r }: { r: RequestItem }) {
  return (
    <li>
      <Link
        href={`/solicitudes/${r.id}`}
        className="flex flex-col gap-2 px-4 py-3.5 hover:bg-zinc-50/70 sm:flex-row sm:items-center sm:gap-4 sm:px-5"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Badge>{REQUEST_TYPE[r.type]}</Badge>
            <p className="truncate text-sm font-medium text-zinc-900">{r.title}</p>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
            <span>{r.fromAreaName ?? r.creatorName ?? "—"}</span>
            <ArrowRight className="size-3" />
            <span className="font-medium text-zinc-700">{r.toUserName ?? (r.toRole ? ROLE_LABELS[r.toRole] : r.toAreaName)}</span>
            <span className="text-zinc-300">·</span>
            <span>{formatRelative(r.createdAt)}</span>
            {r.dueDate && (
              <>
                <span className="text-zinc-300">·</span>
                <span>para el {formatKey(r.dueDate)}</span>
              </>
            )}
          </p>
        </div>
        <span
          className={`self-start rounded-md px-2 py-0.5 text-xs font-medium sm:self-center ${REQUEST_STATUS[r.status].cls}`}
        >
          {REQUEST_STATUS[r.status].label}
        </span>
      </Link>
    </li>
  );
}
