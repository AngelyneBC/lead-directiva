import { notify } from "@/lib/services/activity";

/**
 * Aviso de bienvenida a una cuenta nueva: queda en sus notificaciones y, si el correo está configurado,
 * le llega por email con el botón para entrar. Nunca incluye contraseñas.
 */
export async function sendWelcome(
  userId: string,
  p: { fullName: string; access: string; invitedBy: string; hasTempPassword?: boolean }
) {
  const first = p.fullName.split(" ")[0];
  const how = p.hasTempPassword
    ? "Entra con este mismo correo usando tu cuenta de Google, o con la contraseña temporal que te darán en persona (al entrar elegirás una tuya)."
    : "Entra con este mismo correo usando tu cuenta de Google. Si prefieres una contraseña, pídela a quien administra la plataforma.";
  await notify([userId], {
    type: "welcome",
    title: "Ya tienes acceso a LeadSpace",
    body: `Hola, ${first}. ${p.invitedBy} te dio acceso a LeadSpace, la plataforma de LEAD at ULima, como ${p.access}.\n\n${how}\n\nAhí verás tus tareas, el calendario, los comunicados y las solicitudes de tu equipo.`,
    link: "/login",
  });
}
