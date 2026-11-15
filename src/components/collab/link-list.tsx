import { ClipboardList, ExternalLink, FileSpreadsheet, FileText, FolderOpen, Link2, Presentation, Video } from "lucide-react";
import { linkKind, type LinkItem, type LinkKind } from "@/lib/links";

const ICONS: Record<LinkKind, { icon: typeof Link2; cls: string }> = {
  doc: { icon: FileText, cls: "text-blue-600 bg-blue-50" },
  sheet: { icon: FileSpreadsheet, cls: "text-emerald-600 bg-emerald-50" },
  slides: { icon: Presentation, cls: "text-amber-600 bg-amber-50" },
  form: { icon: ClipboardList, cls: "text-violet-600 bg-violet-50" },
  drive: { icon: FolderOpen, cls: "text-yellow-600 bg-yellow-50" },
  meet: { icon: Video, cls: "text-teal-600 bg-teal-50" },
  link: { icon: Link2, cls: "text-zinc-600 bg-zinc-100" },
};

/** Enlaces adjuntos (Drive, Docs, Sheets…) como tarjetas pequeñas */
export function LinkList({ links }: { links: LinkItem[] }) {
  if (!links.length) return null;
  return (
    <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
      {links.map((l) => {
        const k = linkKind(l.url);
        const { icon: Icon, cls } = ICONS[k.kind];
        return (
          <li key={l.url}>
            <a
              href={l.url}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="flex items-center gap-2.5 rounded-lg border border-zinc-200 px-3 py-2 hover:border-zinc-300 hover:bg-zinc-50"
            >
              <span className={`flex size-8 shrink-0 items-center justify-center rounded-md ${cls}`}>
                <Icon className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-zinc-900">{l.title || k.label}</span>
                <span className="block truncate text-xs text-zinc-500">{k.label}</span>
              </span>
              <ExternalLink className="size-3.5 shrink-0 text-zinc-400" />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
