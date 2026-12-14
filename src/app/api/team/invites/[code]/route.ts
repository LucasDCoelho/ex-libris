import { q } from "@/lib/db";
import { assertCan, getContext, withAuth } from "@/lib/auth";

export const DELETE = withAuth(async (req: Request, rc: RouteContext<"/api/team/invites/[code]">) => {
  const ctx = await getContext(req);
  assertCan(ctx, "manage_team");
  await q("UPDATE invites SET revoked = true WHERE code = $1 AND workspace_id = $2", [(await rc.params).code, ctx.ws.id]);
  return Response.json({ ok: true });
});
