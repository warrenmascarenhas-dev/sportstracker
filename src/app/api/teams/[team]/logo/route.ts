import { getUser } from "@/lib/auth";
import { loadAccess } from "@/lib/context";
import { one } from "@/lib/db";

/** Team members only. */
export async function GET(_req: Request, { params }: { params: Promise<{ team: string }> }) {
  const user = await getUser();
  if (!user) return new Response("Sign in again.", { status: 401 });
  const ctx = await loadAccess(user, (await params).team);
  const logo = ctx && (await one<{ type: string; data: Uint8Array }>("select type, data from team_logo where team_id = $1", [ctx.team.id]));
  if (!logo) return new Response("Not found.", { status: 404 });
  return new Response(new Uint8Array(logo.data), {
    headers: {
      "Content-Type": logo.type, "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
