import { Megaphone, Pin, Trash2 } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { can, canPinAnnouncements, REQUEST_ROLES } from "@/lib/auth/permissions";
import { getActiveAreas } from "@/lib/queries/common";
import { getAnnouncements } from "@/lib/queries/collab";
import { deleteAnnouncement } from "@/lib/actions/collab";
import { formatDateTime } from "@/lib/dates";
import { renderRichText } from "@/lib/rich-text-server";
import { AnnouncementContent, AnnouncementForm } from "@/components/collab/announcement-form";
import { AnnouncementFooter } from "@/components/collab/announcement-footer";
import { ActionButton } from "@/components/forms";
import { Avatar, Badge, Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata = { title: "Comunicados" };

export default async function AnnouncementsPage() {
  const user = await requireUser();
  const [list, areas] = await Promise.all([getAnnouncements(user), getActiveAreas()]);
  const canAnnounce = can(user, "announce");
  const roles = REQUEST_ROLES as string[];

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Comunicados" description="Anuncios oficiales para toda la organización, para una o varias áreas o para la directiva." />
      <div className="space-y-4">
        {canAnnounce && <AnnouncementForm areas={areas} roles={roles} canPin={canPinAnnouncements(user)} />}
        {list.length === 0 ? (
          <Card>
            <EmptyState icon={<Megaphone className="size-10" />} title="Todavía no hay comunicados" />
          </Card>
        ) : (
          list.map((a) => (
            <Card key={a.id} id={a.id} className="scroll-mt-24 p-4 sm:p-5">
              <div className="mb-3 flex items-center gap-3">
                <Avatar name={a.authorName ?? "?"} src={a.authorAvatar} size={34} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-zinc-900">{a.authorName ?? "—"}</p>
                  <p className="text-xs text-zinc-500">
                    {formatDateTime(a.createdAt)}
                    {a.edited && (
                      <span className="ml-1 text-zinc-400" title={`Editado el ${formatDateTime(a.updatedAt)}`}>
                        (editado)
                      </span>
                    )}
                  </p>
                </div>
                {a.pinned && (
                  <Badge className="bg-amber-50 text-amber-700">
                    <Pin className="size-3" /> Fijado
                  </Badge>
                )}
                {a.canDelete && (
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
              <div className="-mt-1 mb-3 flex flex-wrap items-center gap-1">
                <span className="mr-0.5 text-xs text-zinc-400">Para</span>
                {a.audience.length ? (
                  a.audience.map((x) => (
                    <Badge key={x.key} color={x.color ?? undefined}>
                      {x.name}
                    </Badge>
                  ))
                ) : (
                  <Badge>Toda la organización</Badge>
                )}
              </div>
              <AnnouncementContent
                initial={{
                  id: a.id,
                  title: a.title,
                  body: a.body,
                  areaIds: a.areaIds,
                  roles: a.roles,
                  pinned: a.pinned,
                  links: a.links,
                  poll: a.poll,
                }}
                bodyHtml={renderRichText(a.body)}
                files={a.files}
                canEdit={a.canEdit}
                canChangeAudience={a.canChangeAudience}
                canPin={canPinAnnouncements(user)}
                // Áreas inactivas a las que ya iba el comunicado: se mantienen como opción
                areas={[
                  ...areas,
                  ...a.audience.filter((x) => a.areaIds.includes(x.key) && !areas.some((y) => y.id === x.key)).map((x) => ({ id: x.key, name: x.name, color: x.color })),
                ]}
                roles={roles}
              />
              <AnnouncementFooter
                announcementId={a.id}
                liked={a.likedByMe}
                likers={a.likers}
                myName={user.fullName}
                comments={a.comments.map((c) => ({
                  id: c.id,
                  authorName: c.authorName,
                  date: formatDateTime(c.createdAt),
                  html: renderRichText(c.content),
                  raw: c.canEdit ? c.content : null,
                  editedAt: c.editedAt ? formatDateTime(c.editedAt) : null,
                  canDelete: c.canDelete,
                  parentId: c.parentId,
                  replyToName: c.replyToName,
                }))}
              />
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
