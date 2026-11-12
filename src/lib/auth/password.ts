/**
 * Inicio de sesión con correo + contraseña (además de Google / Microsoft).
 *
 *  - Las contraseñas se guardan con bcrypt (costo 12). Nunca en texto plano.
 *  - Nadie se registra solo: solo los correos dados de alta y activos.
 *  - La contraseña se crea o se restablece con un enlace de un solo uso enviado por correo (vence en 60 min).
 *  - Límite de intentos: 5 fallidos por correo cada 15 min; 30 por IP.
 *  - Los mensajes nunca dicen si un correo está registrado o no.
 *  - En login_attempts no se guarda el correo, sino su huella (ver email-crypto.ts).
 */
import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import bcrypt from "bcryptjs";
import { and, eq, gt, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { loginAttempts, passwordTokens, users } from "@/db/schema";
import { sendEmail } from "@/lib/services/email";
import { attemptKey, emailColumns, emailMatches, readEmail } from "@/lib/auth/email-crypto";

const COST = 12;
const WINDOW_MIN = 15;
const MAX_FAILS_PER_EMAIL = 5;
const MAX_FAILS_PER_IP = 30;
const MAX_LINKS_PER_EMAIL_HOUR = 3;
const MAX_LINKS_PER_IP_HOUR = 10;
const TOKEN_MINUTES = 60;
/** Sesión en un dispositivo prestado o compartido */
export const SHORT_SESSION_HOURS = 8;
export const MIN_PASSWORD = 8;

/* ───────────── Hash ───────────── */

export const hashPassword = (password: string) => bcrypt.hash(password, COST);

// Hash de relleno (de una clave aleatoria descartada): si el correo no existe o no tiene contraseña,
// igual se compara algo, para que la respuesta tarde lo mismo y no delate qué correos existen
const DUMMY_HASH = "$2b$12$GrEre.19fXNynqKAQVaZGuD4aHJ4q72ZtjBhFYy0i4URVX/HnxxzO";

export async function verifyPassword(password: string, hash: string | null) {
  const ok = await bcrypt.compare(password, hash ?? DUMMY_HASH);
  return ok && !!hash;
}

/* ───────────── Reglas de la contraseña ───────────── */

const COMMON = new Set([
  "12345678", "123456789", "1234567890", "password", "password1", "contraseña", "contrasena", "qwertyui",
  "qwerty123", "11111111", "00000000", "abc12345", "iloveyou", "12341234", "87654321", "lead2024", "lead2025",
  "lead2026", "ulima123", "ulima2025", "ulima2026", "leadulima", "admin123", "welcome1", "bienvenido",
]);

/** Devuelve un mensaje si la contraseña no sirve; null si está bien */
export function passwordProblem(password: string, email: string): string | null {
  if (password.length < MIN_PASSWORD) return `Usa al menos ${MIN_PASSWORD} caracteres.`;
  if (Buffer.byteLength(password, "utf8") > 72) return "La contraseña es demasiado larga (máximo 72 caracteres).";
  const lower = password.toLowerCase();
  if (COMMON.has(lower) || /^(.)\1+$/.test(password)) return "Esa contraseña es muy fácil de adivinar. Elige otra.";
  const name = email.split("@")[0]?.toLowerCase() ?? "";
  if (name.length >= 4 && lower.includes(name)) return "La contraseña no puede contener tu correo.";
  return null;
}

/* ───────────── Límite de intentos ───────────── */

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}

const since = (minutes: number) => new Date(Date.now() - minutes * 60_000);

async function countAttempts(kind: string, by: { email?: string; ip?: string | null }, minutes: number, onlyFails: boolean) {
  if (!by.email && !by.ip) return 0;
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(loginAttempts)
    .where(
      and(
        eq(loginAttempts.kind, kind),
        by.email ? eq(loginAttempts.email, attemptKey(by.email)) : eq(loginAttempts.ip, by.ip!),
        gt(loginAttempts.createdAt, since(minutes)),
        onlyFails ? eq(loginAttempts.success, false) : undefined
      )
    );
  return row?.n ?? 0;
}

export async function isLoginBlocked(email: string, ip: string | null) {
  const [byEmail, byIp] = await Promise.all([
    countAttempts("login", { email }, WINDOW_MIN, true),
    ip ? countAttempts("login", { ip }, WINDOW_MIN, true) : 0,
  ]);
  return byEmail >= MAX_FAILS_PER_EMAIL || byIp >= MAX_FAILS_PER_IP;
}

export async function recordAttempt(kind: "login" | "reset", email: string, ip: string | null, success: boolean) {
  await db.insert(loginAttempts).values({ kind, email: attemptKey(email), ip, success });
  if (kind === "login" && success)
    // Entró bien: se olvidan sus intentos fallidos
    await db.delete(loginAttempts).where(and(eq(loginAttempts.kind, "login"), eq(loginAttempts.email, attemptKey(email))));
  // Limpieza de registros viejos
  await db.delete(loginAttempts).where(lt(loginAttempts.createdAt, since(60 * 48)));
}

/* ───────────── Enlaces para crear / restablecer ───────────── */

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Crea un enlace nuevo (anula los anteriores) y lo envía por correo */
export async function sendPasswordLink(user: { id: string; email: string; fullName: string; hasPassword: boolean }) {
  const token = randomBytes(32).toString("base64url");
  await db
    .update(passwordTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(passwordTokens.userId, user.id), isNull(passwordTokens.usedAt)));
  await db.insert(passwordTokens).values({
    userId: user.id,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + TOKEN_MINUTES * 60_000),
  });
  await db.delete(passwordTokens).where(lt(passwordTokens.expiresAt, since(60 * 48)));

  return sendEmail(user.email, {
    title: user.hasPassword ? "Restablece tu contraseña de LEAD" : "Crea tu contraseña de LEAD",
    body: `Hola, ${user.fullName.split(" ")[0]}. Usa este botón para ${
      user.hasPassword ? "elegir una nueva contraseña" : "crear tu contraseña"
    }. El enlace sirve una sola vez y vence en ${TOKEN_MINUTES} minutos.\n\nSi no lo pediste, ignora este correo: tu cuenta sigue igual.`,
    link: `/login/nueva-contrasena?token=${token}`,
    cta: user.hasPassword ? "Elegir nueva contraseña" : "Crear contraseña",
  });
}

/**
 * Pedido de enlace desde la pantalla de inicio de sesión.
 * Siempre responde igual (no revela si el correo existe).
 */
export async function requestPasswordLink(rawEmail: string) {
  const email = rawEmail.trim().toLowerCase();
  if (!email.includes("@")) return;
  const ip = await clientIp();
  const [byEmail, byIp] = await Promise.all([
    countAttempts("reset", { email }, 60, false),
    ip ? countAttempts("reset", { ip }, 60, false) : 0,
  ]);
  await recordAttempt("reset", email, ip, false);
  if (byEmail >= MAX_LINKS_PER_EMAIL_HOUR || byIp >= MAX_LINKS_PER_IP_HOUR) return;

  const [u] = await db
    .select({ id: users.id, ...emailColumns, fullName: users.fullName, isActive: users.isActive, passwordHash: users.passwordHash })
    .from(users)
    .where(emailMatches(email))
    .limit(1);
  if (!u || !u.isActive) return;
  await sendPasswordLink({ id: u.id, email: readEmail(u), fullName: u.fullName, hasPassword: !!u.passwordHash });
}

/** Busca un enlace válido (sin usar y sin vencer) */
export async function findValidToken(token: string) {
  if (!token || token.length > 100) return null;
  const [row] = await db
    .select({ id: passwordTokens.id, userId: passwordTokens.userId, ...emailColumns, isActive: users.isActive })
    .from(passwordTokens)
    .innerJoin(users, eq(users.id, passwordTokens.userId))
    .where(
      and(
        eq(passwordTokens.tokenHash, sha256(token)),
        isNull(passwordTokens.usedAt),
        gt(passwordTokens.expiresAt, new Date())
      )
    )
    .limit(1);
  return row && row.isActive ? { id: row.id, userId: row.userId, email: readEmail(row) } : null;
}

/**
 * Guarda la nueva contraseña con un enlace válido.
 * Si ya tenía contraseña, se cierran todas sus sesiones abiertas.
 */
export async function setPasswordWithToken(token: string, password: string): Promise<{ error?: string; ok?: true }> {
  const t = await findValidToken(token);
  if (!t) return { error: "El enlace no es válido o ya venció. Pide uno nuevo." };
  const problem = passwordProblem(password, t.email);
  if (problem) return { error: problem };

  // Marca el enlace como usado antes de cambiar nada (evita usarlo dos veces a la vez)
  const used = await db
    .update(passwordTokens)
    .set({ usedAt: new Date() })
    .where(and(eq(passwordTokens.id, t.id), isNull(passwordTokens.usedAt)))
    .returning({ id: passwordTokens.id });
  if (!used.length) return { error: "El enlace ya se usó. Pide uno nuevo." };

  const [u] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, t.userId)).limit(1);
  await db
    .update(users)
    .set({
      passwordHash: await hashPassword(password),
      mustChangePassword: false,
      ...(u?.passwordHash ? { passwordChangedAt: new Date() } : {}),
      updatedAt: new Date(),
    })
    .where(eq(users.id, t.userId));
  await db.delete(loginAttempts).where(and(eq(loginAttempts.kind, "login"), eq(loginAttempts.email, attemptKey(t.email))));
  return { ok: true };
}

/**
 * La persona (con sesión iniciada) crea o cambia su contraseña.
 *  - Si ya tenía una, debe escribir la actual, y se cierran sus otras sesiones.
 *  - Si entró con Google y no tenía, la crea sin más (Google ya confirmó que es ella).
 * Devuelve `relogin: true` cuando hay que renovar la sesión actual.
 */
export async function setOwnPassword(
  userId: string,
  current: string,
  password: string
): Promise<{ error?: string; relogin?: boolean; email?: string }> {
  const [u] = await db
    .select({ ...emailColumns, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!u) return { error: "Tu cuenta ya no existe." };
  const userEmail = readEmail(u);
  if (u.passwordHash) {
    const ip = await clientIp();
    const email = userEmail;
    if (await isLoginBlocked(email, ip)) return { error: "Demasiados intentos fallidos. Espera 15 minutos." };
    if (!(await verifyPassword(current, u.passwordHash))) {
      await recordAttempt("login", email, ip, false);
      return { error: "Tu contraseña actual no es correcta." };
    }
    if (current === password) return { error: "La nueva contraseña debe ser distinta de la actual." };
  }
  const problem = passwordProblem(password, userEmail);
  if (problem) return { error: problem };
  await db
    .update(users)
    .set({
      passwordHash: await hashPassword(password),
      mustChangePassword: false,
      ...(u.passwordHash ? { passwordChangedAt: new Date() } : {}),
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
  return { relogin: !!u.passwordHash, email: userEmail };
}

/** El admin pone una contraseña temporal: la persona deberá cambiarla al entrar */
export async function setTemporaryPassword(userId: string, email: string, password: string): Promise<string | null> {
  const problem = passwordProblem(password, email);
  if (problem) return problem;
  const [u] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, userId)).limit(1);
  await db
    .update(users)
    .set({
      passwordHash: await hashPassword(password),
      mustChangePassword: true,
      // Si ya tenía contraseña, se cierran sus sesiones abiertas
      ...(u?.passwordHash ? { passwordChangedAt: new Date() } : {}),
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
  await db.delete(loginAttempts).where(and(eq(loginAttempts.kind, "login"), eq(loginAttempts.email, attemptKey(email))));
  return null;
}
