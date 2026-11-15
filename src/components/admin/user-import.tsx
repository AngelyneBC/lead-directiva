"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { AlertCircle, CheckCircle2, ClipboardPaste, FileSpreadsheet, Loader2, RotateCcw, Upload, UserCheck } from "lucide-react";
import { importUsers } from "@/lib/actions/user-import";
import { readDelimited, readXlsx } from "@/lib/xlsx";
import { tableToRows, type ImportResult, type ImportRow } from "@/lib/user-import";
import { cn } from "@/lib/utils";

type Stage = "input" | "preview" | "done";

export function UserImport({ emailOn }: { emailOn: boolean }) {
  const [stage, setStage] = useState<Stage>("input");
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [results, setResults] = useState<ImportResult[]>([]);
  const [created, setCreated] = useState(0);
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paste, setPaste] = useState("");
  const [welcome, setWelcome] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  function preview(table: string[][], name: string | null) {
    setError(null);
    const parsed = tableToRows(table);
    if (parsed.error) return setError(parsed.error);
    setRows(parsed.rows);
    setFileName(name);
    start(async () => {
      const r = await importUsers(parsed.rows, { dryRun: true, sendWelcome: false });
      if (r.error) return setError(r.error);
      setResults(r.results ?? []);
      setStage("preview");
    });
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    setError(null);
    try {
      if (/\.xlsx$/i.test(f.name)) preview(readXlsx(new Uint8Array(await f.arrayBuffer())), f.name);
      else if (/\.(csv|txt|tsv)$/i.test(f.name)) preview(readDelimited(await f.text()), f.name);
      else setError("Sube la plantilla en Excel (.xlsx) o un archivo .csv. Si tienes un .xls antiguo, guárdalo como .xlsx.");
    } catch {
      setError("No pude leer el archivo. Ábrelo en Excel, guárdalo como .xlsx y vuelve a subirlo.");
    }
  }

  function create() {
    start(async () => {
      const r = await importUsers(rows, { dryRun: false, sendWelcome: welcome && emailOn });
      if (r.error) return setError(r.error);
      setResults(r.results ?? []);
      setCreated(r.created ?? 0);
      setStage("done");
    });
  }

  function reset() {
    setStage("input");
    setRows([]);
    setResults([]);
    setPaste("");
    setFileName(null);
    setError(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  const count = (s: ImportResult["status"]) => results.filter((r) => r.status === s).length;
  // Una persona puede venir en varias filas (varios roles): se cuentan correos únicos
  const newPeople = new Set(results.filter((r) => r.status === "nuevo").map((r) => r.email.toLowerCase())).size;

  if (stage === "input")
    return (
      <div className="space-y-4">
        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            onFile(e.dataTransfer.files[0]);
          }}
          className={cn(
            "card flex cursor-pointer flex-col items-center gap-2 border-2 border-dashed px-4 py-8 text-center transition-colors sm:py-10",
            dragging ? "border-brand-400 bg-brand-50" : "border-zinc-300 hover:border-brand-300 hover:bg-zinc-50"
          )}
        >
          {pending ? <Loader2 className="size-8 animate-spin text-brand-500" /> : <Upload className="size-8 text-brand-400" />}
          <span className="text-sm font-medium text-zinc-800">{pending ? "Revisando…" : "Sube la plantilla llena"}</span>
          <span className="text-xs text-zinc-500">Arrastra el archivo aquí o toca para elegirlo · .xlsx o .csv</span>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            className="sr-only"
            disabled={pending}
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </label>

        <details className="card group">
          <summary className="flex cursor-pointer items-center gap-2 px-4 py-3 text-sm font-medium text-zinc-700 sm:px-5">
            <ClipboardPaste className="size-4 text-zinc-400" /> O pega las filas copiadas de Excel o Google Sheets
          </summary>
          <div className="space-y-3 border-t border-zinc-100 p-4 sm:p-5">
            <textarea
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
              rows={6}
              placeholder={"Nombre completo\tCorreo\tRol\tÁrea\nMaría López\tmlopez@gmail.com\tlider\tmarketing"}
              className="field font-mono text-xs"
            />
            <p className="text-xs text-zinc-500">
              Copia las celdas (con o sin la fila de encabezados) y pégalas aquí. Sin encabezados, el orden es: nombre, correo, rol,
              área, cargo.
            </p>
            <button
              type="button"
              disabled={!paste.trim() || pending}
              onClick={() => preview(readDelimited(paste), null)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {pending && <Loader2 className="size-4 animate-spin" />} Revisar filas
            </button>
          </div>
        </details>

        {error && (
          <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <AlertCircle className="mt-0.5 size-4 shrink-0" /> {error}
          </p>
        )}
      </div>
    );

  return (
    <div className="space-y-4">
      {/* Resumen */}
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <FileSpreadsheet className="size-8 shrink-0 text-emerald-600" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-zinc-900">
              {stage === "done" ? `Listo: ${created} cuenta${created === 1 ? "" : "s"} creada${created === 1 ? "" : "s"}` : fileName ?? "Filas pegadas"}
            </p>
            <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
              <Chip tone="ok">{stage === "done" ? `${created} creadas` : `${newPeople} nuevas`}</Chip>
              {count("existe") > 0 && <Chip tone="warn">{count("existe")} ya existen (se omiten)</Chip>}
              {count("error") > 0 && <Chip tone="err">{count("error")} con errores</Chip>}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
        >
          <RotateCcw className="size-4" /> {stage === "done" ? "Otra carga" : "Subir otro archivo"}
        </button>
      </div>

      {stage === "preview" && count("error") > 0 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Las filas con error no se crearán. Puedes corregirlas en el Excel y volver a subirlo (las que ya se crearon se omitirán), o
          crear ahora solo las correctas.
        </p>
      )}

      {/* Detalle por fila */}
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-zinc-50 text-left text-xs text-zinc-500">
            <tr>
              <th className="px-3 py-2 font-medium">Fila</th>
              <th className="px-3 py-2 font-medium">Persona</th>
              <th className="px-3 py-2 font-medium">Acceso</th>
              <th className="px-3 py-2 font-medium">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {results.map((r) => (
              <tr key={r.line} className={r.status === "error" ? "bg-red-50/50" : undefined}>
                <td className="px-3 py-2.5 text-xs text-zinc-400 tabular-nums">{r.line}</td>
                <td className="px-3 py-2.5">
                  <p className="font-medium text-zinc-900">{r.fullName || "—"}</p>
                  <p className="text-xs text-zinc-500">{r.email || "—"}</p>
                </td>
                <td className="px-3 py-2.5 text-xs text-zinc-700">{r.access || "—"}</td>
                <td className="px-3 py-2.5 text-xs">
                  {r.status === "nuevo" ? (
                    <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                      <CheckCircle2 className="size-3.5" /> {stage === "done" ? "Creada" : "Se creará"}
                    </span>
                  ) : r.status === "existe" ? (
                    <span className="text-amber-700">{r.message}</span>
                  ) : (
                    <span className="text-red-700">{r.message}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {stage === "preview" ? (
        <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <label className={cn("flex items-start gap-2 text-sm", emailOn ? "text-zinc-700" : "text-zinc-400")}>
            <input
              type="checkbox"
              checked={welcome && emailOn}
              disabled={!emailOn}
              onChange={(e) => setWelcome(e.target.checked)}
              className="mt-0.5 size-4 rounded border-zinc-300"
            />
            <span>
              Enviar correo de bienvenida a las personas nuevas
              {!emailOn && <span className="block text-xs">El envío de correos no está configurado: solo verán el aviso al entrar.</span>}
            </span>
          </label>
          <button
            type="button"
            onClick={create}
            disabled={pending || newPeople === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium whitespace-nowrap text-white shadow-xs hover:bg-brand-700 disabled:opacity-50"
          >
            {pending ? <Loader2 className="size-4 animate-spin" /> : <UserCheck className="size-4" />}
            {newPeople === 0 ? "No hay cuentas nuevas" : `Crear ${newPeople} cuenta${newPeople === 1 ? "" : "s"}`}
          </button>
        </div>
      ) : (
        <div className="flex justify-end">
          <Link href="/admin/usuarios" className="text-sm font-medium text-brand-700 hover:underline">
            Ir a Usuarios →
          </Link>
        </div>
      )}
    </div>
  );
}

function Chip({ tone, children }: { tone: "ok" | "warn" | "err"; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "rounded px-1.5 py-0.5 font-medium ring-1",
        tone === "ok" && "bg-emerald-50 text-emerald-700 ring-emerald-200",
        tone === "warn" && "bg-amber-50 text-amber-800 ring-amber-200",
        tone === "err" && "bg-red-50 text-red-700 ring-red-200"
      )}
    >
      {children}
    </span>
  );
}
