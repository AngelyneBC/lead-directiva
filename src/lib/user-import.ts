/**
 * Carga masiva de personas: columnas de la plantilla, lectura de filas y códigos de rol.
 * Se usa en el navegador (vista previa) y en el servidor (validación final).
 */
import type { UserRole } from "@/types";

export const IMPORT_MAX_ROWS = 300;

export const TEMPLATE_HEADERS = ["Nombre completo", "Correo", "Rol", "Área", "Cargo (opcional)"] as const;

/** Códigos de rol de la plantilla, en el orden en que se muestran */
export const ROLE_CODES: { code: UserRole; label: string; help: string; needsArea: boolean }[] = [
  { code: "miembro", label: "Miembro / voluntaria(o)", help: "Ve y trabaja en sus tareas y las de su área.", needsArea: true },
  { code: "sublider", label: "Sublíder", help: "Apoya al líder: crea y asigna tareas en su área.", needsArea: true },
  { code: "lider", label: "Líder", help: "Dirige el área: tareas, subáreas y seguimiento.", needsArea: true },
  { code: "chief_of_staff", label: "Chief of Staff", help: "Directiva: ve todas las áreas. Sin área.", needsArea: false },
  { code: "vicepresidencia", label: "Vicepresidencia", help: "Directiva: ve todas las áreas. Sin área.", needsArea: false },
  { code: "presidencia", label: "Presidencia", help: "Directiva: ve todas las áreas. Sin área.", needsArea: false },
  { code: "admin", label: "Administrador", help: "Gestiona usuarios, áreas y calendarios. Sin área.", needsArea: false },
];

/** Minúsculas, sin tildes ni espacios extra: "Sub Líder" → "sub lider" */
export const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[_\-./]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const ROLE_ALIASES: Record<string, UserRole> = {
  miembro: "miembro",
  miembros: "miembro",
  voluntario: "miembro",
  voluntaria: "miembro",
  "voluntario a": "miembro",
  integrante: "miembro",
  sublider: "sublider",
  "sub lider": "sublider",
  sub: "sublider",
  sublideresa: "sublider",
  lider: "lider",
  lideresa: "lider",
  "chief of staff": "chief_of_staff",
  chief: "chief_of_staff",
  cos: "chief_of_staff",
  vicepresidencia: "vicepresidencia",
  vicepresidente: "vicepresidencia",
  vicepresidenta: "vicepresidencia",
  vp: "vicepresidencia",
  presidencia: "presidencia",
  presidente: "presidencia",
  presidenta: "presidencia",
  admin: "admin",
  administrador: "admin",
  administradora: "admin",
};

export function parseRole(text: string): UserRole | null {
  return ROLE_ALIASES[norm(text)] ?? null;
}

export type ImportRow = {
  /** Fila en el Excel (para ubicar errores) */
  line: number;
  fullName: string;
  email: string;
  role: string;
  area: string;
  title: string;
};

type Field = "fullName" | "firstName" | "lastName" | "email" | "role" | "area" | "title";

function fieldFor(header: string): Field | null {
  const h = norm(header);
  if (!h) return null;
  if (/correo|e ?mail|mail/.test(h)) return "email";
  if (/apellido/.test(h)) return "lastName";
  if (h === "nombres" || h === "nombre") return "firstName";
  if (/nombre/.test(h)) return "fullName";
  if (/^rol|perfil|tipo de usuario/.test(h)) return "role";
  if (/area|equipo|departamento/.test(h)) return "area";
  if (/cargo|puesto/.test(h)) return "title";
  return null;
}

const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

/**
 * Convierte una tabla (de Excel, CSV o texto pegado) en filas para importar.
 * Con encabezados: reconoce las columnas por nombre (en cualquier orden; "Nombres" + "Apellidos" también sirve).
 * Sin encabezados: Nombre completo, Correo, Rol, Área, Cargo.
 */
export function tableToRows(table: string[][]): { rows: ImportRow[]; error?: string } {
  const firstIdx = table.findIndex((r) => r.some((c) => c?.trim()));
  if (firstIdx < 0) return { rows: [], error: "El archivo está vacío." };
  const head = table[firstIdx];
  const hasHeader = !head.some(looksLikeEmail) && head.some((c) => fieldFor(c) !== null);

  const cols: Partial<Record<Field, number>> = {};
  if (hasHeader) {
    head.forEach((c, i) => {
      const f = fieldFor(c);
      if (f && cols[f] === undefined) cols[f] = i;
    });
    if (cols.email === undefined) return { rows: [], error: "No encontré la columna “Correo”. Usa la plantilla o agrega ese encabezado." };
    if (cols.fullName === undefined && cols.firstName === undefined)
      return { rows: [], error: "No encontré la columna “Nombre completo” (o “Nombres” y “Apellidos”)." };
  } else Object.assign(cols, { fullName: 0, email: 1, role: 2, area: 3, title: 4 });

  const at = (r: string[], f: Field) => (cols[f] === undefined ? "" : (r[cols[f]!] ?? "").trim());
  const rows: ImportRow[] = [];
  table.forEach((r, i) => {
    if (i < firstIdx || (hasHeader && i === firstIdx)) return;
    if (!r.some((c) => c?.trim())) return; // fila vacía
    const fullName = at(r, "fullName") || [at(r, "firstName"), at(r, "lastName")].filter(Boolean).join(" ");
    rows.push({
      line: i + 1,
      fullName: fullName.replace(/\s+/g, " "),
      email: at(r, "email").toLowerCase(),
      role: at(r, "role"),
      area: at(r, "area"),
      title: at(r, "title"),
    });
  });
  if (rows.length === 0) return { rows, error: "No hay filas con datos debajo de los encabezados." };
  if (rows.length > IMPORT_MAX_ROWS) return { rows: [], error: `Máximo ${IMPORT_MAX_ROWS} filas por carga. Divide el archivo.` };
  return { rows };
}

export type ImportResult = {
  line: number;
  fullName: string;
  email: string;
  /** Ej. "Líder · Marketing" */
  access: string;
  status: "nuevo" | "existe" | "error";
  message?: string;
};
