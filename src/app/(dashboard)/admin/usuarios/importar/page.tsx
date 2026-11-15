import Link from "next/link";
import { ArrowLeft, Download } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { getActiveAreas } from "@/lib/queries/common";
import { DIRECTIVA_SLUG } from "@/lib/queries/areas";
import { emailEnabled } from "@/lib/services/email";
import { ROLE_CODES } from "@/lib/user-import";
import { Card, CardHeader, ColorDot, PageHeader } from "@/components/ui";
import { UserImport } from "@/components/admin/user-import";

export const metadata = { title: "Carga masiva de personas" };

export default async function ImportUsersPage() {
  await requireCapability("manage_users");
  const areas = (await getActiveAreas()).filter((a) => a.slug !== DIRECTIVA_SLUG);

  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/admin/usuarios" className="mb-4 inline-flex items-center gap-1.5 text-sm text-zinc-500 hover:text-zinc-800">
        <ArrowLeft className="size-4" /> Usuarios
      </Link>
      <PageHeader
        title="Carga masiva de personas"
        description="Crea muchas cuentas a la vez desde Excel. Antes de crear nada verás una vista previa con los errores de cada fila."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-brand-900">1. Descarga la plantilla</p>
              <p className="mt-0.5 text-xs text-zinc-500">
                Trae listas desplegables con los roles y las áreas actuales. Llena una fila por persona.
              </p>
            </div>
            <a
              href="/api/admin/plantilla-usuarios"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium whitespace-nowrap text-zinc-800 shadow-xs hover:bg-zinc-50"
            >
              <Download className="size-4" /> Plantilla Excel
            </a>
          </Card>
          <p className="px-1 text-sm font-semibold text-brand-900">2. Súbela y revisa la vista previa</p>
          <UserImport emailOn={emailEnabled()} />
        </div>

        {/* Códigos a mano */}
        <div className="space-y-4">
          <Card>
            <CardHeader title="Códigos de rol" />
            <ul className="divide-y divide-zinc-100">
              {ROLE_CODES.map((r) => (
                <li key={r.code} className="px-4 py-2.5 sm:px-5">
                  <code className="rounded bg-zinc-100 px-1.5 py-0.5 text-xs font-medium text-zinc-800">{r.code}</code>
                  <p className="mt-1 text-xs text-zinc-500">
                    {r.label}. {r.help}
                  </p>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title="Códigos de área" />
            <ul className="divide-y divide-zinc-100">
              {areas.map((a) => (
                <li key={a.id} className="flex items-center gap-2 px-4 py-2.5 sm:px-5">
                  <ColorDot color={a.color} />
                  <code className="rounded bg-zinc-100 px-1.5 py-0.5 text-xs font-medium text-zinc-800">{a.slug}</code>
                  <span className="min-w-0 truncate text-xs text-zinc-500">{a.name}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
