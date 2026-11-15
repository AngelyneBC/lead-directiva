import Link from "next/link";
import { asc } from "drizzle-orm";
import { Download, FileSpreadsheet, KeyRound, UserPlus } from "lucide-react";
import { db } from "@/db";
import { userRoles, users } from "@/db/schema";
import { requireCapability } from "@/lib/auth/session";
import { emailColumns, emailEncryptionEnabled, readEmail } from "@/lib/auth/email-crypto";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { getActiveAreas } from "@/lib/queries/common";
import { formatRelative } from "@/lib/dates";
import { Avatar, Badge, ButtonLink, Card, PageHeader } from "@/components/ui";
import { ClearFilters, FilterButton, FilterForm } from "@/components/filter-form";

export const metadata = { title: "Usuarios" };

export default async function UsersAdminPage({ searchParams }: { searchParams: Promise<{ q?: string; estado?: string }> }) {
  const sp = await searchParams;
  await requireCapability("manage_users");
  const [rows, roles, areas] = await Promise.all([
    db
      .select({
        id: users.id,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
        isActive: users.isActive,
        lastLoginAt: users.lastLoginAt,
        passwordHash: users.passwordHash,
        mustChangePassword: users.mustChangePassword,
        ...emailColumns,
      })
      .from(users)
      .orderBy(asc(users.fullName))
      .then((r) =>
        r.map(({ emailEnc, emailPlain, ...u }) => ({ ...u, email: readEmail({ emailEnc, emailPlain }), plainEmail: !!emailPlain }))
      ),
    db.select().from(userRoles),
    getActiveAreas(),
  ]);
  const q = (sp.q ?? "").toLowerCase().trim();
  const showInactive = sp.estado === "inactivos";
  const list = rows.filter(
    (u) => u.isActive !== showInactive && (!q || `${u.fullName} ${u.email}`.toLowerCase().includes(q))
  );
  const inactiveCount = rows.filter((u) => !u.isActive).length;

  return (
    <div>
      <PageHeader
        title="Usuarios y accesos"
        description="Nadie se registra solo: agrega el correo de cada integrante para darle acceso."
        actions={
          <>
            <a
              href="/api/admin/usuarios-excel"
              title="Descargar todas las personas con sus roles (mismo formato que la plantilla)"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap text-zinc-700 hover:bg-zinc-100"
            >
              <Download className="size-4" /> Exportar Excel
            </a>
            <ButtonLink href="/admin/usuarios/importar" variant="secondary">
              <FileSpreadsheet className="size-4" /> Carga masiva (Excel)
            </ButtonLink>
            <ButtonLink href="/admin/usuarios/nuevo">
              <UserPlus className="size-4" /> Agregar persona
            </ButtonLink>
          </>
        }
      />
      {!emailEncryptionEnabled() ? (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Los correos se están guardando <strong>sin cifrar</strong>: falta la variable <code>EMAIL_KEY</code> en la configuración
          (Vercel). Ver README → “Correos cifrados”.
        </p>
      ) : (
        rows.some((u) => u.plainEmail) && (
          <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Hay {rows.filter((u) => u.plainEmail).length} correo(s) todavía sin cifrar. Ejecuta{" "}
            <code>npm run emails:cifrar</code> (ver README → “Correos cifrados”).
          </p>
        )
      )}
      <FilterForm className="mb-4 flex flex-wrap items-center gap-2">
        <input name="q" type="search" defaultValue={sp.q} placeholder="Buscar por nombre o correo" enterKeyHint="search" className="field max-w-xs" />
        <select name="estado" defaultValue={sp.estado ?? ""} className="field w-auto">
          <option value="">Activos ({rows.length - inactiveCount})</option>
          <option value="inactivos">Desactivados ({inactiveCount})</option>
        </select>
        <FilterButton />
        <ClearFilters href="/admin/usuarios" show={!!(sp.q || sp.estado)} />
      </FilterForm>
      <Card>
        <ul className="divide-y divide-zinc-100">
          {list.map((u) => (
            <li key={u.id}>
              <Link href={`/admin/usuarios/${u.id}`} className="flex flex-col gap-2 px-4 py-3 hover:bg-zinc-50/70 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar name={u.fullName} src={u.avatarUrl} size={34} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-zinc-900">{u.fullName}</p>
                    <p className="flex items-center gap-1.5 truncate text-xs text-zinc-500">
                      <span className="truncate">{u.email}</span>
                      {u.passwordHash && (
                        <span title={u.mustChangePassword ? "Contraseña temporal (aún no la cambia)" : "Tiene contraseña"}>
                          <KeyRound className={`size-3.5 shrink-0 ${u.mustChangePassword ? "text-amber-500" : "text-zinc-400"}`} />
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {roles
                    .filter((r) => r.userId === u.id)
                    .map((r) => {
                      const a = areas.find((x) => x.id === r.areaId);
                      return (
                        <Badge key={r.id} color={a?.color}>
                          {ROLE_LABELS[r.role]}
                          {a ? ` · ${a.name}` : ""}
                        </Badge>
                      );
                    })}
                </div>
                <span className="w-32 text-xs text-zinc-400 sm:text-right">
                  {u.lastLoginAt ? `Entró ${formatRelative(u.lastLoginAt)}` : "Nunca ha entrado"}
                </span>
              </Link>
            </li>
          ))}
          {list.length === 0 && <li className="px-4 sm:px-5 py-8 text-center text-sm text-zinc-500">Sin resultados.</li>}
        </ul>
      </Card>
    </div>
  );
}
