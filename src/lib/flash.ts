import { cookies } from "next/headers";

/** Igual que FLASH_COOKIE en components/toast.tsx */
const FLASH_COOKIE = "lead_flash";

/**
 * Mensaje breve para mostrar en la página a la que se redirige (lo lee el Toaster y lo borra).
 * Úsalo en server actions justo antes de redirect().
 */
export async function flash(text: string, tone: "ok" | "error" | "info" = "ok") {
  (await cookies()).set(FLASH_COOKIE, encodeURIComponent(`${tone}|${text}`), {
    path: "/",
    maxAge: 30,
    httpOnly: false, // lo lee el navegador
    sameSite: "lax",
  });
}
