import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Trash2 } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { getRequestDetail } from "@/lib/queries/requests";
import { getAttachments } from "@/lib/queries/tasks";
import { formatDateTime, formatKey } from "@/lib/dates";
import { REQUEST_STATUS, REQUEST_TYPE } from "@/lib/labels";
import { ActionButton, Attachments } from "@/components/forms";
import { deleteRequest } from "@/lib/actions/collab";
import { RequestUpdateForm } from "@/components/collab/request-forms";
import { Avatar, Badge, Card, CardHeader } from "@/components/ui";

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
    options = r.toRole && r.type === "aprobacion"
      ? ["pendiente", "en_proceso", "aprobada", "rechazada"]
      : ["pendiente", "en_proceso", "completada", "rechazada"];
  if (r.createdBy === user.id && ["pendiente", "en_proceso"].includes(r.status)) options = [...options, "cancelada"];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <Link href="/solicitudes" className="inline-flex items-center gap-1.5 text-sm text-zinc-500 hover:text-zinc-800">
          <ArrowLeft className="size-4" /> Solicitudes
        </Link>
        {user.isAdmin && (
          <ActionButton
            action={deleteRequest.bind(null, id)}
            confirm="¿Eliminar esta solicitud con todo su seguimiento? No se puede deshacer."
            className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50"
          >
            <Trash2 className="size-4" /> Eliminar
          </ActionButton>
        )}
      </div>

      <div>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Badge>{REQUEST_TYPE[r.type]}</Badge>
          <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${REQUEST_STATUS[r.status].cls}`}>
            {REQUEST_STATUS[r.status].label}
          </span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{r.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-sm text-zinc-500">
          {r.fromAreaName ? (
            <Badge color={r.fromAreaColor ?? undefined}>{r.fromAreaName}</Badge>
          ) : (
            <span>{r.creatorName}</span>
          )}
          <ArrowRight className="size-3.5" />
          {r.toUserId ? (
            <Badge>{r.toUserName ?? "Persona"}</Badge>
          ) : r.toRole ? (
            <Badge>{ROLE_LABELS[r.toRole]}</Badge>
          ) : (
            <Badge color={r.toAreaColor ?? undefined}>{r.toAreaName}</Badge>
          )}
          {r.dueDate && <span className="ml-2">Para el {formatKey(r.dueDate, { day: "numeric", month: "long" })}</span>}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-5">
            <p className="mb-3 text-xs text-zinc-500">
              Enviada por <span className="font-medium text-zinc-700">{r.creatorName ?? "—"}</span> ·{" "}
              {formatDateTime(r.createdAt)}
            </p>
            <p className="text-sm leading-relaxed whitespace-pre-wrap text-zinc-700">{r.description || "Sin detalle."}</p>
          </Card>

          <Card>
            <CardHeader title="Seguimiento" />
            <div className="space-y-5 p-5">
              {r.timeline.length === 0 && <p className="text-sm text-zinc-500">Aún no hay actualizaciones.</p>}
              {r.timeline.map((c) => (
                <div key={c.id} className="flex gap-3">
                  <Avatar name={c.fullName ?? "?"} src={c.avatarUrl} size={30} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm">
                      <span className="font-medium text-zinc-900">{c.fullName ?? "Alguien"}</span>{" "}
                      {c.statusChange && (
                        <span className="text-zinc-500">
                          cambió el estado a{" "}
                          <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${REQUEST_STATUS[c.statusChange].cls}`}>
                            {REQUEST_STATUS[c.statusChange].label}
                          </span>
                        </span>
                      )}
                      <span className="ml-2 text-xs text-zinc-400">{formatDateTime(c.createdAt)}</span>
                    </p>
                    {c.content && <p className="mt-1 text-sm whitespace-pre-wrap text-zinc-700">{c.content}</p>}
                  </div>
                </div>
              ))}
              <div className="border-t border-zinc-100 pt-5">
                <RequestUpdateForm requestId={id} currentStatus={r.status} statusOptions={options} />
              </div>
            </div>
          </Card>
        </div>
        <Card className="h-fit">
          <CardHeader title="Archivos" />
          <div className="p-4">
            <Attachments entityType="request" entityId={id} files={files} canUpload />
          </div>
        </Card>
      </div>
    </div>
  );
}
