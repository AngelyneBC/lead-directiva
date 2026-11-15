import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarClock, Copy, Flag, Lock, Pencil, Trash2, UserRound } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getTaskDetail } from "@/lib/queries/tasks";
import { deleteTask, deleteTaskComment, duplicateTask } from "@/lib/actions/tasks";
import { canCreateTaskIn } from "@/lib/auth/permissions";
import { formatDateTime, formatKey, formatRelative } from "@/lib/dates";
import { TASK_PRIORITY } from "@/lib/labels";
import { ReviewBox } from "@/components/tasks/review-box";
import { ActionButton, Attachments } from "@/components/forms";
import { Avatar, Badge, ButtonLink, Card, CardHeader } from "@/components/ui";
import { DoneToggle, DueBadge, StatusSelect, TaskList } from "@/components/tasks/task-ui";
import { CommentForm, SubtaskForm } from "@/components/tasks/task-detail";

export default async function TaskPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await requireUser();
  const t = await getTaskDetail(user, id);
  if (!t) notFound();

  const done = t.subtasks.filter((s) => s.status === "completado").length;
  const openSubtasks = t.subtasks.filter((s) => s.status !== "completado" && s.status !== "cancelado").length;

  // En revisión: quién la marcó como completada (último cambio a "En revisión") y quién la aprueba
  const marked = t.history.find((h) => h.summary.endsWith("a En revisión"));
  const markedByMe = marked?.userId === user.id;
  const approver = t.createdBy === user.id ? "ti" : (t.creatorName ?? "quien la asignó");
  const reviewText = t.canClose
    ? `${marked ? `${markedByMe ? "La marcaste" : `${marked.fullName} la marcó`} como completada` : "Está lista para revisión"}. Revísala: al aprobarla se cierra; si falta algo, devuélvela con un comentario.`
    : markedByMe
      ? `La marcaste como completada y está en revisión. Se cerrará cuando ${approver} la apruebe.`
      : `${marked ? `${marked.fullName} la marcó como completada` : "Está en revisión"}. Espera la aprobación de ${approver}.`;
  // Duplicar: solo tareas principales, en un área donde puede crear tareas
  const canDuplicate = t.canDuplicate && canCreateTaskIn(user, t.areaId);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link
        href={t.parent ? `/tareas/${t.parent.id}` : "/tareas"}
        className="inline-flex items-center gap-1.5 text-sm text-zinc-500 hover:text-zinc-800"
      >
        <ArrowLeft className="size-4" /> {t.parent ? t.parent.title : "Tareas"}
      </Link>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            {t.areaName && <Badge color={t.areaColor ?? undefined}>{t.areaName}</Badge>}
            {t.subareaName && <Badge>Subárea · {t.subareaName}</Badge>}
            {t.parent && <Badge>Subtarea</Badge>}
            {t.isPrivate && (
              <Badge>
                <Lock className="size-3" /> Privada
              </Badge>
            )}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight break-words">{t.title}</h1>
        </div>
        {(t.canManage || t.canDelete || canDuplicate) && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {canDuplicate && (
              <ActionButton
                action={duplicateTask.bind(null, id)}
                title="Crear una copia (con sus subtareas) para reasignarla"
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
              >
                <Copy className="size-4" /> Duplicar
              </ActionButton>
            )}
            {t.canManage && (
              <ButtonLink href={`/tareas/${id}/editar`} variant="secondary">
                <Pencil className="size-4" /> Editar
              </ButtonLink>
            )}
            {t.canDelete && (
            <ActionButton
              action={deleteTask.bind(null, id)}
              confirm={t.subtasks.length ? "¿Eliminar esta tarea y sus subtareas?" : "¿Eliminar esta tarea?"}
              className="rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
            >
              <Trash2 className="size-4" /> Eliminar
            </ActionButton>
            )}
          </div>
        )}
      </div>

      {/* Si te la asignaron: un solo paso, marcarla como completada (la aprueba quien la creó) */}
      {t.canWork && !t.canClose && t.status !== "completado" && t.status !== "cancelado" && t.status !== "en_revision" && (
        <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-zinc-600">
            ¿Ya la terminaste? Márcala como completada y le avisamos a {t.creatorName ?? "quien te la asignó"} para que la apruebe.
          </p>
          <DoneToggle id={id} status={t.status} canClose={false} openSubtasks={openSubtasks} withLabel />
        </div>
      )}

      {t.status === "en_revision" && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-amber-900">
            {reviewText}
          </p>
          {t.canClose ? (
            <ReviewBox taskId={id} />
          ) : (
            t.canWork && <DoneToggle id={id} status={t.status} canClose={false} withLabel />
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {t.description && (
            <Card className="p-5 text-sm leading-relaxed whitespace-pre-wrap text-zinc-700">{t.description}</Card>
          )}

          {!t.parent && (
            <Card>
              <CardHeader
                title="Subtareas"
                action={
                  t.subtasks.length ? (
                    <span className="text-xs text-zinc-500 tabular-nums">
                      {done}/{t.subtasks.length}
                    </span>
                  ) : null
                }
              />
              {t.subtasks.length > 0 && (
                <>
                  <div className="h-1 bg-zinc-100">
                    <div className="h-1 bg-emerald-500 transition-all" style={{ width: `${(done / t.subtasks.length) * 100}%` }} />
                  </div>
                  <TaskList tasks={t.subtasks} showArea={false} />
                </>
              )}
              {t.canWork ? (
                <div className="border-t border-zinc-100">
                  <SubtaskForm parentId={id} />
                </div>
              ) : (
                t.subtasks.length === 0 && <p className="px-4 sm:px-5 py-4 text-sm text-zinc-500">Sin subtareas.</p>
              )}
            </Card>
          )}

          <Card>
            <CardHeader title={`Comentarios${t.comments.length ? ` (${t.comments.length})` : ""}`} />
            <div className="space-y-5 p-5">
              {t.comments.map((c) => (
                <div key={c.id} className="group flex gap-3">
                  <Avatar name={c.fullName} src={c.avatarUrl} size={32} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-sm font-medium text-zinc-900">{c.fullName}</span>
                      <span className="text-xs text-zinc-400">{formatRelative(c.createdAt)}</span>
                      {(c.userId === user.id || user.isAdmin) && (
                        <span className="ml-auto opacity-0 group-hover:opacity-100">
                          <ActionButton
                            action={deleteTaskComment.bind(null, c.id)}
                            success="Comentario eliminado."
                            confirm="¿Eliminar comentario?"
                            className="text-xs text-zinc-400 hover:text-red-600"
                          >
                            Eliminar
                          </ActionButton>
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-sm whitespace-pre-wrap text-zinc-700">{c.content}</p>
                  </div>
                </div>
              ))}
              <CommentForm taskId={id} />
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="divide-y divide-zinc-100">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="text-sm text-zinc-500">Estado</span>
              <StatusSelect id={id} value={t.status} disabled={!t.canWork} canClose={t.canClose} openSubtasks={openSubtasks} />
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="flex items-center gap-2 text-sm text-zinc-500">
                <Flag className="size-4" /> Prioridad
              </span>
              <span className={`rounded px-2 py-0.5 text-xs font-medium ${TASK_PRIORITY[t.priority].cls}`}>
                {TASK_PRIORITY[t.priority].label}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <span className="flex items-center gap-2 text-sm text-zinc-500">
                <CalendarClock className="size-4" /> Fecha límite
              </span>
              {t.dueDate ? (
                <span className="text-right">
                  <span className="block text-sm text-zinc-800">{formatKey(t.dueDate, { day: "numeric", month: "long", year: "numeric" })}</span>
                  <DueBadge due={t.dueDate} status={t.status} />
                </span>
              ) : (
                <span className="text-sm text-zinc-400">Sin fecha</span>
              )}
            </div>
            <div className="px-4 py-3">
              <span className="mb-2 flex items-center gap-2 text-sm text-zinc-500">
                <UserRound className="size-4" /> Asignada a
              </span>
              {t.assignees.length === 0 ? (
                <p className="text-sm text-zinc-400">Nadie</p>
              ) : (
                <ul className="space-y-2">
                  {t.assignees.map((a) => (
                    <li key={a.id} className="flex items-center gap-2">
                      <Avatar name={a.fullName} src={a.avatarUrl} size={24} />
                      <span className="truncate text-sm text-zinc-800">{a.fullName}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Archivos" />
            <div className="p-4">
              <Attachments entityType="task" entityId={id} files={t.files} canUpload={t.canWork} />
            </div>
          </Card>

          <Card>
            <CardHeader title="Historial" />
            <ul className="space-y-2.5 p-4">
              {t.history.map((h) => (
                <li key={h.id} className="text-xs text-zinc-500">
                  <span className="font-medium text-zinc-700">{h.fullName ?? "Alguien"}</span> {h.summary}
                  <span className="block text-zinc-400">{formatDateTime(h.createdAt)}</span>
                </li>
              ))}
              <li className="text-xs text-zinc-400">
                Creada {t.creatorName ? `por ${t.creatorName} ` : ""}el {formatDateTime(t.createdAt)}
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
