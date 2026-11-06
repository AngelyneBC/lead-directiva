import { requireCapability } from "@/lib/auth/session";
import { SeguimientoNav } from "@/components/seguimiento/seguimiento-nav";

export default async function SeguimientoLayout({ children }: { children: React.ReactNode }) {
  await requireCapability("seguimiento");
  return (
    <div className="space-y-6">
      <SeguimientoNav />
      {children}
    </div>
  );
}
