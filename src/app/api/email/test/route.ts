import { getCurrentUser } from "@/lib/auth/session";
import { emailProvider, sendEmail } from "@/lib/services/email";

export const dynamic = "force-dynamic";

/**
 * Prueba de envío (solo admin): /api/email/test  → te envía un correo a ti.
 * Muestra qué proveedor se usa y la respuesta exacta del servicio.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user?.isAdmin) return Response.json({ error: "Solo el administrador puede usar esta prueba." }, { status: 403 });

  const provider = emailProvider();
  const config = {
    provider: provider ?? "ninguno",
    EMAIL_WEBHOOK_URL: !!process.env.EMAIL_WEBHOOK_URL?.trim(),
    EMAIL_WEBHOOK_SECRET: !!process.env.EMAIL_WEBHOOK_SECRET?.trim(),
    RESEND_API_KEY: !!process.env.RESEND_API_KEY?.trim(),
    EMAIL_FROM: process.env.EMAIL_FROM ?? null,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL ?? null,
    CRON_SECRET: !!process.env.CRON_SECRET?.trim(),
  };
  if (!provider) return Response.json({ ok: false, to: user.email, config, hint: "Configura EMAIL_WEBHOOK_URL (Apps Script) o RESEND_API_KEY." });

  const result = await sendEmail(user.email, {
    title: "Prueba de correo de LEAD",
    body: "Si lees esto, los avisos por correo están funcionando.",
    link: "/notificaciones",
  });
  let hint: string | undefined;
  if (!result.ok && /domain is not verified/i.test(result.detail))
    hint = "Resend no acepta remitentes @gmail.com. Usa Apps Script (EMAIL_WEBHOOK_URL) o verifica un dominio propio.";
  else if (!result.ok && /only send testing emails/i.test(result.detail))
    hint = "Con onboarding@resend.dev solo puedes enviarte a ti (el dueño de la cuenta de Resend).";
  else if (!result.ok && /clave incorrecta/.test(result.detail))
    hint = "EMAIL_WEBHOOK_SECRET no coincide con SECRET en el Apps Script.";
  return Response.json({ to: user.email, config, result, hint });
}
