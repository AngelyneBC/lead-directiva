"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  addCalendarAccess,
  createPrivateCalendar,
  purgeNotifications,
  saveArea,
  saveUser,
  updateCalendar,
} from "@/lib/actions/admin";
import { SubmitButton } from "@/components/forms";
import { PasswordField } from "@/components/auth/password-field";
import { FormError } from "@/components/ui";
import { AREA_ROLES, ASSIGNABLE_ROLES, CAPABILITIES, defaultCapsFor, ROLE_LABELS } from "@/lib/auth/permissions";
import { ACCESS_LEVEL, PURGE_WEEKS } from "@/lib/labels";
import type { UserRole } from "@/types";

type Area = { id: string; name: string; color: string };

/* ───────────── Usuario ───────────── */

export function UserForm({
  areas,
  values,
}: {
  areas: Area[];
  values: {
    id?: string;
    email: string;
    fullName: string;
    title: string;
    roles: { role: UserRole; areaId: string | null }[];
    overrides: Record<string, "grant" | "revoke">;
  };
}) {
  const [state, action] = useActionState(saveUser, undefined);
  const [roles, setRoles] = useState(values.roles.length ? values.roles : [{ role: "miembro" as UserRole, areaId: areas[0]?.id ?? null }]);
  const defaults = defaultCapsFor(roles.map((r) => r.role));

  return (
    <form action={action} className="space-y-6">
      {values.id && <input type="hidden" name="id" value={values.id} />}
      <div className="card grid grid-cols-1 gap-5 p-5 sm:grid-cols-2 sm:p-6">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="email">Correo</label>
          <input id="email" name="email" type="email" required defaultValue={values.email} className="field" placeholder="nombre@correo.com" />
          <p className="mt-1 text-xs text-zinc-500">
            Con este correo podrá entrar de dos formas: con su cuenta de Google (si es un Gmail o un correo que usa Google) o
            con su contraseña.
          </p>
        </div>
        <div>
          <label className="label" htmlFor="fullName">Nombre completo</label>
          <input id="fullName" name="fullName" required defaultValue={values.fullName} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="title">Cargo (opcional)</label>
          <input id="title" name="title" defaultValue={values.title} className="field" placeholder="Ej. Directora de Marketing" />
        </div>
      </div>

      <div className="card p-5 sm:p-6">
        <label className="label" htmlFor="tempPassword">
          {values.id ? "Nueva contraseña temporal (opcional)" : "Contraseña temporal (opcional)"}
        </label>
        <div className="sm:w-80">
          <PasswordField id="tempPassword" name="tempPassword" autoComplete="new-password" required={false} minLength={8} />
        </div>
        <p className="mt-1.5 text-xs text-zinc-500">
          {values.id
            ? "Déjala vacía para no cambiar nada. Si escribes una, reemplaza la que tenga: cierra sus sesiones abiertas y tendrá que elegir una nueva al entrar."
            : "Déjala vacía si solo entrará con Google (después puede crear su contraseña en “Mi cuenta”). Si pones una, pásasela en persona: al entrar tendrá que cambiarla por una suya."}
        </p>
      </div>

      <div className="card p-5 sm:p-6">
        <p className="label">Roles</p>
        <p className="mb-3 text-xs text-zinc-500">Una persona puede tener varios roles (ej. Líder de un área y Miembro de otra).</p>
        <div className="space-y-2">
          {roles.map((r, i) => (
            <div key={i} className="flex flex-col gap-2 sm:flex-row">
              <select
                name="role"
                value={r.role}
                onChange={(e) => {
                  const role = e.target.value as UserRole;
                  setRoles((rs) => rs.map((x, j) => (j === i ? { role, areaId: AREA_ROLES.includes(role) ? (x.areaId ?? areas[0]?.id ?? null) : null } : x)));
                }}
                className="field sm:w-56"
              >
                {ASSIGNABLE_ROLES.map((role) => (
                  <option key={role} value={role}>{ROLE_LABELS[role]}</option>
                ))}
              </select>
              {AREA_ROLES.includes(r.role) ? (
                <select
                  name="roleArea"
                  value={r.areaId ?? ""}
                  onChange={(e) => setRoles((rs) => rs.map((x, j) => (j === i ? { ...x, areaId: e.target.value } : x)))}
                  className="field flex-1"
                >
                  {areas.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              ) : (
                <>
                  <input type="hidden" name="roleArea" value="" />
                  <span className="flex flex-1 items-center px-1 text-sm text-zinc-400">Toda la organización</span>
                </>
              )}
              <button
                type="button"
                onClick={() => setRoles((rs) => rs.filter((_, j) => j !== i))}
                disabled={roles.length === 1}
                className="self-start rounded-lg p-2 text-zinc-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30 sm:self-center"
                aria-label="Quitar rol"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setRoles((rs) => [...rs, { role: "miembro", areaId: areas[0]?.id ?? null }])}
          className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline"
        >
          <Plus className="size-4" /> Agregar rol
        </button>
      </div>

      <div className="card p-5 sm:p-6">
        <p className="label">Permisos personalizados</p>
        <p className="mb-4 text-xs text-zinc-500">Por defecto se aplican los permisos del rol. Puedes dar o quitar permisos puntuales a esta persona.</p>
        <ul className="divide-y divide-zinc-100">
          {CAPABILITIES.map((c) => (
            <li key={c.key} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-sm text-zinc-700">{c.label}</span>
              <select name={`cap_${c.key}`} defaultValue={values.overrides[c.key] ?? "default"} className="field sm:w-56">
                <option value="default">Según rol ({defaults.has(c.key) ? "sí" : "no"})</option>
                <option value="grant">Permitir</option>
                <option value="revoke">No permitir</option>
              </select>
            </li>
          ))}
        </ul>
      </div>

      <FormError message={state?.error} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
        {!values.id && (
          <label className="flex items-center gap-2 text-sm text-zinc-700 sm:mr-auto">
            <input type="checkbox" name="sendWelcome" defaultChecked className="size-4 rounded border-zinc-300" />
            Avisarle por correo que ya tiene acceso
          </label>
        )}
        <div className="flex justify-end gap-2">
          <Link href="/admin/usuarios" className="rounded-lg px-4 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100">Cancelar</Link>
          <SubmitButton pendingText="Guardando…">{values.id ? "Guardar cambios" : "Dar acceso"}</SubmitButton>
        </div>
      </div>
    </form>
  );
}

/* ───────────── Área ───────────── */

export function AreaForm({
  area,
}: {
  area?: { id: string; name: string; color: string; description: string | null; sortOrder: number; isActive: boolean };
}) {
  const [state, action] = useActionState(saveArea, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && !area) ref.current?.reset();
  }, [state, area]);
  return (
    <form ref={ref} action={action} className="flex flex-col gap-2 sm:flex-row sm:items-center">
      {area && <input type="hidden" name="id" value={area.id} />}
      {area && <input type="hidden" name="hasActive" value="1" />}
      <input type="color" name="color" defaultValue={area?.color ?? "#6366F1"} className="h-9 w-12 cursor-pointer rounded-lg border border-zinc-300 bg-white p-1" aria-label="Color" />
      <input name="name" required defaultValue={area?.name} placeholder="Nombre del área" className="field flex-1" />
      <input name="sortOrder" type="number" defaultValue={area?.sortOrder ?? 0} className="field sm:w-20" aria-label="Orden" title="Orden" />
      {area && (
        <label className="flex items-center gap-1.5 text-sm text-zinc-600">
          <input type="checkbox" name="isActive" defaultChecked={area.isActive} className="size-4 accent-brand-600" /> Activa
        </label>
      )}
      <SubmitButton variant={area ? "secondary" : "primary"} pendingText="…">
        {area ? "Guardar" : "Crear área"}
      </SubmitButton>
      {state?.error && <span className="text-sm text-red-600">{state.error}</span>}
      {state?.ok && area && <span className="text-xs text-emerald-600">Guardado</span>}
    </form>
  );
}

/* ───────────── Calendarios ───────────── */

export function PrivateCalendarForm() {
  const [state, action] = useActionState(createPrivateCalendar, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <div className="flex gap-2">
        <input type="color" name="color" defaultValue="#18181B" className="h-9 w-12 cursor-pointer rounded-lg border border-zinc-300 bg-white p-1" aria-label="Color" />
        <input name="name" required placeholder="Ej. Reuniones internas" className="field flex-1" />
      </div>
      <div>
        <p className="mb-1.5 text-xs text-zinc-500">Acceso inicial (pueden editar):</p>
        <div className="flex flex-wrap gap-3">
          {(["presidencia", "vicepresidencia", "admin"] as UserRole[]).map((r) => (
            <label key={r} className="flex items-center gap-1.5 text-sm text-zinc-700">
              <input type="checkbox" name="roles" value={r} className="size-4 accent-brand-600" /> {ROLE_LABELS[r]}
            </label>
          ))}
        </div>
      </div>
      <FormError message={state?.error} />
      <SubmitButton pendingText="Creando…">Crear calendario privado</SubmitButton>
    </form>
  );
}

export function CalendarEditForm({ cal }: { cal: { id: string; name: string; color: string | null; isActive: boolean } }) {
  const [state, action] = useActionState(updateCalendar, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={cal.id} />
      <input type="color" name="color" defaultValue={cal.color ?? "#6366F1"} className="h-8 w-10 cursor-pointer rounded-md border border-zinc-300 bg-white p-0.5" aria-label="Color" />
      <input name="name" defaultValue={cal.name} className="field h-8 flex-1 py-1" />
      <label className="flex items-center gap-1.5 text-xs text-zinc-600">
        <input type="checkbox" name="isActive" defaultChecked={cal.isActive} className="accent-brand-600" /> Activo
      </label>
      <SubmitButton variant="secondary" className="px-3 py-1 text-xs" pendingText="…">Guardar</SubmitButton>
      {state?.error && <span className="text-xs text-red-600">{state.error}</span>}
    </form>
  );
}

export function AccessForm({ calendarId, users }: { calendarId: string; users: { id: string; fullName: string }[] }) {
  const [state, action] = useActionState(addCalendarAccess, undefined);
  return (
    <form action={action} className="flex flex-col gap-2 sm:flex-row">
      <input type="hidden" name="calendarId" value={calendarId} />
      <select name="subject" required defaultValue="" className="field h-9 flex-1 py-1">
        <option value="" disabled>Persona o rol…</option>
        <optgroup label="Roles">
          {ASSIGNABLE_ROLES.map((r) => (
            <option key={r} value={`role:${r}`}>{ROLE_LABELS[r]} (todas)</option>
          ))}
        </optgroup>
        <optgroup label="Personas">
          {users.map((u) => (
            <option key={u.id} value={`user:${u.id}`}>{u.fullName}</option>
          ))}
        </optgroup>
      </select>
      <select name="level" defaultValue="ver" className="field h-9 py-1 sm:w-36">
        {(Object.keys(ACCESS_LEVEL) as (keyof typeof ACCESS_LEVEL)[]).map((l) => (
          <option key={l} value={l}>{ACCESS_LEVEL[l]}</option>
        ))}
      </select>
      <SubmitButton variant="secondary" className="h-9 py-1" pendingText="…">Dar acceso</SubmitButton>
      {state?.error && <span className="text-xs text-red-600">{state.error}</span>}
    </form>
  );
}

/* ───────────── Limpieza de notificaciones ───────────── */

export function PurgeNotificationsForm() {
  const [state, action] = useActionState(purgeNotifications, undefined);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm("¿Eliminar estas notificaciones de la base de datos? No se puede deshacer.")) e.preventDefault();
      }}
      className="space-y-4"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-zinc-700">Antigüedad</span>
          <select name="weeks" defaultValue="4" className="field">
            {PURGE_WEEKS.map((w) => (
              <option key={w} value={w}>
                Más de {w} semana{w > 1 ? "s" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-zinc-700">Cuáles</span>
          <select name="scope" defaultValue="read" className="field">
            <option value="read">Solo las leídas</option>
            <option value="all">Todas (leídas y sin leer)</option>
          </select>
        </label>
      </div>
      <FormError message={state?.error} />
      {state?.ok && state.message && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{state.message}</p>
      )}
      <SubmitButton pendingText="Limpiando…" className="bg-red-600 hover:bg-red-700">
        <Trash2 className="size-4" /> Limpiar notificaciones
      </SubmitButton>
    </form>
  );
}
