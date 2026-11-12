import NextAuth, { CredentialsSignin } from "next-auth";
import type { Provider } from "next-auth/providers";
import Google from "next-auth/providers/google";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";
import Credentials from "next-auth/providers/credentials";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, userRoles } from "@/db/schema";
import { emailMatches, emailValues } from "@/lib/auth/email-crypto";
import { clientIp, isLoginBlocked, recordAttempt, SHORT_SESSION_HOURS, verifyPassword } from "@/lib/auth/password";

/** Correo o contraseña incorrectos (mismo mensaje en ambos casos) */
class InvalidLogin extends CredentialsSignin {
  code = "invalid";
}
/** Demasiados intentos fallidos seguidos */
class TooManyAttempts extends CredentialsSignin {
  code = "too_many";
}

/**
 * Nadie se registra solo: solo pueden entrar los correos que el admin dio de alta
 * (tabla users, activos). Los correos de ADMIN_EMAILS se crean como admin
 * la primera vez que entran, para poder arrancar el sistema.
 */

const adminEmails = (process.env.ADMIN_EMAILS ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

export const devLoginEnabled =
  process.env.AUTH_DEV_LOGIN === "true" && process.env.NODE_ENV !== "production";

const providers: Provider[] = [];
if (process.env.AUTH_GOOGLE_ID) providers.push(Google);
if (process.env.AUTH_MICROSOFT_ENTRA_ID_ID) providers.push(MicrosoftEntraID);
// Correo + contraseña (se desactiva con AUTH_PASSWORD="false")
export const passwordLoginEnabled = process.env.AUTH_PASSWORD !== "false";
if (passwordLoginEnabled) {
  providers.push(
    Credentials({
      id: "password",
      name: "Correo y contraseña",
      credentials: { email: {}, password: {}, shared: {} },
      async authorize(creds) {
        const email = String(creds?.email ?? "").trim().toLowerCase();
        const password = String(creds?.password ?? "");
        if (!email || !password || password.length > 200) throw new InvalidLogin();
        const ip = await clientIp();
        if (await isLoginBlocked(email, ip)) throw new TooManyAttempts();

        const [u] = await db
          .select({ id: users.id, fullName: users.fullName, isActive: users.isActive, passwordHash: users.passwordHash })
          .from(users)
          .where(emailMatches(email))
          .limit(1);
        // Siempre se compara (aunque el correo no exista) para tardar lo mismo
        const ok = await verifyPassword(password, u?.passwordHash ?? null);
        if (!u || !u.isActive || !ok) {
          await recordAttempt("login", email, ip, false);
          throw new InvalidLogin();
        }
        await recordAttempt("login", email, ip, true);
        return { id: u.id, email, name: u.fullName, shortSession: creds?.shared === "on" };
      },
    })
  );
}

if (devLoginEnabled) {
  providers.push(
    Credentials({
      id: "dev",
      name: "Desarrollo",
      credentials: { email: { label: "Correo", type: "email" } },
      async authorize(creds) {
        const email = String(creds?.email ?? "").trim().toLowerCase();
        if (!email) return null;
        return { email, name: email };
      },
    })
  );
}

export const enabledProviders = providers.map((p) => {
  const id = typeof p === "function" ? p().id : p.id;
  return id;
});

async function findOrBootstrapUser(email: string, name?: string | null) {
  const cols = { id: users.id, isActive: users.isActive, avatarUrl: users.avatarUrl };
  const [found] = await db.select(cols).from(users).where(emailMatches(email)).limit(1);
  if (found) return found;

  if (!adminEmails.includes(email)) return null;

  const [created] = await db
    .insert(users)
    .values({ ...emailValues(email), fullName: name || email.split("@")[0] })
    .returning(cols);
  await db.insert(userRoles).values({ userId: created.id, role: "admin" });
  return created;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  pages: { signIn: "/login", error: "/login" },
  trustHost: true,
  callbacks: {
    async signIn({ user }) {
      const email = user.email?.toLowerCase();
      if (!email) return false;
      const dbUser = await findOrBootstrapUser(email, user.name);
      if (!dbUser || !dbUser.isActive) return false;
      await db
        .update(users)
        .set({
          lastLoginAt: new Date(),
          avatarUrl: dbUser.avatarUrl ?? user.image ?? null,
        })
        .where(eq(users.id, dbUser.id));
      return true;
    },
    async jwt({ token, user }) {
      if (user) {
        token.authAt = Date.now();
        // Dispositivo prestado: la sesión vence en pocas horas aunque no cierre sesión
        if ((user as { shortSession?: boolean }).shortSession)
          token.until = Date.now() + SHORT_SESSION_HOURS * 3_600_000;
      } else if (typeof token.until === "number" && Date.now() > token.until) {
        return null;
      }
      if (user?.email) {
        const [dbUser] = await db
          .select({ id: users.id })
          .from(users)
          .where(emailMatches(user.email))
          .limit(1);
        token.uid = dbUser?.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (token.uid && session.user) {
        (session.user as { id?: string }).id = token.uid as string;
      }
      // Cuándo inició sesión: si después cambió su contraseña, esta sesión deja de valer
      (session as { authAt?: number }).authAt = typeof token.authAt === "number" ? token.authAt : undefined;
      // Sesión de dispositivo prestado (se mantiene al renovarla tras cambiar la contraseña)
      (session as { short?: boolean }).short = typeof token.until === "number";
      return session;
    },
  },
});
