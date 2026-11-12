/**
 * Cifra los correos de usuarios que ya existen (ver src/lib/auth/email-crypto.ts).
 *
 *   npm run emails:cifrar            → paso 1: cifra cada correo y comprueba que se descifra igual.
 *                                       El texto original se mantiene (se puede repetir sin riesgo).
 *   npm run emails:borrar-texto      → paso 2: borra el correo en texto plano de los que ya están cifrados
 *                                       (comprobando uno por uno), y limpia correos del historial
 *                                       y de los intentos de inicio de sesión.
 *
 * Agrega --prueba para ver qué haría sin cambiar nada.
 * Necesita EMAIL_KEY y DATABASE_URL en .env.local (la MISMA EMAIL_KEY que está en Vercel).
 */
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "../src/db";
import { activityLog, loginAttempts, users } from "../src/db/schema";
import { decryptEmail, emailEncryptionEnabled, emailHash, encryptEmail, normalizeEmail } from "../src/lib/auth/email-crypto";

const args = process.argv.slice(2);
const dryRun = args.includes("--prueba");
const wipe = args.includes("--borrar-texto");

async function encryptPending() {
  const rows = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(and(isNotNull(users.email), isNull(users.emailEnc)));
  console.log(`Correos por cifrar: ${rows.length}`);
  const seen = new Map<string, string>();
  let done = 0;
  for (const r of rows) {
    const email = normalizeEmail(r.email!);
    const enc = encryptEmail(email)!;
    const hash = emailHash(email)!;
    if (decryptEmail(enc) !== email) throw new Error(`La comprobación falló para el usuario ${r.id}. No se cambió nada más.`);
    if (seen.has(hash)) throw new Error(`Dos usuarios tienen el mismo correo (${seen.get(hash)} y ${r.id}). Corrígelo antes.`);
    seen.set(hash, r.id);
    if (!dryRun) await db.update(users).set({ emailEnc: enc, emailHash: hash }).where(eq(users.id, r.id));
    done++;
  }
  console.log(`${dryRun ? "[prueba] Se cifrarían" : "✓ Cifrados"}: ${done}. El texto original se mantiene hasta el paso 2.`);
}

async function wipePlaintext() {
  const rows = await db
    .select({ id: users.id, email: users.email, emailEnc: users.emailEnc })
    .from(users)
    .where(and(isNotNull(users.email), isNotNull(users.emailEnc)));
  const pending = await db.select({ n: sql<number>`count(*)::int` }).from(users).where(and(isNotNull(users.email), isNull(users.emailEnc)));
  if (pending[0].n > 0) throw new Error(`Hay ${pending[0].n} correo(s) sin cifrar. Ejecuta primero: npm run emails:cifrar`);

  let wiped = 0;
  for (const r of rows) {
    // Solo se borra si el cifrado devuelve exactamente el mismo correo
    if (decryptEmail(r.emailEnc) !== normalizeEmail(r.email!)) {
      throw new Error(`El correo cifrado del usuario ${r.id} no coincide (¿EMAIL_KEY distinta a la usada al cifrar?). No se borró nada más.`);
    }
    if (!dryRun) await db.update(users).set({ email: null }).where(eq(users.id, r.id));
    wiped++;
  }
  console.log(`${dryRun ? "[prueba] Se borraría" : "✓ Borrado"} el texto plano de ${wiped} correo(s).`);

  // Historial: "dio acceso a Ana (ana@correo.com)" → "dio acceso a Ana"
  const pattern = String.raw` \([^()\s@]+@[^()\s]+\)`;
  const [hist] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(activityLog)
    .where(sql`${activityLog.summary} ~ ${pattern}`);
  if (!dryRun)
    await db
      .update(activityLog)
      .set({ summary: sql`regexp_replace(${activityLog.summary}, ${pattern}, '', 'g')` })
      .where(sql`${activityLog.summary} ~ ${pattern}`);
  console.log(`${dryRun ? "[prueba] Se limpiarían" : "✓ Limpiados"} ${hist.n} registro(s) del historial con correos.`);

  // Intentos de inicio de sesión: solo sirven para contar; se borran (desde ahora guardan la huella)
  const [att] = await db.select({ n: sql<number>`count(*)::int` }).from(loginAttempts).where(sql`${loginAttempts.email} like '%@%'`);
  if (!dryRun) await db.delete(loginAttempts).where(sql`${loginAttempts.email} like '%@%'`);
  console.log(`${dryRun ? "[prueba] Se borrarían" : "✓ Borrados"} ${att.n} intento(s) de inicio de sesión con correo visible.`);
}

async function main() {
  if (!emailEncryptionEnabled()) throw new Error("Falta EMAIL_KEY en .env.local (debe ser la misma que en Vercel).");
  if (dryRun) console.log("Modo prueba: no se cambia nada.\n");
  if (wipe) await wipePlaintext();
  else await encryptPending();
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("✗", e instanceof Error ? e.message : e);
    process.exit(1);
  });
