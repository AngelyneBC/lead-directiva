/**
 * Envío de correos con Resend (https://resend.com), sin dependencias extra.
 * Variables: RESEND_API_KEY y EMAIL_FROM (ej. "LEAD ULima <avisos@tudominio.com>").
 * Sin RESEND_API_KEY no se envía nada (las notificaciones siguen en la web).
 */

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const emailEnabled = () => !!process.env.RESEND_API_KEY;

export async function sendEmail(to: string, n: { title: string; body?: string | null; link?: string | null }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const base = (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "");
  const url = n.link ? `${base}${n.link}` : base;
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#18181b">
  <p style="font-size:12px;color:#71717a;margin:0 0 12px">LEAD at ULima</p>
  <h2 style="font-size:18px;margin:0 0 8px">${esc(n.title)}</h2>
  ${n.body ? `<p style="font-size:14px;line-height:1.5;color:#3f3f46;white-space:pre-line">${esc(n.body)}</p>` : ""}
  ${url ? `<p style="margin:20px 0"><a href="${esc(url)}" style="background:#18181b;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-size:14px">Abrir en LEAD</a></p>` : ""}
  <p style="font-size:11px;color:#a1a1aa">Recibes este correo porque tienes una cuenta en LEAD at ULima.</p>
</div>`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM ?? "LEAD ULima <onboarding@resend.dev>",
      to: [to],
      subject: n.title,
      html,
      text: `${n.title}\n\n${n.body ?? ""}\n\n${url}`,
    }),
  });
  if (!res.ok) console.error("sendEmail", res.status, await res.text().catch(() => ""));
  return res.ok;
}
