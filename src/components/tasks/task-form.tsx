"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { saveTask } from "@/lib/actions/tasks";
import { SubmitButton, UserPicker, type PickerUser } from "@/components/forms";
import { FormError } from "@/components/ui";
import { TASK_PRIORITY, TASK_STATUS } from "@/lib/labels";
import type { TaskPriority, TaskStatus } from "@/types";
import type { SubareaOption } from "@/lib/queries/subareas";
import { addDays, todayKey, weekdayMon } from "@/lib/dates";
import { cn } from "@/lib/utils";

export type TaskFormValues = {
  id?: string;
  parentTaskId?: string;
  title: string;
  description: string;
  areaId: string;
  subareaId?: string;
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
  subareas = [],
  cancelHref,
  lockArea = false,
  directivaAreaId,
}: {
  /** El área ya está definida (tarea creada desde un equipo, o la persona tiene una sola área): no se elige */
  lockArea?: boolean;
  /** Directiva Superior: sin subáreas y solo se asigna a líderes y sublíderes de los equipos */
  directivaAreaId?: string;
  values: TaskFormValues;
  areas: { id: string; name: string }[];
  users: PickerUser[];
  teams?: { id: string; name: string }[];
  subareas?: SubareaOption[];
  cancelHref: string;
}) {
  const [state, action] = useActionState(saveTask, undefined);
  const [areaId, setAreaId] = useState(values.areaId);
  const [subareaId, setSubareaId] = useState(values.subareaId ?? "");
  const [assignees, setAssignees] = useState<string[]>(values.assignees);
  const [pickerKey, setPickerKey] = useState(0);
  const isDirectiva = !!directivaAreaId && areaId === directivaAreaId;
  // Directiva Superior: primero sus integrantes (tareas propias: propuestas a revisar, reuniones…),
  // luego líderes y sublíderes con el nombre de su equipo
  const DS_LABEL = { presidencia: "Presidencia", vicepresidencia: "Vicepresidencia", chief_of_staff: "Chief of Staff" } as const;
  const DS_ORDER = ["presidencia", "vicepresidencia", "chief_of_staff"];
  const areaName = (id: string) => areas.find((a) => a.id === id)?.name;
  const pickable = isDirectiva
    ? [
        ...users
          .filter((u) => u.dsRole)
          .sort((a, b) => DS_ORDER.indexOf(a.dsRole!) - DS_ORDER.indexOf(b.dsRole!))
          .map((u) => ({ ...u, tag: DS_LABEL[u.dsRole!], group: "Directiva Superior" })),
        ...users
          .filter((u) => !u.dsRole && (u.leads || assignees.includes(u.id)))
          .map((u) => ({
            ...u,
            tag: (u.leadAreaIds ?? []).map(areaName).filter(Boolean).join(" · ") || undefined,
            group: "Líderes y sublíderes",
          }))
          .sort((a, b) => (a.tag ?? "").localeCompare(b.tag ?? "") || a.fullName.localeCompare(b.fullName)),
      ]
    : users;
  const areaSubs = isDirectiva ? [] : subareas.filter((s) => s.areaId === areaId);
  const lockedName = lockArea ? areas.find((a) => a.id === areaId)?.name : undefined;
  const sub = areaSubs.find((s) => s.id === subareaId);
  const pending = sub ? sub.memberIds.filter((id) => !assignees.includes(id) && users.some((u) => u.id === id)) : [];

  // Agrega personas a "Asignar a" (se vuelve a montar el selector con la nueva selección)
  const addPeople = (ids: string[]) => {
    const next = [...new Set([...assignees, ...ids.filter((id) => users.some((u) => u.id === id))])];
    setAssignees(next);
    setPickerKey((k) => k + 1);
  };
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
        {!values.parentTaskId && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="areaId">Área</label>
              {lockedName ? (
                <>
                  <input type="hidden" name="areaId" value={areaId} />
                  <p className="field flex items-center gap-2 bg-brand-50/60 font-medium text-brand-900">
                    <span className="size-2 rounded-full bg-accent-magenta" />
                    {lockedName}
                  </p>
                </>
              ) : (
              <select
                id="areaId"
                name="areaId"
                value={areaId}
                onChange={(e) => {
                  setAreaId(e.target.value);
                  setSubareaId("");
                }}
                className="field"
              >
                <option value="">Sin área (personal / general)</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              )}
            </div>
            {!isDirectiva && (
            <div>
              <label className="label" htmlFor="subareaId">Subárea</label>
              <select
                id="subareaId"
                name="subareaId"
                value={subareaId}
                disabled={areaSubs.length === 0}
                onChange={(e) => {
                  setSubareaId(e.target.value);
                  const s = areaSubs.find((x) => x.id === e.target.value);
                  if (s) addPeople(s.memberIds);
                }}
                className="field disabled:bg-zinc-50 disabled:text-zinc-400"
              >
                <option value="">{areaSubs.length ? "Toda el área" : "El área no tiene subáreas"}</option>
                {areaSubs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            )}
          </div>
        )}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="label">Asignar a</p>
            {sub && pending.length > 0 && (
              <button
                type="button"
                onClick={() => addPeople(sub.memberIds)}
                className="mb-1.5 text-xs font-medium text-brand-700 hover:underline"
              >
                + Agregar a toda la subárea {sub.name} ({pending.length})
              </button>
            )}
          </div>
          <UserPicker
            key={`${pickerKey}-${isDirectiva}`}
            users={pickable}
            name="assignees"
            defaultValue={assignees}
            placeholder={isDirectiva ? "Buscar en la directiva, líderes y sublíderes…" : "Buscar personas de tu equipo…"}
            teams={isDirectiva ? [] : teams}
            onChange={setAssignees}
          />
          {isDirectiva && (
            <p className="mt-1 text-xs text-zinc-500">
              Tareas propias de la directiva (propuestas por revisar, reuniones…) o para líderes y sublíderes de los equipos.
            </p>
          )}
          {sub && <p className="mt-1 text-xs text-zinc-500">Al elegir una subárea se agregan sus integrantes. Puedes quitar a quien no corresponda.</p>}
        </div>
      </div>

      <div className="card grid grid-cols-1 gap-5 p-5 sm:grid-cols-2 sm:p-6">
        <div className="sm:col-span-2">
          <DueDateField defaultValue={values.dueDate} />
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
            {/* Una tarea nueva empieza Pendiente o En proceso: la revisión y el cierre vienen después */}
            {(Object.keys(TASK_STATUS) as TaskStatus[])
              .filter((s) => values.id || s === "pendiente" || s === "en_proceso" || s === values.status)
              .map((s) => (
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

/** Fecha límite con atajos: Hoy, Mañana, Viernes, En 1 semana, Sin fecha */
function DueDateField({ defaultValue }: { defaultValue: string }) {
  const [value, setValue] = useState(defaultValue ?? "");
  const today = todayKey();
  // Próximo viernes (si hoy es viernes o fin de semana, el de la semana siguiente)
  const dow = weekdayMon(today); // 0 = lunes … 6 = domingo
  const friday = addDays(today, dow < 4 ? 4 - dow : 11 - dow);
  const quick = [
    { label: "Hoy", key: today },
    { label: "Mañana", key: addDays(today, 1) },
    { label: dow < 4 ? "Este viernes" : "Próximo viernes", key: friday },
    { label: "En 1 semana", key: addDays(today, 7) },
  ];
  return (
    <div>
      <label className="label" htmlFor="dueDate">Fecha límite</label>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          id="dueDate"
          type="date"
          name="dueDate"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="field sm:w-48"
        />
        <div className="flex flex-wrap gap-1.5">
          {quick.map((q) => (
            <button
              key={q.label}
              type="button"
              onClick={() => setValue(q.key)}
              aria-pressed={value === q.key}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                value === q.key
                  ? "border-brand-600 bg-brand-600 text-white"
                  : "border-zinc-300 bg-white text-zinc-700 hover:border-brand-300 hover:text-brand-700"
              )}
            >
              {q.label}
            </button>
          ))}
          {value && (
            <button
              type="button"
              onClick={() => setValue("")}
              className="rounded-full px-2.5 py-1.5 text-xs font-medium text-zinc-500 hover:bg-zinc-100"
            >
              Sin fecha
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
