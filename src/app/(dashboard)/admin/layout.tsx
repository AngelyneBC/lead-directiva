import { requireCapability } from "@/lib/auth/session";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireCapability("manage_users");
  return <>{children}</>;
}
