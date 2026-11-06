import NextAuth from "next-auth";
import type { Provider } from "next-auth/providers";
import Google from "next-auth/providers/google";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";
import Credentials from "next-auth/providers/credentials";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { users, userRoles } from "@/db/schema";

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
  const [found] = await db
    .select()
    .from(users)
    .where(eq(sql`lower(${users.email})`, email))
    .limit(1);
  if (found) return found;

  if (!adminEmails.includes(email)) return null;

  const [created] = await db
    .insert(users)
    .values({ email, fullName: name || email.split("@")[0] })
    .returning();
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
      if (user?.email) {
        const [dbUser] = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(sql`lower(${users.email})`, user.email.toLowerCase()))
          .limit(1);
        token.uid = dbUser?.id;
      }
      return token;
    },
    async session({ session, token }) {
      if (token.uid && session.user) {
        (session.user as { id?: string }).id = token.uid as string;
      }
      return session;
    },
  },
});
