import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { canEditRequest, isDirectivaSuperior } from "@/lib/auth/permissions";
import { getActiveAreas } from "@/lib/queries/common";
import { getRequestDetail, getRequestTargets } from "@/lib/queries/requests";
import { RequestForm } from "@/components/collab/request-forms";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Editar solicitud" };

export default async function EditRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await requireUser();
  const r = await getRequestDetail(user, id);
  if (!r || !canEditRequest(user, r)) notFound();
  const [areas, targets] = await Promise.all([getActiveAreas(), getRequestTargets(user)]);
  const fromAreas = user.isDirectiva ? areas : areas.filter((a) => user.areaIds.includes(a.id) || a.id === r.fromAreaId);
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Editar solicitud" description="Quienes la reciben verán el cambio en el seguimiento y recibirán un aviso." />
      <RequestForm
        fromAreas={fromAreas}
        targets={targets}
        defaultFrom={r.fromAreaId ?? ""}
        leaderOnlyByDefault={isDirectivaSuperior(user)}
        initial={{
          id: r.id,
          title: r.title,
          type: r.type,
          description: r.description,
          dueDate: r.dueDate,
          toAreaIds: r.toAreaIds,
          toRoles: r.toRoles,
          toUserId: r.toUserId,
          includeSublider: r.includeSublider,
        }}
      />
    </div>
  );
}
