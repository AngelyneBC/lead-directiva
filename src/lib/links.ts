/** Enlaces adjuntos a comunicados (Drive, Docs, Sheets…). Sirve en el servidor y en el navegador. */

export type LinkItem = { url: string; title: string };

export const MAX_LINKS = 10;

/** Devuelve la URL normalizada si es http(s) válida; null si no */
export function cleanUrl(raw: string): string | null {
  const v = raw.trim();
  if (!v || v.length > 2000) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (!u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export type LinkKind = "doc" | "sheet" | "slides" | "form" | "drive" | "meet" | "link";

/** Qué tipo de enlace es (para mostrar su ícono y nombre) */
export function linkKind(url: string): { kind: LinkKind; label: string } {
  let host = "";
  let path = "";
  try {
    const u = new URL(url);
    host = u.hostname;
    path = u.pathname;
  } catch {
    return { kind: "link", label: "Enlace" };
  }
  if (host === "docs.google.com") {
    if (path.startsWith("/document")) return { kind: "doc", label: "Google Docs" };
    if (path.startsWith("/spreadsheets")) return { kind: "sheet", label: "Google Sheets" };
    if (path.startsWith("/presentation")) return { kind: "slides", label: "Google Slides" };
    if (path.startsWith("/forms")) return { kind: "form", label: "Google Forms" };
  }
  if (host === "forms.gle") return { kind: "form", label: "Google Forms" };
  if (host === "drive.google.com") return { kind: "drive", label: "Google Drive" };
  if (host === "meet.google.com") return { kind: "meet", label: "Google Meet" };
  return { kind: "link", label: host.replace(/^www\./, "") };
}

/** Lee los enlaces de un formulario (campos paralelos linkUrl[] / linkTitle[]) */
export function parseLinks(urls: string[], titles: string[]): { links: LinkItem[]; error?: string } {
  const links: LinkItem[] = [];
  for (let i = 0; i < urls.length; i++) {
    const raw = urls[i]?.trim() ?? "";
    if (!raw) continue;
    const url = cleanUrl(raw);
    if (!url) return { links, error: `El enlace “${raw.slice(0, 60)}” no es válido.` };
    if (links.some((l) => l.url === url)) continue;
    links.push({ url, title: (titles[i] ?? "").trim().slice(0, 120) });
  }
  if (links.length > MAX_LINKS) return { links, error: `Máximo ${MAX_LINKS} enlaces.` };
  return { links };
}
