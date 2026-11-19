import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { getRequestDetail } from "@/lib/queries/requests";
import { getAttachments } from "@/lib/queries/tasks";
import { REQUEST_STATUS } from "@/lib/labels";
import { canEditRequest, creatorStatusOptions } from "@/lib/auth/permissions";
import { RequestDetailView } from "@/components/collab/request-detail";

type S = keyof typeof REQUEST_STATUS;

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await requireUser();
  const r = await getRequestDetail(user, id);
  if (!r) notFound();
  const files = await getAttachments("request", id);

  let options: S[] = [];
  if (r.canRespond)
    options = r.toRoles.length && r.type === "aprobacion"
      ? ["pendiente", "en_proceso", "aprobada", "rechazada"]
      : ["pendiente", "en_proceso", "completada", "rechazada"];
  // Quien la envió también puede elegir el estado (aprobar / rechazar solo lo decide quien la recibe)
  if (r.createdBy === user.id) options = [...new Set([...options, ...creatorStatusOptions(r.type)])];

  return (
    <RequestDetailView r={r} files={files} statusOptions={options} canDelete={user.isAdmin} canEdit={canEditRequest(user, r)} />
  );
}
