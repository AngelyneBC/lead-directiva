import { buildXlsx } from "@/lib/xlsx";
import { ROLE_CODES, TEMPLATE_HEADERS } from "@/lib/user-import";

type Area = { slug: string; name: string };

/**
 * Libro Excel de personas: la hoja "Personas" (con listas desplegables de rol y área), "Códigos" e "Instrucciones".
 * Se usa para la plantilla vacía y para exportar la lista actual (mismas columnas: se puede volver a subir).
 * `extra`: columnas informativas al final (ej. Estado, Último ingreso); la carga masiva las ignora.
 */
export function peopleWorkbook(areas: Area[], rows: string[][] = [], extra: string[] = []) {
  const codes = "Códigos";
  const roleRange = `'${codes}'!$A$2:$A$${ROLE_CODES.length + 1}`;
  const areaRange = `'${codes}'!$D$2:$D$${Math.max(areas.length, 1) + 1}`;
  const last = Math.max(500, rows.length + 200);

  return buildXlsx([
    {
      name: "Personas",
      header: true,
      widths: [32, 34, 18, 24, 28, ...extra.map(() => 20)],
      rows: [[...TEMPLATE_HEADERS, ...extra], ...rows],
      lists: [
        { range: `C2:C${last}`, source: roleRange, prompt: "Elige el rol. Si lo dejas vacío será miembro." },
        { range: `D2:D${last}`, source: areaRange, prompt: "Área del rol. No hace falta para la directiva ni el admin." },
      ],
    },
    {
      name: codes,
      header: true,
      widths: [18, 46, 4, 24, 30],
      rows: [
        ["Rol (código)", "Qué puede hacer", "", "Área (código)", "Nombre del área"],
        ...Array.from({ length: Math.max(ROLE_CODES.length, areas.length) }, (_, i) => {
          const r = ROLE_CODES[i];
          const a = areas[i];
          return [r?.code ?? "", r ? `${r.label}: ${r.help}` : "", "", a?.slug ?? "", a?.name ?? ""];
        }),
      ],
    },
    {
      name: "Instrucciones",
      widths: [110],
      rows: [
        ["Cómo llenar la plantilla"],
        [""],
        ["1. Llena la hoja “Personas”: una fila por persona. No cambies los encabezados."],
        ["2. Rol y Área: elígelos de la lista desplegable (salen de la hoja “Códigos”). También se aceptan los nombres, ej. “Líder” o “Marketing”."],
        ["3. Rol vacío = miembro. Presidencia, Vicepresidencia, Chief of Staff y Administrador no llevan área."],
        ["4. ¿Una persona con dos roles? (ej. líder de un área y miembro de otra) Repite su correo en otra fila con el otro rol."],
        ["5. Guarda el archivo y súbelo en Usuarios → Carga masiva. Antes de crear nada verás una vista previa con los errores por fila."],
        ["6. Las personas que ya tienen cuenta se omiten. Las nuevas reciben un correo de bienvenida para entrar con Google."],
        [""],
        ["Ejemplo"],
        ["Nombre completo: María Fernanda López Ruiz · Correo: mlopez@gmail.com · Rol: lider · Área: " + (areas[0]?.slug ?? "marketing")],
      ],
    },
  ]);
}

export function xlsxResponse(file: Uint8Array, filename: string) {
  return new Response(new Blob([file as BlobPart]), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
