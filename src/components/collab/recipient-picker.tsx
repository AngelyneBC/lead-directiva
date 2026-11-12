"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const DIRECTIVA_ROLE_NAMES: Record<string, string> = {
  vicepresidencia: "Vicepresidencia",
  chief_of_staff: "Chief of Staff",
  presidencia: "Presidencia",
};
/** VP y Chief of Staff tienen el mismo rango y van primero; Presidencia, después */
export const DIRECTIVA_ORDER = ["vicepresidencia", "chief_of_staff", "presidencia"];

/** Botón tipo píldora que se marca y desmarca (checkbox real para el formulario) */
export function Pill({
  name,
  value,
  checked,
  onToggle,
  children,
  color,
}: {
  name?: string;
  value?: string;
  checked: boolean;
  onToggle: () => void;
  children: ReactNode;
  color?: string | null;
}) {
  return (
    <label className="cursor-pointer select-none">
      <input type="checkbox" name={name} value={value} checked={checked} onChange={onToggle} className="peer sr-only" />
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500/40",
          checked ? "border-zinc-900 bg-zinc-900 text-white" : "border-zinc-200 text-zinc-600 hover:border-zinc-300"
        )}
      >
        {color && <span className="size-2 rounded-full" style={{ backgroundColor: color }} />}
        {children}
      </span>
    </label>
  );
}

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/**
 * Elegir varias áreas y/o roles de la directiva.
 * `orgWideLabel`: si se pasa, aparece la opción "toda la organización" (= no elegir nada).
 */
export function RecipientPicker({
  areas,
  roles,
  areaIds,
  selectedRoles,
  onChange,
  areaName = "areaIds",
  roleName = "roles",
  orgWideLabel,
  areasLabel = "Áreas",
  leaderAudience,
}: {
  /** Directiva Superior: opción "Líderes y sublíderes" de todas las áreas (sin voluntarias) */
  leaderAudience?: boolean;
  areas: { id: string; name: string; color?: string | null }[];
  roles: string[];
  areaIds: string[];
  selectedRoles: string[];
  onChange: (next: { areaIds: string[]; roles: string[] }) => void;
  areaName?: string;
  roleName?: string;
  orgWideLabel?: string;
  areasLabel?: string;
}) {
  const showLeaders = leaderAudience ?? roles.includes("lider");
  const DS = ["presidencia", "vicepresidencia", "chief_of_staff"];
  const LEADERS = ["lider", "sublider"];
  const hasAllDS = DS.every((r) => roles.includes(r));
  const allDS = DS.every((r) => selectedRoles.includes(r));
  const allLeaders = LEADERS.every((r) => selectedRoles.includes(r));
  const orderedRoles = roles.filter((r) => !LEADERS.includes(r)).sort((a, b) => DIRECTIVA_ORDER.indexOf(a) - DIRECTIVA_ORDER.indexOf(b));
  const nothing = areaIds.length === 0 && selectedRoles.length === 0;
  const allAreas = areas.length > 0 && areas.every((a) => areaIds.includes(a.id));

  return (
    <div className="space-y-3">
      {orgWideLabel && (
        <div className="flex flex-wrap gap-2">
          <Pill checked={nothing} onToggle={() => onChange({ areaIds: [], roles: [] })}>
            {orgWideLabel}
          </Pill>
        </div>
      )}
      {showLeaders && (
        <div>
          <p className="mb-1.5 text-xs font-medium tracking-wide text-zinc-500 uppercase">Equipos</p>
          <div className="flex flex-wrap gap-2">
            <Pill
              checked={allLeaders}
              onToggle={() =>
                onChange({
                  areaIds,
                  roles: allLeaders ? selectedRoles.filter((r) => !LEADERS.includes(r)) : [...new Set([...selectedRoles, ...LEADERS])],
                })
              }
            >
              Solo líderes y sublíderes (todas las áreas)
            </Pill>
            {allLeaders && LEADERS.map((r) => <input key={r} type="hidden" name={roleName} value={r} />)}
          </div>
        </div>
      )}
      {orderedRoles.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-medium tracking-wide text-zinc-500 uppercase">Directiva</p>
          <div className="flex flex-wrap gap-2">
            {hasAllDS && (
              <Pill
                checked={allDS}
                onToggle={() =>
                  onChange({
                    areaIds,
                    roles: allDS ? selectedRoles.filter((r) => !DS.includes(r)) : [...new Set([...selectedRoles, ...DS])],
                  })
                }
              >
                Directiva Superior
              </Pill>
            )}
            {orderedRoles.map((r) => (
              <Pill
                key={r}
                name={roleName}
                value={r}
                checked={selectedRoles.includes(r)}
                onToggle={() => onChange({ areaIds, roles: toggle(selectedRoles, r) })}
              >
                {DIRECTIVA_ROLE_NAMES[r] ?? r}
              </Pill>
            ))}
          </div>
        </div>
      )}
      {areas.length > 0 && (
        <div>
          <div className="mb-1.5 flex items-center gap-3">
            <p className="text-xs font-medium tracking-wide text-zinc-500 uppercase">{areasLabel}</p>
            {areas.length > 2 && (
              <button
                type="button"
                onClick={() => onChange({ areaIds: allAreas ? [] : areas.map((a) => a.id), roles: selectedRoles })}
                className="text-xs font-medium text-brand-600 hover:underline"
              >
                {allAreas ? "Quitar todas" : "Elegir todas"}
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {areas.map((a) => (
              <Pill
                key={a.id}
                name={areaName}
                value={a.id}
                color={a.color}
                checked={areaIds.includes(a.id)}
                onToggle={() => onChange({ areaIds: toggle(areaIds, a.id), roles: selectedRoles })}
              >
                {a.name}
              </Pill>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
