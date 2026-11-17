import { requireUser } from "@/lib/auth/session";
import { isDirectivaSuperior } from "@/lib/auth/permissions";
import { getActiveAreas } from "@/lib/queries/common";
import { getRequestTargets } from "@/lib/queries/requests";
import { RequestForm } from "@/components/collab/request-forms";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Nueva solicitud" };

export default async function NewRequestPage() {
  const user = await requireUser();
  const [areas, targets] = await Promise.all([getActiveAreas(), getRequestTargets(user)]);
  const fromAreas = user.isDirectiva ? areas : areas.filter((a) => user.areaIds.includes(a.id));
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Nueva solicitud" description="El área o la persona destinataria recibirá una notificación." />
      <RequestForm
        fromAreas={fromAreas}
        targets={targets}
        defaultFrom={fromAreas.find((a) => user.areaIds.includes(a.id))?.id ?? ""}
        leaderOnlyByDefault={isDirectivaSuperior(user)}
      />
    </div>
  );
}
