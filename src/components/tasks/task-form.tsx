"use client";

import Link from "next/link";
import { useActionState } from "react";
import { saveTask } from "@/lib/actions/tasks";
import { SubmitButton, UserPicker, type PickerUser } from "@/components/forms";
import { FormError } from "@/components/ui";
import { TASK_PRIORITY, TASK_STATUS } from "@/lib/labels";
import type { TaskPriority, TaskStatus } from "@/types";

export type TaskFormValues = {
  id?: string;
  parentTaskId?: string;
  title: string;
  description: string;
  areaId: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string;
  isPrivate: boolean;
  assignees: string[];
};

export function TaskForm({
  values,
  areas,
  users,
  teams = [],
  cancelHref,
}: {
  values: TaskFormValues;
  areas: { id: string; name: string }[];
  users: PickerUser[];
  teams?: { id: string; name: string }[];
  cancelHref: string;
}) {
  const [state, action] = useActionState(saveTask, undefined);
  return (
    <form action={action} className="space-y-6">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      {values.parentTaskId && <input type="hidden" name="parentTaskId" value={values.parentTaskId} />}

      <div className="card space-y-5 p-5 sm:p-6">
        <div>
          <label className="label" htmlFor="title">Título</label>
          <input id="title" name="title" required defaultValue={values.title} className="field text-base" placeholder="¿Qué hay que hacer?" />
        </div>
        <div>
          <label className="label" htmlFor="description">Descripción</label>
          <textarea id="description" name="description" rows={4} defaultValue={values.description} className="field" placeholder="Detalles, enlaces, criterios de terminado…" />
        </div>
        <div>
          <p className="label">Asignar a</p>
          <UserPicker users={users} name="assignees" defaultValue={values.assignees} placeholder="Buscar personas de tu equipo…" teams={teams} />
        </div>
      </div>

      <div className="card grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
        {!values.parentTaskId && (
          <div>
            <label className="label" htmlFor="areaId">Área</label>
            <select id="areaId" name="areaId" defaultValue={values.areaId} className="field">
              <option value="">Sin área (personal / general)</option>
              {areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label className="label" htmlFor="dueDate">Fecha límite</label>
          <input id="dueDate" type="date" name="dueDate" defaultValue={values.dueDate} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="priority">Prioridad</label>
          <select id="priority" name="priority" defaultValue={values.priority} className="field">
            {(Object.keys(TASK_PRIORITY) as TaskPriority[]).map((p) => (
              <option key={p} value={p}>
                {TASK_PRIORITY[p].label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="status">Estado</label>
          <select id="status" name="status" defaultValue={values.status} className="field">
            {(Object.keys(TASK_STATUS) as TaskStatus[]).map((s) => (
              <option key={s} value={s}>
                {TASK_STATUS[s].label}
              </option>
            ))}
          </select>
        </div>
        {!values.parentTaskId && (
          <label className="flex items-start gap-2.5 sm:col-span-2">
            <input type="checkbox" name="isPrivate" defaultChecked={values.isPrivate} className="mt-0.5 size-4 accent-brand-600" />
            <span>
              <span className="block text-sm font-medium text-zinc-800">Tarea privada</span>
              <span className="block text-xs text-zinc-500">Solo la ven quien la crea, las personas asignadas, líderes del área y la directiva.</span>
            </span>
          </label>
        )}
      </div>

      <FormError message={state?.error} />
      <div className="flex items-center justify-end gap-2">
        <Link href={cancelHref} className="rounded-lg px-4 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100">
          Cancelar
        </Link>
        <SubmitButton pendingText="Guardando…">{values.id ? "Guardar cambios" : "Crear tarea"}</SubmitButton>
      </div>
    </form>
  );
}
