import { q } from "@/lib/db";
import { requireAdmin, withAuth } from "@/lib/auth";

// Lista de contas do sistema (só o administrador)
export const GET = withAuth(async (req: Request) => {
  const admin = await requireAdmin(req);
  const users = await q(
    `SELECT u.id, u.name, u.email, u.is_admin, u.created_at,
            (SELECT COUNT(*)::int FROM workspace_members m WHERE m.user_id = u.id AND m.role <> 'owner') AS helping,
            (SELECT MAX(s.created_at) FROM sessions s WHERE s.user_id = u.id) AS last_login
     FROM users u ORDER BY u.created_at`,
  );
  return Response.json({ me: admin.id, users });
});
