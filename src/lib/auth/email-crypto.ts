/**
 * Cifrado de correos de usuarios.
 *
 *  - users.email_enc: el correo cifrado con AES-256-GCM (se puede descifrar para enviar correos y mostrarlo).
 *  - users.email_hash: HMAC-SHA256 del correo en minúsculas, para buscar a la persona al iniciar sesión
 *    sin descifrar toda la tabla. No se puede revertir.
 *  - users.email: el formato antiguo (texto plano). Queda vacío cuando el correo se cifra.
 *
 * Ambas claves salen de EMAIL_KEY (32 bytes en base64). La misma clave debe estar en Vercel y en .env.local.
 * ⚠ Si EMAIL_KEY se pierde, los correos cifrados no se pueden recuperar: guárdala en un lugar seguro.
 *
 * Sin EMAIL_KEY la app sigue funcionando con correos en texto plano (y lo advierte en Administración → Usuarios).
 */
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";
import { eq, or, sql, type SQL } from "drizzle-orm";
import { users } from "@/db/schema";

type Keys = { enc: Buffer; mac: Buffer };
let cached: Keys | null | undefined;

function keys(): Keys | null {
  if (cached !== undefined) return cached;
  const raw = process.env.EMAIL_KEY?.trim();
  if (!raw) {
    cached = null;
    return null;
  }
  const master = Buffer.from(raw, "base64");
  if (master.length !== 32) throw new Error("EMAIL_KEY debe ser de 32 bytes en base64 (ver README).");
  cached = {
    enc: Buffer.from(hkdfSync("sha256", master, Buffer.alloc(0), "lead-email-enc-v1", 32)),
    mac: Buffer.from(hkdfSync("sha256", master, Buffer.alloc(0), "lead-email-index-v1", 32)),
  };
  return cached;
}

/** ¿Está activo el cifrado (hay EMAIL_KEY)? */
export const emailEncryptionEnabled = () => keys() !== null;

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** Huella para buscar (null si no hay clave) */
export function emailHash(email: string): string | null {
  const k = keys();
  if (!k) return null;
  return createHmac("sha256", k.mac).update(normalizeEmail(email)).digest("base64url");
}

export function encryptEmail(email: string): string | null {
  const k = keys();
  if (!k) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", k.enc, iv);
  const ct = Buffer.concat([cipher.update(normalizeEmail(email), "utf8"), cipher.final()]);
  return `v1.${iv.toString("base64url")}.${ct.toString("base64url")}.${cipher.getAuthTag().toString("base64url")}`;
}

export function decryptEmail(value: string | null | undefined): string | null {
  if (!value) return null;
  const k = keys();
  if (!k) return null;
  const [version, iv, ct, tag] = value.split(".");
  if (version !== "v1" || !iv || !ct || !tag) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", k.enc, Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8");
  } catch {
    console.error("decryptEmail: no se pudo descifrar (¿EMAIL_KEY distinta?)");
    return null;
  }
}

/** Columnas a seleccionar para poder leer el correo de un usuario */
export const emailColumns = { emailEnc: users.emailEnc, emailPlain: users.email };

/** Correo legible de una fila (cifrado o, en filas antiguas, texto plano) */
export function readEmail(row: { emailEnc?: string | null; emailPlain?: string | null }): string {
  return decryptEmail(row.emailEnc) ?? row.emailPlain ?? "";
}

/** Condición para encontrar a un usuario por su correo (sirve con correos cifrados y antiguos) */
export function emailMatches(email: string): SQL {
  const e = normalizeEmail(email);
  const h = emailHash(e);
  const plain = eq(sql`lower(${users.email})`, e);
  return h ? or(eq(users.emailHash, h), plain)! : plain;
}

/** Valores a guardar en la tabla users para un correo (cifrado si hay clave) */
export function emailValues(email: string) {
  const e = normalizeEmail(email);
  const enc = encryptEmail(e);
  return enc ? { email: null, emailEnc: enc, emailHash: emailHash(e) } : { email: e, emailEnc: null, emailHash: null };
}

/** Lo que se guarda en login_attempts en lugar del correo (huella si hay clave) */
export const attemptKey = (email: string) => emailHash(email) ?? normalizeEmail(email);
