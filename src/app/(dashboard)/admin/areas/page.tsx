import { asc } from "drizzle-orm";
import { db } from "@/db";
import { areas } from "@/db/schema";
import { requireCapability } from "@/lib/auth/session";
import { AreaForm } from "@/components/admin/admin-forms";
import { Card, CardHeader, PageHeader } from "@/components/ui";

export const metadata = { title: "Administrar áreas" };

export default async function AreasAdminPage() {
  await requireCapability("manage_users");
  const rows = await db.select().from(areas).orderBy(asc(areas.sortOrder), asc(areas.name));
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="Áreas"
        description="Cada área tiene un color y su propio calendario (se crea automáticamente)."
      />
      <Card>
        <CardHeader title="Nueva área" />
        <div className="p-4">
          <AreaForm />
        </div>
      </Card>
      <Card>
        <CardHeader title={`Áreas (${rows.length})`} />
        <ul className="divide-y divide-zinc-100">
          {rows.map((a) => (
            <li key={a.id} className="p-4">
              <AreaForm area={a} />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
