import Link from "next/link";
import { History } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { getActiveAreas } from "@/lib/queries/common";
import { activityHref, getActivity } from "@/lib/queries/collab";
import { formatDateTime } from "@/lib/dates";
import { Avatar, Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { ClearFilters, FilterForm } from "@/components/filter-form";

export const metadata = { title: "Historial" };

const TYPES = {
  task: "Tareas",
  event: "Eventos",
  request: "Solicitudes",
  announcement: "Comunicados",
  user: "Usuarios",
  area: "Áreas",
  calendar: "Calendarios",
  bitacora: "Bitácora",
} as const;

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ area?: string; type?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const areas = await getActiveAreas();
  const areaId = areas.some((a) => a.id === sp.area) ? sp.area : undefined;
  const entityType = sp.type && sp.type in TYPES ? sp.type : undefined;
  const list = await getActivity(user, { areaId, entityType, limit: 200 });
  const visibleAreas = can(user, "view_all_activity") ? areas : areas.filter((a) => user.areaIds.includes(a.id));

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Historial"
        description={can(user, "view_all_activity") ? "Todas las actividades y modificaciones." : "Actividad de tus áreas y tus propias acciones."}
      />
      <FilterForm className="mb-4 flex flex-wrap items-center gap-2">
        <select name="area" defaultValue={areaId ?? ""} className="field w-auto">
          <option value="">Todas las áreas</option>
          {visibleAreas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select name="type" defaultValue={entityType ?? ""} className="field w-auto">
          <option value="">Todo</option>
          {Object.entries(TYPES).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        {/* Los selectores se aplican solos al cambiar */}
        <ClearFilters href="/historial" show={!!(areaId || entityType)} />
      </FilterForm>
      <Card>
        {list.length === 0 ? (
          <EmptyState icon={<History className="size-10" />} title="Sin actividad registrada" />
        ) : (
          <ul className="divide-y divide-zinc-100">
            {list.map((a) => {
              const href = a.action === "deleted" ? null : activityHref(a.entityType, a.entityId);
              const text = (
                <>
                  <span className="font-medium text-zinc-900">{a.fullName ?? "Sistema"}</span> {a.summary}
                </>
              );
              return (
                <li key={a.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
                  <Avatar name={a.fullName ?? "S"} src={a.avatarUrl} size={28} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-zinc-700">
                      {href ? (
                        <Link href={href} className="hover:text-brand-700">
                          {text}
                        </Link>
                      ) : (
                        text
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-400">{formatDateTime(a.createdAt)}</p>
                  </div>
                  {a.areaName && <Badge color={a.areaColor ?? undefined}>{a.areaName}</Badge>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
