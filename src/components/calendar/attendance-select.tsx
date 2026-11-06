"use client";

import { useOptimistic, useTransition } from "react";
import { setAttendance } from "@/lib/actions/events";
import { ATTENDANCE } from "@/lib/labels";
import { cn } from "@/lib/utils";

export function AttendanceSelect({
  eventId,
  userId,
  value,
}: {
  eventId: string;
  userId: string;
  value: keyof typeof ATTENDANCE | null;
}) {
  const [pending, start] = useTransition();
  const [current, setCurrent] = useOptimistic(value ?? "");
  return (
    <select
      value={current}
      disabled={pending}
      onChange={(e) => {
        const v = e.target.value;
        start(async () => {
          setCurrent(v as typeof current);
          await setAttendance(eventId, userId, v);
        });
      }}
      className={cn(
        "rounded-md border-0 py-1 pr-7 pl-2 text-xs font-medium ring-1 ring-zinc-200 focus:ring-2 focus:ring-brand-500",
        current ? ATTENDANCE[current as keyof typeof ATTENDANCE].cls : "bg-white text-zinc-500"
      )}
    >
      <option value="">Sin registrar</option>
      {(Object.keys(ATTENDANCE) as (keyof typeof ATTENDANCE)[]).map((k) => (
        <option key={k} value={k}>
          {ATTENDANCE[k].label}
        </option>
      ))}
    </select>
  );
}
