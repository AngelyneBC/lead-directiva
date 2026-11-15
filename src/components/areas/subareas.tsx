"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { Pencil, Plus, Star, Trash2 } from "lucide-react";
import { deleteSubarea, saveSubarea } from "@/lib/actions/subareas";
import {
  ActionButton,
  SubmitButton,
  UserPicker,
  type PickerUser,
} from "@/components/forms";
import { Avatar, FormError } from "@/components/ui";
import type { SubareaItem } from "@/lib/queries/subareas";

/** Colores de acento LEAD que se van alternando entre subáreas */
const ACCENTS = [
  { bar: "border-l-accent-pink", num: "bg-accent-pink" },
  { bar: "border-l-accent-magenta", num: "bg-accent-magenta" },
  { bar: "border-l-accent-purple", num: "bg-accent-purple" },
  { bar: "border-l-brand-600", num: "bg-brand-600" },
];

type Props = {
  areaId: string;
  subareas: SubareaItem[];
  /** Integrantes del área (para asignar) */
  members: PickerUser[];
  canManage: boolean;
  /** Puede crear tareas en el área */
  canTask?: boolean;
};

export function Subareas({
  areaId,
  subareas,
  members,
  canManage,
  canTask = false,
}: Props) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const assigned = new Set(
    subareas.flatMap((s) => s.members.map((m) => m.userId)),
  );
  const unassigned = members.filter((m) => !assigned.has(m.id));

  return (
    <div className="space-y-4">
      {subareas.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-zinc-200">
          <table className="w-full min-w-[420px] text-sm">
            <thead className="bg-brand-50 text-left text-xs text-brand-800">
              <tr>
                <th className="px-3 py-2 font-medium">Subárea</th>
                <th className="px-3 py-2 font-medium">Integrantes</th>
                <th className="w-16 px-3 py-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {subareas.map((s, i) => (
                <tr key={s.id} className="hover:bg-zinc-50/70">
                  <td className="px-3 py-2 font-medium text-zinc-800">
                    <span className={`mr-2 inline-block size-2 rounded-full align-middle ${ACCENTS[i % ACCENTS.length].num}`} />
                    {s.name}
                  </td>
                  <td className="px-3 py-2 text-zinc-600">
                    {s.members
                      .map((m) => m.fullName.split(" ")[0])
                      .join(", ") || "—"}
                    {s.open > 0 && (
                      <span className="text-zinc-400">
                        {" "}
                        y {s.open} por asignar
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <span className="inline-flex min-w-6 justify-center rounded-full bg-brand-50 px-1.5 text-xs font-semibold text-brand-800 tabular-nums">
                      {Math.max(s.slots ?? 0, s.members.length)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subareas.map((s, i) =>
        editing === s.id ? (
          <SubareaForm
            key={s.id}
            areaId={areaId}
            members={members}
            sub={s}
            onDone={() => setEditing(null)}
          />
        ) : (
          <article
            key={s.id}
            className={`rounded-lg border border-l-4 border-zinc-200 p-4 transition hover:shadow-sm ${ACCENTS[i % ACCENTS.length].bar}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="flex flex-wrap items-center gap-x-2 font-semibold text-brand-900">
                  <span
                    className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${ACCENTS[i % ACCENTS.length].num}`}
                  >
                    {i + 1}
                  </span>
                  {s.name}
                  {s.members.find((m) => m.isLead) && (
                    <span className="text-sm font-normal text-zinc-500">
                      · {s.members.find((m) => m.isLead)!.fullName.split(" ")[0]}
                    </span>
                  )}
                </h3>
                {s.purpose && (
                  <p className="mt-1 text-sm text-zinc-500 italic">
                    {s.purpose}
                  </p>
                )}
              </div>
              {(canManage || canTask) && (
                <div className="flex shrink-0 items-center gap-1">
                  {canTask && (
                    <Link
                      href={`/tareas/nueva?subarea=${s.id}`}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-xs font-medium text-zinc-700 hover:border-brand-300 hover:text-brand-700"
                    >
                      <Plus className="size-3.5" /> Tarea
                    </Link>
                  )}
                  {canManage && (
                    <>
                      <button
                        type="button"
                        onClick={() => setEditing(s.id)}
                        className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                        title="Editar subárea"
                      >
                        <Pencil className="size-4" />
                      </button>
                      <ActionButton
                        action={deleteSubarea.bind(null, s.id)}
                        confirm={`¿Eliminar la subárea “${s.name}”? Las integrantes siguen en el área.`}
                        className="rounded-md p-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                        title="Eliminar subárea"
                      >
                        <Trash2 className="size-4" />
                      </ActionButton>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {s.members.map((m) => (
                <span
                  key={m.userId}
                  className={`inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-0.5 text-xs ${m.isLead ? "bg-brand-50 font-medium text-brand-800 ring-1 ring-brand-200" : "bg-zinc-100 text-zinc-700"}`}
                >
                  <Avatar name={m.fullName} src={m.avatarUrl} size={20} />
                  {m.fullName}
                  {m.isLead && (
                    <Star
                      className="size-3 fill-amber-400 text-amber-400"
                      aria-label="Encargada"
                    />
                  )}
                </span>
              ))}
              {Array.from({ length: s.open }).map((_, k) => (
                <span
                  key={k}
                  className="rounded-full border border-dashed border-zinc-300 px-2.5 py-0.5 text-xs text-zinc-400"
                >
                  Por asignar
                </span>
              ))}
            </div>

            {s.responsibilities && (
              <ul className="mt-3 list-disc space-y-0.5 pl-5 text-sm text-zinc-700 marker:text-accent-magenta">
                {s.responsibilities
                  .split("\n")
                  .map((l) => l.replace(/^[-•*]\s*/, "").trim())
                  .filter(Boolean)
                  .map((l, k) => (
                    <li key={k}>{l}</li>
                  ))}
              </ul>
            )}
            {s.deliverable && (
              <p className="mt-3 rounded-md bg-brand-50/60 px-3 py-2 text-sm text-zinc-700">
                <span className="font-semibold text-brand-800">Entregable.</span>{" "}
                {s.deliverable}
              </p>
            )}
          </article>
        ),
      )}

      {subareas.length === 0 && !adding && (
        <p className="text-sm text-zinc-500">
          {canManage
            ? "Aún no hay subáreas. Crea los frentes de tu equipo y asigna a cada voluntaria."
            : "Esta área aún no tiene subáreas."}
        </p>
      )}

      {canManage && unassigned.length > 0 && subareas.length > 0 && (
        <p className="text-xs text-zinc-500">
          Sin subárea: {unassigned.map((u) => u.fullName).join(", ")}
        </p>
      )}

      {canManage &&
        (adding ? (
          <SubareaForm
            areaId={areaId}
            members={members}
            onDone={() => setAdding(false)}
          />
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-600 hover:border-zinc-400 hover:bg-zinc-50"
          >
            <Plus className="size-4" /> Nueva subárea
          </button>
        ))}
    </div>
  );
}

function SubareaForm({
  areaId,
  members,
  sub,
  onDone,
}: {
  areaId: string;
  members: PickerUser[];
  sub?: SubareaItem;
  onDone: () => void;
}) {
  const [state, action] = useActionState(saveSubarea, undefined);
  const [selected, setSelected] = useState<string[]>(
    sub?.members.map((m) => m.userId) ?? [],
  );
  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);

  return (
    <form
      action={action}
      className="space-y-4 rounded-lg border border-brand-200 bg-brand-50/30 p-4"
    >
      <input type="hidden" name="areaId" value={areaId} />
      {sub && <input type="hidden" name="id" value={sub.id} />}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_120px]">
        <div>
          <label className="label">Nombre de la subárea</label>
          <input
            name="name"
            required
            defaultValue={sub?.name}
            className="field"
            placeholder="Ej. Alianzas y Speakers"
          />
        </div>
        <div>
          <label className="label">Cupos</label>
          <input
            name="slots"
            type="number"
            min={0}
            max={100}
            defaultValue={sub?.slots ?? ""}
            className="field"
            placeholder="Ej. 2"
          />
        </div>
      </div>
      <div>
        <label className="label">Propósito</label>
        <input
          name="purpose"
          defaultValue={sub?.purpose ?? ""}
          className="field"
          placeholder="Ej. Puente entre la comunidad y el entorno profesional"
        />
      </div>
      <div>
        <label className="label">Integrantes</label>
        <UserPicker
          users={members}
          name="members"
          defaultValue={selected}
          placeholder="Elige voluntarias de tu área…"
          onChange={setSelected}
        />
      </div>
      <div>
        <label className="label">Encargada</label>
        <select
          name="lead"
          defaultValue={sub?.members.find((m) => m.isLead)?.userId ?? ""}
          className="field"
        >
          <option value="">Sin encargada</option>
          {members
            .filter((m) => selected.includes(m.id))
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.fullName}
              </option>
            ))}
        </select>
      </div>
      <div>
        <label className="label">Funciones (una por línea)</label>
        <textarea
          name="responsibilities"
          rows={4}
          defaultValue={sub?.responsibilities ?? ""}
          className="field"
          placeholder={
            "Busca, invita y confirma ponentes\nEnvía invitación formal y hace seguimiento"
          }
        />
      </div>
      <div>
        <label className="label">Entregable</label>
        <input
          name="deliverable"
          defaultValue={sub?.deliverable ?? ""}
          className="field"
          placeholder="Ej. Speaker confirmado con bio y foto 1 a 2 semanas antes de cada evento"
        />
      </div>
      <FormError message={state?.error} />
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onDone}
          className="rounded-lg px-3 py-2 text-sm font-medium text-zinc-600 hover:bg-zinc-100"
        >
          Cancelar
        </button>
        <SubmitButton>{sub ? "Guardar cambios" : "Crear subárea"}</SubmitButton>
      </div>
    </form>
  );
}
