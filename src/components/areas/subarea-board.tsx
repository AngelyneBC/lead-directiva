import Link from "next/link";
import { Plus, Star, Users } from "lucide-react";
import { canCreateTaskIn, canManageSubareas, type SessionUser } from "@/lib/auth/permissions";
import type { SubareaItem } from "@/lib/queries/subareas";
import type { TaskListItem } from "@/lib/queries/tasks";
import { Avatar, Card, CardHeader } from "@/components/ui";
import { DueBadge } from "@/components/tasks/task-ui";

type Area = { id: string; name: string; slug: string; color: string };

/**
 * Panel de inicio: subáreas de las áreas del usuario, con su gente y sus tareas abiertas.
 * Cada subárea tiene "+ Tarea", que abre el formulario con la subárea y sus integrantes ya elegidos.
 */
export function SubareaBoard({
  user,
  areas,
  subareas,
  tasks,
}: {
  user: SessionUser;
  areas: Area[];
  subareas: SubareaItem[];
  tasks: TaskListItem[];
}) {
  const shown = areas.filter((a) => subareas.some((s) => s.areaId === a.id) || canManageSubareas(user, a.id));
  if (shown.length === 0) return null;

  return (
    <>
      {shown.map((area) => {
        const subs = subareas
          .filter((s) => s.areaId === area.id)
          // Primero la subárea de la persona
          .sort((a, b) => Number(isMember(b, user.id)) - Number(isMember(a, user.id)));
        const canTask = canCreateTaskIn(user, area.id);
        const canManage = canManageSubareas(user, area.id);

        return (
          <Card key={area.id}>
            <CardHeader
              title={
                <span className="inline-flex items-center gap-2">
                  <span className="size-2.5 rounded-full" style={{ backgroundColor: area.color }} />
                  Subáreas · {area.name}
                </span>
              }
              action={
                <Link href={`/areas/${area.slug}#subareas`} className="text-xs font-medium text-brand-700 hover:underline">
                  {canManage ? "Editar subáreas" : "Ver área"}
                </Link>
              }
            />
            {subs.length === 0 ? (
              <div className="px-4 sm:px-5 py-6 text-sm text-zinc-500">
                Tu área aún no tiene subáreas.{" "}
                <Link href={`/areas/${area.slug}#subareas`} className="font-medium text-brand-700 hover:underline">
                  Créalas aquí
                </Link>{" "}
                para repartir funciones y asignar tareas por subárea.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
                {subs.map((s) => {
                  const mine = isMember(s, user.id);
                  const open = tasks.filter((t) => t.subareaId === s.id);
                  const lead = s.members.find((m) => m.isLead);
                  return (
                    <div
                      key={s.id}
                      className={`flex flex-col rounded-lg border p-3.5 ${mine ? "border-brand-300 bg-brand-50/40" : "border-zinc-200"}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-zinc-900">{s.name}</p>
                          {s.purpose && <p className="line-clamp-1 text-xs text-zinc-500">{s.purpose}</p>}
                        </div>
                        {mine && (
                          <span className="shrink-0 rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-semibold text-brand-700">
                            Tu subárea
                          </span>
                        )}
                      </div>

                      {/* Integrantes */}
                      <div className="mt-2.5 flex items-center gap-2">
                        {s.members.length > 0 ? (
                          <div className="flex -space-x-1.5">
                            {s.members.slice(0, 5).map((m) => (
                              <span key={m.userId} title={m.fullName + (m.isLead ? " (encargada)" : "")}>
                                <Avatar name={m.fullName} src={m.avatarUrl} size={24} />
                              </span>
                            ))}
                          </div>
                        ) : (
                          <Users className="size-4 text-zinc-300" />
                        )}
                        <p className="min-w-0 truncate text-xs text-zinc-500">
                          {s.members.map((m) => m.fullName.split(" ")[0]).join(", ") || "Sin integrantes"}
                          {s.open > 0 && <span className="text-zinc-400"> · {s.open} por asignar</span>}
                        </p>
                      </div>
                      {lead && (
                        <p className="mt-1 flex items-center gap-1 text-[11px] text-zinc-500">
                          <Star className="size-3 fill-amber-400 text-amber-400" /> Encargada: {lead.fullName}
                        </p>
                      )}

                      {/* Tareas abiertas */}
                      <div className="mt-3 flex-1 border-t border-zinc-100 pt-2.5">
                        <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-zinc-400 uppercase">
                          Tareas abiertas ({open.length})
                        </p>
                        {open.length === 0 ? (
                          <p className="text-xs text-zinc-400">Sin tareas pendientes.</p>
                        ) : (
                          <ul className="space-y-1">
                            {open.slice(0, 3).map((t) => (
                              <li key={t.id} className="flex items-center justify-between gap-2">
                                <Link href={`/tareas/${t.id}`} className="min-w-0 truncate text-xs text-zinc-700 hover:text-brand-700">
                                  {t.title}
                                </Link>
                                <DueBadge due={t.dueDate} status={t.status} />
                              </li>
                            ))}
                            {open.length > 3 && <li className="text-[11px] text-zinc-400">y {open.length - 3} más</li>}
                          </ul>
                        )}
                      </div>

                      {canTask && (
                        <Link
                          href={`/tareas/nueva?subarea=${s.id}`}
                          className="mt-3 inline-flex items-center justify-center gap-1 rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:border-brand-300 hover:text-brand-700"
                        >
                          <Plus className="size-3.5" /> Tarea para {s.name}
                        </Link>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        );
      })}
    </>
  );
}

function isMember(s: SubareaItem, userId: string) {
  return s.members.some((m) => m.userId === userId);
}
