import { z } from "zod";
import { AuthError } from "@/lib/auth/session";

/** Estado que devuelven las server actions usadas con useActionState */
export type ActionState = { error?: string; ok?: boolean; message?: string } | undefined;

export const uuid = z.string().uuid();
export const optionalUuid = z
  .string()
  .optional()
  .transform((v) => (v ? v : null))
  .pipe(z.string().uuid().nullable());

export function str(fd: FormData, key: string) {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function strOrNull(fd: FormData, key: string) {
  const v = str(fd, key);
  return v === "" ? null : v;
}

export function list(fd: FormData, key: string) {
  return [...new Set(fd.getAll(key).filter((v): v is string => typeof v === "string" && v !== ""))];
}

export function uuidList(fd: FormData, key: string) {
  return list(fd, key).filter((v) => uuid.safeParse(v).success);
}

export function errorMessage(e: unknown, fallback: string) {
  if (e instanceof AuthError) return e.message;
  if (e instanceof z.ZodError) return e.issues[0]?.message ?? fallback;
  if (e instanceof ForbiddenError) return e.message;
  console.error(e);
  return fallback;
}

export class ForbiddenError extends Error {
  constructor(msg = "No tienes permiso para realizar esta acción.") {
    super(msg);
  }
}

export function assert(cond: unknown, msg?: string): asserts cond {
  if (!cond) throw new ForbiddenError(msg);
}
