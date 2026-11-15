import { requireUser } from "@/lib/auth/session";
import { feedUrl } from "@/lib/ical/feed";
import { CopyLink } from "@/components/calendar/copy-link";
import { Card, CardHeader, PageHeader } from "@/components/ui";

export const metadata = { title: "Agregar a Google Calendar" };

export default async function SubscribePage() {
  const user = await requireUser();
  const url = feedUrl(user.id);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader
        title="Agregar a Google Calendar"
        description="Ve las actividades y tareas de tu área en tu Google Calendar y recibe avisos por correo o en el celular."
      />

      <Card>
        <CardHeader title="Tu enlace personal" />
        <div className="space-y-2 p-5">
          <CopyLink url={url} />
          <p className="text-xs text-zinc-500">
            Es privado: quien lo tenga puede ver tu calendario. No lo compartas.
          </p>
        </div>
      </Card>

      <Card>
        <CardHeader title="Qué incluye" />
        <ul className="list-disc space-y-1 p-5 pl-9 text-sm text-zinc-700">
          <li>
            Las mismas actividades que ves en el calendario de la web, con los mismos permisos: reuniones de tu área,
            eventos generales{user.leadAreaIds.length || user.isDirectiva ? ", reuniones de líderes y directiva" : ""} y
            las actividades en las que participas.
          </li>
          <li>
            Tareas con fecha límite de tus áreas y las asignadas a ti, como eventos de día completo (📌 abiertas, ✅
            completadas).
          </li>
          <li>Si cambia tu rol o área, tu Google Calendar se ajusta solo en la siguiente actualización.</li>
        </ul>
      </Card>

      <Card>
        <CardHeader title="Pasos (desde una computadora)" />
        <ol className="list-decimal space-y-2 p-5 pl-9 text-sm text-zinc-700">
          <li>Copia tu enlace.</li>
          <li>
            Abre{" "}
            <a className="font-medium text-blue-600 underline" href="https://calendar.google.com/calendar/r/settings/addbyurl" target="_blank" rel="noreferrer">
              Google Calendar → Agregar calendario → Desde URL
            </a>
            .
          </li>
          <li>Pega el enlace y pulsa <b>Agregar calendario</b>.</li>
          <li>
            <b>Para recibir correos:</b> en Configuración, abre el calendario “LEAD – …” en la lista de la izquierda →{" "}
            <b>Notificaciones de eventos</b> y <b>Notificaciones de eventos de todo el día</b> → agrega una notificación
            de tipo <b>Correo electrónico</b> (por ejemplo, 1 día antes y 30 minutos antes).
          </li>
        </ol>
        <p className="border-t border-zinc-100 px-4 sm:px-5 py-3 text-xs text-zinc-500">
          Google actualiza los calendarios suscritos cada varias horas (puede tardar hasta un día). Los cambios se
          hacen aquí en la web; en Google es solo lectura.
        </p>
      </Card>
    </div>
  );
}
