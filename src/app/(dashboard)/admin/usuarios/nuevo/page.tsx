import { requireCapability } from "@/lib/auth/session";
import { getActiveAreas } from "@/lib/queries/common";
import { DIRECTIVA_SLUG } from "@/lib/queries/areas";
import { UserForm } from "@/components/admin/admin-forms";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Agregar persona" };

export default async function NewUserPage() {
  await requireCapability("manage_users");
  const areas = await getActiveAreas();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Agregar persona"
        description="Podrá entrar con ese correo usando Google o Microsoft. No necesita registrarse."
      />
      <UserForm areas={areas.filter((a) => a.slug !== DIRECTIVA_SLUG)} values={{ email: "", fullName: "", title: "", roles: [], overrides: {} }} />
    </div>
  );
}
