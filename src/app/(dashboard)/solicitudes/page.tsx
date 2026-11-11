import { Inbox, Plus } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getVisibleRequests } from "@/lib/queries/requests";
import { RequestRow } from "@/components/collab/request-row";
import { ButtonLink, Card, EmptyState, PageHeader, Tabs } from "@/components/ui";

export const metadata = { title: "Solicitudes" };

const OPEN = ["pendiente", "en_proceso"];

export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: tabParam } = await searchParams;
  const user = await requireUser();
  const all = await getVisibleRequests(user);

  const toAttend = all.filter((r) => r.canRespond && OPEN.includes(r.status) && r.createdBy !== user.id);
  const sent = all.filter((r) => r.createdBy === user.id || (r.fromAreaId && user.areaIds.includes(r.fromAreaId)));
  const received = all.filter(
    (r) =>
      r.toUserId === user.id ||
      r.toAreaIds.some((a) => user.leadAreaIds.includes(a)) ||
      r.toRoles.some((role) => user.roles.some((x) => x.role === role))
  );
  const approvals = all.filter((r) => r.type === "aprobacion");

  const tabs = {
    atender: { label: `Por atender${toAttend.length ? ` (${toAttend.length})` : ""}`, list: toAttend },
    recibidas: { label: "Recibidas", list: received },
    enviadas: { label: "Enviadas", list: sent },
    aprobaciones: { label: "Aprobaciones", list: approvals },
    todas: { label: "Todas", list: all },
  } as const;
  const tab = (tabParam && tabParam in tabs ? tabParam : toAttend.length ? "atender" : "todas") as keyof typeof tabs;
  const list = tabs[tab].list;

  return (
    <div>
      <PageHeader
        title="Solicitudes"
        description="Pide apoyo, difusión o colaboración a una o varias áreas, a la directiva o a una persona de tu área."
        actions={
          <ButtonLink href="/solicitudes/nueva">
            <Plus className="size-4" /> Nueva solicitud
          </ButtonLink>
        }
      />
      <div className="mb-4">
        <Tabs
          active={tab}
          items={(Object.keys(tabs) as (keyof typeof tabs)[]).map((k) => ({
            key: k,
            label: tabs[k].label,
            href: `/solicitudes?tab=${k}`,
          }))}
        />
      </div>
      <Card>
        {list.length === 0 ? (
          <EmptyState icon={<Inbox className="size-10" />} title="No hay solicitudes aquí" />
        ) : (
          <ul className="divide-y divide-zinc-100">
            {list.map((r) => (
              <RequestRow key={r.id} r={r} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
