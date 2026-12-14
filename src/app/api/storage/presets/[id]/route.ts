import { q } from "@/lib/db";
import { requireUser, withAuth } from "@/lib/auth";

export const DELETE = withAuth(async (req: Request, rc: RouteContext<"/api/storage/presets/[id]">) => {
  const user = await requireUser(req);
  await q("DELETE FROM presets WHERE id = $1 AND owner_id = $2", [Number((await rc.params).id), user.id]);
  return Response.json({ ok: true });
});
