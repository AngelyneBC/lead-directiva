import sanitizeHtml from "sanitize-html";
import { isRichHtml, plainToHtml, richToPlain } from "@/lib/rich-text";

/** Solo el formato que ofrece el editor; todo lo demás (scripts, estilos, imágenes…) se elimina */
const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ["p", "br", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li", "a"],
  allowedAttributes: { a: ["href", "target", "rel"] },
  allowedSchemes: ["http", "https", "mailto"],
  transformTags: {
    a: sanitizeHtml.simpleTransform("a", { target: "_blank", rel: "noopener noreferrer nofollow" }),
  },
};

/** Limpia el HTML que llega del editor. Devuelve null si está vacío. */
export function cleanRichText(raw: string | null | undefined): { html: string; text: string } | null {
  if (!raw?.trim()) return null;
  const html = (isRichHtml(raw) ? sanitizeHtml(raw, OPTIONS) : plainToHtml(raw)).replace(/(<p>\s*(<br\s*\/?>)?\s*<\/p>)+$/i, "");
  const text = richToPlain(html);
  return text ? { html, text } : null;
}

/** HTML seguro para mostrar un texto guardado (con formato o texto plano antiguo) */
export function renderRichText(value: string | null | undefined) {
  if (!value) return "";
  return isRichHtml(value) ? sanitizeHtml(value, OPTIONS) : plainToHtml(value);
}
