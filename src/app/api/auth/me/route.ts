import { q } from "@/lib/db";
import { can, getContext, withAuth } from "@/lib/auth";

export const GET = withAuth(async (req: Request) => {
  const ctx = await getContext(req);
  const workspaces = await q(
    `SELECT w.id, w.name, m.role, o.name AS owner_name, (w.owner_id = $1) AS mine,
            (SELECT COALESCE(SUM(quantity),0)::int FROM collection c WHERE c.workspace_id = w.id) AS copies
     FROM workspace_members m JOIN workspaces w ON w.id = m.workspace_id JOIN users o ON o.id = w.owner_id
     WHERE m.user_id = $1 ORDER BY (w.owner_id = $1) DESC, w.name`,
    [ctx.user.id],
  );
  return Response.json({
    user: ctx.user,
    current: { ...ctx.ws, role: ctx.role, mine: ctx.ws.owner_id === ctx.user.id },
    permissions: {
      edit_any_card: can(ctx.role, "edit_any_card"),
      manage_locations: can(ctx.role, "manage_locations"),
      manage_team: can(ctx.role, "manage_team"),
    },
    workspaces,
  });
});
