/**
 * Envío de correos. Dos opciones (se usa la primera que esté configurada):
 *
 * 1. Google Apps Script (EMAIL_WEBHOOK_URL + EMAIL_WEBHOOK_SECRET): envía desde la cuenta de Gmail
 *    donde se instaló el script. No necesita dominio ni contraseña. Ver scripts/apps-script-email.gs
 * 2. Resend (RESEND_API_KEY + EMAIL_FROM): necesita un dominio propio verificado en resend.com.
 *    Con el remitente de prueba onboarding@resend.dev solo llega al correo dueño de la cuenta.
 *
 * Sin ninguna de las dos no se envía nada (las notificaciones siguen en la web).
 */

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type EmailProvider = "apps_script" | "resend" | null;

export function emailProvider(): EmailProvider {
  if (process.env.EMAIL_WEBHOOK_URL?.trim()) return "apps_script";
  if (process.env.RESEND_API_KEY?.trim()) return "resend";
  return null;
}

export const emailEnabled = () => emailProvider() !== null;

export type EmailResult = { ok: boolean; status: number; detail: string };

export async function sendEmail(
  to: string,
  n: { title: string; body?: string | null; link?: string | null; cta?: string }
): Promise<EmailResult> {
  const base = (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "");
  const url = n.link ? `${base}${n.link}` : base;
  const cta = n.cta ?? (n.link?.endsWith(".pdf") ? "Descargar PDF" : "Abrir en LEAD");
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#18181b">
  <p style="font-size:12px;color:#71717a;margin:0 0 12px">LeadSpace · LEAD at ULima</p>
  <h2 style="font-size:18px;margin:0 0 8px">${esc(n.title)}</h2>
  ${n.body ? `<p style="font-size:14px;line-height:1.5;color:#3f3f46;white-space:pre-line">${esc(n.body)}</p>` : ""}
  ${url ? `<p style="margin:20px 0"><a href="${esc(url)}" style="background:#18181b;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-size:14px">${cta}</a></p>` : ""}
  <p style="font-size:11px;color:#a1a1aa">Recibes este correo porque tienes una cuenta en LeadSpace, la plataforma de LEAD at ULima.</p>
</div>`;
  const text = `${n.title}\n\n${n.body ?? ""}\n\n${url}`;

  try {
    const provider = emailProvider();
    if (provider === "apps_script") {
      const res = await fetch(process.env.EMAIL_WEBHOOK_URL!.trim(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret: process.env.EMAIL_WEBHOOK_SECRET ?? "", to, subject: n.title, html, text }),
        redirect: "follow",
      });
      const detail = await res.text();
      // El script responde {"ok":true} o {"ok":false,"error":"..."}
      const ok = res.ok && /"ok"\s*:\s*true/.test(detail);
      if (!ok) console.error("sendEmail(apps_script)", res.status, detail.slice(0, 300));
      return { ok, status: res.status, detail: detail.slice(0, 500) };
    }
    if (provider === "resend") {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM?.trim() || "LEAD ULima <onboarding@resend.dev>",
          to: [to],
          subject: n.title,
          html,
          text,
        }),
      });
      const detail = await res.text();
      if (!res.ok) console.error("sendEmail(resend)", res.status, detail);
      return { ok: res.ok, status: res.status, detail: detail.slice(0, 500) };
    }
    return { ok: false, status: 0, detail: "No hay proveedor de correo configurado." };
  } catch (e) {
    console.error("sendEmail", e);
    return { ok: false, status: 0, detail: e instanceof Error ? e.message : String(e) };
  }
}
