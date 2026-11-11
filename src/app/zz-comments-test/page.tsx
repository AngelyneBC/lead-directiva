// PÁGINA TEMPORAL DE PRUEBA — borrar
import { AnnouncementFooter } from "@/components/collab/announcement-footer";

export default function T() {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-6 pb-24">
      <div className="card p-4">
        <p className="text-sm font-medium">Angie Álvarez</p>
        <p className="text-xs text-zinc-500">10 nov., 09:00<span className="ml-1 text-zinc-400">(editado)</span></p>
        <p className="mt-2 text-base font-semibold">Reunión general este viernes</p>
        <AnnouncementFooter
          announcementId="00000000-0000-0000-0000-000000000000"
          liked
          likers={["Yo"]}
          myName="Yo"
          comments={[
            { id: "1", authorName: "María Fernanda Quispe", date: "10 nov., 10:30", html: "<p>¡Ahí estaremos!</p>", raw: null, editedAt: "10 nov., 10:41", canDelete: false },
            { id: "2", authorName: "Yo", date: "10 nov., 11:02", html: "<p>¿Es presencial?</p>", raw: "<p>¿Es presencial?</p>", editedAt: null, canDelete: true },
          ]}
        />
      </div>
    </div>
  );
}
