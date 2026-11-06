"use client";

import { usePathname } from "next/navigation";
import { Tabs } from "@/components/ui";

const ITEMS = [
  { key: "/seguimiento", href: "/seguimiento", label: "Resumen" },
  { key: "/seguimiento/bitacora", href: "/seguimiento/bitacora", label: "Bitácora" },
  { key: "/seguimiento/agenda", href: "/seguimiento/agenda", label: "Agenda de la directiva" },
  { key: "/seguimiento/evolucion", href: "/seguimiento/evolucion", label: "Evolución" },
];

export function SeguimientoNav() {
  const pathname = usePathname();
  const active = ITEMS.slice().reverse().find((i) => pathname === i.key || pathname.startsWith(i.key + "/"))?.key ?? "/seguimiento";
  return <Tabs items={ITEMS} active={active} />;
}
