import { loadSessionUser } from "@/lib/auth/session";
import { buildFeed, verifyFeedToken } from "@/lib/ical/feed";

export const dynamic = "force-dynamic";

/** Feed iCal personal: /api/calendar/<userId>.ics?t=<token> */
export async function GET(req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const userId = file.replace(/\.ics$/, "");
  const token = new URL(req.url).searchParams.get("t") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(userId) || !verifyFeedToken(userId, token)) {
    return new Response("Enlace no válido", { status: 404 });
  }
  const user = await loadSessionUser(userId);
  if (!user) return new Response("Usuario desactivado", { status: 404 });

  return new Response(await buildFeed(user), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="lead-ulima.ics"',
      "Cache-Control": "no-store",
    },
  });
}
