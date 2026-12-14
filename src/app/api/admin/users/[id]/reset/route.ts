import { one } from "@/lib/db";
import { createResetToken, HttpError, requireAdmin, withAuth } from "@/lib/auth";

// Gera um link de redefinição de senha pra alguém (só o administrador)
export const POST = withAuth(async (req: Request, rc: RouteContext<"/api/admin/users/[id]/reset">) => {
  const admin = await requireAdmin(req);
  const id = Number((await rc.params).id);
  const u = await one<{ name: string }>("SELECT name FROM users WHERE id = $1", [id]);
  if (!u) throw new HttpError(404, "Conta não encontrada.");
  const token = await createResetToken(id, admin.id);
  return Response.json({ path: `/redefinir/${token}`, name: u.name, expires_in_minutes: 60 });
});
