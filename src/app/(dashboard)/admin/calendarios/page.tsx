import { asc } from "drizzle-orm";
import { Lock, X } from "lucide-react";
import { db } from "@/db";
import { calendarAccess, calendars } from "@/db/schema";
import { requireCapability } from "@/lib/auth/session";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { getActiveAreas, getActiveUsers } from "@/lib/queries/common";
import { removeCalendarAccess } from "@/lib/actions/admin";
import { ACCESS_LEVEL } from "@/lib/labels";
import { AccessForm, CalendarEditForm, PrivateCalendarForm } from "@/components/admin/admin-forms";
import { ActionButton } from "@/components/forms";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";

export const metadata = { title: "Administrar calendarios" };

const TYPE_LABEL = { general: "General", area: "Área", private: "Privado" } as const;
const DEFAULT_RULE = {
  general: "Todos lo ven · edita la directiva (Admin, Presidencia, Vicepresidencia, Chief of Staff)",
  area: "Todos lo ven · editan líderes y sublíderes del área y la directiva",
  private: "Solo lo ven las personas o roles con acceso",
} as const;

export default async function CalendarsAdminPage() {
  await requireCapability("manage_users");
  const [cals, access, users, areas] = await Promise.all([
    db.select().from(calendars).orderBy(asc(calendars.type), asc(calendars.name)),
    db.select().from(calendarAccess),
    getActiveUsers(),
    getActiveAreas(),
  ]);
  const userName = new Map(users.map((u) => [u.id, u.fullName]));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="Calendarios y accesos"
        description="Define quién puede ver o editar cada calendario. Los permisos extra se suman a los del rol."
      />
      <Card>
        <CardHeader title="Nuevo calendario privado" />
        <div className="p-5">
          <PrivateCalendarForm />
        </div>
      </Card>

      {cals.map((c) => {
        const rows = access.filter((a) => a.calendarId === c.id);
        const color = c.color ?? areas.find((a) => a.id === c.areaId)?.color ?? null;
        return (
          <Card key={c.id}>
            <div className="space-y-3 border-b border-zinc-100 p-4">
              <div className="flex items-center gap-2">
                <Badge>
                  {c.type === "private" && <Lock className="size-3" />}
                  {TYPE_LABEL[c.type]}
                </Badge>
                <span className="text-xs text-zinc-500">{DEFAULT_RULE[c.type]}</span>
              </div>
              <CalendarEditForm cal={{ id: c.id, name: c.name, color, isActive: c.isActive }} />
            </div>
            <div className="space-y-3 p-4">
              {rows.length > 0 && (
                <ul className="flex flex-wrap gap-2">
                  {rows.map((a) => (
                    <li key={a.id} className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 py-1 pr-1 pl-2.5 text-xs">
                      <span className="font-medium text-zinc-800">
                        {a.role ? `${ROLE_LABELS[a.role]} (rol)` : (userName.get(a.userId ?? "") ?? "Persona desactivada")}
                      </span>
                      <span className="text-zinc-500">· {ACCESS_LEVEL[a.level]}</span>
                      <ActionButton
                        action={removeCalendarAccess.bind(null, a.id)}
                        className="rounded p-0.5 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700"
                        title="Quitar acceso"
                      >
                        <X className="size-3.5" />
                      </ActionButton>
                    </li>
                  ))}
                </ul>
              )}
              <AccessForm calendarId={c.id} users={users} />
            </div>
          </Card>
        );
      })}
    </div>
  );
}
