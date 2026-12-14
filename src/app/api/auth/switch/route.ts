import { one } from "@/lib/db";
import { WS_COOKIE, cookie, HttpError, requireUser, withAuth } from "@/lib/auth";

export const POST = withAuth(async (req: Request) => {
  const user = await requireUser(req);
  const { workspace_id } = await req.json();
  const ok = await one("SELECT 1 FROM workspace_members WHERE workspace_id = $1 AND user_id = $2", [workspace_id, user.id]);
  if (!ok) throw new HttpError(403, "Você não faz parte dessa coleção.");
  const res = Response.json({ ok: true });
  res.headers.append("Set-Cookie", cookie(WS_COOKIE, String(workspace_id), 365 * 86400));
  return res;
});
