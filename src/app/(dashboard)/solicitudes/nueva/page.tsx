import { requireUser } from "@/lib/auth/session";
import { getActiveAreas } from "@/lib/queries/common";
import { RequestForm } from "@/components/collab/request-forms";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Nueva solicitud" };

export default async function NewRequestPage() {
  const user = await requireUser();
  const areas = await getActiveAreas();
  const fromAreas = user.isDirectiva ? areas : areas.filter((a) => user.areaIds.includes(a.id));
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Nueva solicitud" description="El área o la persona destinataria recibirá una notificación." />
      <RequestForm
        fromAreas={fromAreas}
        allAreas={areas}
        defaultFrom={fromAreas.find((a) => user.areaIds.includes(a.id))?.id ?? ""}
      />
    </div>
  );
}
