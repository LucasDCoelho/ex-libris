import { q } from "@/lib/db";
import { can, getContext, withAuth } from "@/lib/auth";

// Equipe da coleção atual: membros, convites ativos e atividade recente
export const GET = withAuth(async (req: Request) => {
  const ctx = await getContext(req);
  const [members, invites, activity] = await Promise.all([
    q(`SELECT u.id, u.name, u.email, m.role, m.joined_at,
              (SELECT COALESCE(SUM(quantity),0)::int FROM collection c WHERE c.workspace_id = $1 AND c.added_by = u.id) AS added
       FROM workspace_members m JOIN users u ON u.id = m.user_id
       WHERE m.workspace_id = $1 ORDER BY (m.role = 'owner') DESC, m.joined_at`, [ctx.ws.id]),
    can(ctx.role, "manage_team")
      ? q(`SELECT code, role, max_uses, uses, expires_at, created_at FROM invites
           WHERE workspace_id = $1 AND NOT revoked AND (expires_at IS NULL OR expires_at > now())
             AND (max_uses IS NULL OR uses < max_uses) ORDER BY created_at DESC`, [ctx.ws.id])
      : Promise.resolve([]),
    q(`SELECT a.id, a.action, a.summary, a.created_at, u.name AS user_name
       FROM activity a LEFT JOIN users u ON u.id = a.user_id
       WHERE a.workspace_id = $1 ORDER BY a.created_at DESC LIMIT 60`, [ctx.ws.id]),
  ]);
  return Response.json({ me: ctx.user.id, role: ctx.role, ws: ctx.ws, members, invites, activity });
});
