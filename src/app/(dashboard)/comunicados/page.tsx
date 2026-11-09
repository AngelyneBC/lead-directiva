import { Megaphone, Pin, Trash2 } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/auth/permissions";
import { getActiveAreas } from "@/lib/queries/common";
import { getAnnouncements } from "@/lib/queries/collab";
import { deleteAnnouncement } from "@/lib/actions/collab";
import { formatDateTime } from "@/lib/dates";
import { AnnouncementContent, AnnouncementForm } from "@/components/collab/announcement-form";
import { ActionButton } from "@/components/forms";
import { Avatar, Badge, Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Comunicados" };

export default async function AnnouncementsPage() {
  const user = await requireUser();
  const [list, areas] = await Promise.all([getAnnouncements(user), getActiveAreas()]);
  const canAnnounce = can(user, "announce");
  // Al editar: la directiva puede dirigirlo a cualquier área; líderes y sublíderes, solo a la suya
  const editAreas = user.isDirectiva ? areas : areas.filter((a) => user.leadAreaIds.includes(a.id));

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Comunicados" description="Anuncios oficiales para toda la organización o para un área." />
      <div className="space-y-4">
        {canAnnounce && <AnnouncementForm areas={areas} />}
        {list.length === 0 ? (
          <Card>
            <EmptyState icon={<Megaphone className="size-10" />} title="Todavía no hay comunicados" />
          </Card>
        ) : (
          list.map((a) => (
            <Card key={a.id} id={a.id} className="scroll-mt-24 p-5">
              <div className="mb-3 flex items-center gap-3">
                <Avatar name={a.authorName ?? "?"} src={a.authorAvatar} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-zinc-900">{a.authorName ?? "—"}</p>
                  <p className="text-xs text-zinc-500">{formatDateTime(a.createdAt)}</p>
                </div>
                {a.pinned && (
                  <Badge className="bg-amber-50 text-amber-700">
                    <Pin className="size-3" /> Fijado
                  </Badge>
                )}
                {a.areaName ? <Badge color={a.areaColor ?? undefined}>{a.areaName}</Badge> : <Badge>Todos</Badge>}
                {a.canEdit && (
                  <ActionButton
                    action={deleteAnnouncement.bind(null, a.id)}
                    confirm="¿Eliminar este comunicado?"
                    className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-600"
                    title="Eliminar"
                  >
                    <Trash2 className="size-4" />
                  </ActionButton>
                )}
              </div>
              <AnnouncementContent
                initial={{ id: a.id, title: a.title, body: a.body, areaId: a.areaId, pinned: a.pinned }}
                canEdit={a.canEdit}
                areas={a.areaId && !editAreas.some((x) => x.id === a.areaId) ? [...editAreas, { id: a.areaId, name: a.areaName ?? "Área" }] : editAreas}
                allowOrgWide={user.isDirectiva}
              />
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
