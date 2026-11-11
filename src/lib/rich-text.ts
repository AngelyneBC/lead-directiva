/**
 * Texto con formato (comunicados y solicitudes).
 * Lo nuevo se guarda como HTML (negrita, cursiva, listas, enlaces…), limpiado en el servidor.
 * Lo antiguo es texto plano: se sigue mostrando igual.
 */

/** ¿El contenido guardado es HTML del editor (y no texto plano antiguo)? */
export function isRichHtml(value: string | null | undefined) {
  return !!value && /^\s*<(p|ul|ol|h[1-6]|blockquote)[\s>]/i.test(value);
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Texto plano → HTML equivalente (párrafos por línea en blanco, saltos de línea con <br>) */
export function plainToHtml(text: string) {
  if (!text.trim()) return "";
  return text
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/** Contenido para abrir en el editor */
export function toEditorHtml(value: string | null | undefined) {
  if (!value) return "";
  return isRichHtml(value) ? value : plainToHtml(value);
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };

/** HTML → texto plano (para notificaciones, correos y validar que no esté vacío) */
export function richToPlain(value: string | null | undefined) {
  if (!value) return "";
  if (!isRichHtml(value)) return value.trim();
  return value
    .replace(/<\/p>\s*<\/li>/gi, "</li>")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<\/(p|li|h[1-6]|blockquote)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#39|[a-z]+);/gi, (m, e: string) => ENTITIES[e.toLowerCase()] ?? m)
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
