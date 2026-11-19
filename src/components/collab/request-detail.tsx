import Link from "next/link";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";
import type { getRequestDetail } from "@/lib/queries/requests";
import { formatDateTime, formatKey } from "@/lib/dates";
import { REQUEST_STATUS, REQUEST_TYPE } from "@/lib/labels";
import { renderRichText } from "@/lib/rich-text-server";
import { deleteRequest } from "@/lib/actions/collab";
import { ActionButton, Attachments } from "@/components/forms";
import { RichTextView } from "@/components/rich-text";
import { Avatar, Badge, Card, CardHeader } from "@/components/ui";
import { RequestUpdateForm } from "./request-forms";

type Detail = NonNullable<Awaited<ReturnType<typeof getRequestDetail>>>;
type Status = keyof typeof REQUEST_STATUS;
type FileItem = Parameters<typeof Attachments>[0]["files"][number];

function StatusChip({ status }: { status: Status }) {
  return (
    <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap ${REQUEST_STATUS[status].cls}`}>
      {REQUEST_STATUS[status].label}
    </span>
  );
}

/** Detalle de una solicitud: encabezado, detalle, archivos e hilo de seguimiento (pensado primero para el celular) */
export function RequestDetailView({
  r,
  files,
  statusOptions,
  canDelete,
  canEdit,
}: {
  r: Detail;
  files: FileItem[];
  statusOptions: Status[];
  canDelete: boolean;
  /** Quien la envió puede editarla */
  canEdit: boolean;
}) {
  return (
    <div className="mx-auto max-w-4xl space-y-5 sm:space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link href="/solicitudes" className="-ml-1 inline-flex items-center gap-1.5 rounded-md p-1 text-sm text-zinc-500 hover:text-zinc-800">
          <ArrowLeft className="size-4" /> Solicitudes
        </Link>
        <div className="flex items-center gap-2">
        {canEdit && (
          <Link
            href={`/solicitudes/${r.id}/editar`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
            title="Editar"
          >
            <Pencil className="size-4" /> <span className="hidden sm:inline">Editar</span>
          </Link>
        )}
        {canDelete && (
          <ActionButton
            action={deleteRequest.bind(null, r.id)}
            confirm="¿Eliminar esta solicitud con todo su seguimiento? No se puede deshacer."
            className="rounded-lg border border-red-200 px-2.5 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50"
            title="Eliminar"
          >
            <Trash2 className="size-4" /> <span className="hidden sm:inline">Eliminar</span>
          </ActionButton>
        )}
        </div>
      </div>

      {/* Encabezado */}
      <div>
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Badge>{REQUEST_TYPE[r.type]}</Badge>
          <StatusChip status={r.status} />
        </div>
        <h1 className="text-xl font-semibold tracking-tight break-words text-zinc-900 sm:text-2xl">{r.title}</h1>
        <dl className="mt-3 grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-2 text-sm">
          <dt className="pt-0.5 text-zinc-500">De</dt>
          <dd className="flex min-w-0 flex-wrap gap-1">
            {r.fromAreaName ? (
              <Badge color={r.fromAreaColor ?? undefined}>{r.fromAreaName}</Badge>
            ) : (
              <span className="text-zinc-700">{r.creatorName ?? "—"}</span>
            )}
          </dd>
          <dt className="pt-0.5 text-zinc-500">Para</dt>
          <dd className="flex min-w-0 flex-wrap gap-1">
            {r.recipients.length ? (
              r.recipients.map((x) => (
                <Badge key={x.key} color={x.color ?? undefined}>
                  {x.name}
                </Badge>
              ))
            ) : (
              <span className="text-zinc-700">—</span>
            )}
          </dd>
          {r.dueDate && (
            <>
              <dt className="text-zinc-500">Fecha</dt>
              <dd className="text-zinc-700">Para el {formatKey(r.dueDate, { day: "numeric", month: "long" })}</dd>
            </>
          )}
        </dl>
      </div>

      {/* En el celular: detalle → seguimiento → archivos. En pantalla grande, archivos a la derecha */}
      <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-3">
        <Card className="p-4 sm:p-5 lg:col-span-2">
          <p className="mb-3 text-xs text-zinc-500">
            Enviada por <span className="font-medium text-zinc-700">{r.creatorName ?? "—"}</span> · {formatDateTime(r.createdAt)}
          </p>
          {r.description ? (
            <RichTextView html={renderRichText(r.description)} />
          ) : (
            <p className="text-sm text-zinc-500">Sin detalle.</p>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title={`Seguimiento${r.timeline.length ? ` (${r.timeline.length})` : ""}`}
            className="px-4 sm:px-5"
          />
          <ol className="space-y-4 px-4 py-4 sm:px-5">
            {r.timeline.length === 0 && <li className="text-sm text-zinc-500">Aún no hay actualizaciones.</li>}
            {r.timeline.map((c) =>
              c.content ? (
                <li key={c.id} className="flex gap-2.5 sm:gap-3">
                  <Avatar name={c.fullName ?? "?"} src={c.avatarUrl} size={30} className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-sm font-medium text-zinc-900">{c.fullName ?? "Alguien"}</span>
                      <span className="text-xs text-zinc-400">{formatDateTime(c.createdAt)}</span>
                    </div>
                    {c.statusChange && (
                      <p className="mt-1 text-xs text-zinc-500">
                        Cambió el estado a <StatusChip status={c.statusChange} />
                      </p>
                    )}
                    <div className="mt-1.5 rounded-lg rounded-tl-sm bg-zinc-50 px-3 py-2">
                      <RichTextView html={renderRichText(c.content)} />
                    </div>
                  </div>
                </li>
              ) : (
                // Solo cambio de estado: una línea compacta
                <li key={c.id} className="flex items-center gap-2.5 sm:gap-3">
                  <Avatar name={c.fullName ?? "?"} src={c.avatarUrl} size={30} />
                  <p className="min-w-0 flex-1 text-xs leading-relaxed text-zinc-500">
                    <span className="font-medium text-zinc-700">{c.fullName ?? "Alguien"}</span> cambió el estado a{" "}
                    {c.statusChange && <StatusChip status={c.statusChange} />}
                    <span className="ml-1.5 whitespace-nowrap text-zinc-400">{formatDateTime(c.createdAt)}</span>
                  </p>
                </li>
              )
            )}
          </ol>
          <div className="border-t border-zinc-100 p-4 sm:p-5">
            <RequestUpdateForm requestId={r.id} currentStatus={r.status} statusOptions={statusOptions} />
          </div>
        </Card>

        <Card className="h-fit lg:col-start-3 lg:row-span-2 lg:row-start-1">
          <CardHeader title={`Archivos${files.length ? ` (${files.length})` : ""}`} className="px-4 sm:px-5" />
          <div className="p-4">
            <Attachments entityType="request" entityId={r.id} files={files} canUpload />
          </div>
        </Card>
      </div>
    </div>
  );
}
