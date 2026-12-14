import { one, tx } from "@/lib/db";
import { WS_COOKIE, cookie, getUser, HttpError, requireUser, ROLE_LABEL, type Role, withAuth } from "@/lib/auth";
import { findValidInvite } from "@/lib/invites";

// Informações públicas do convite (mostradas antes de entrar/criar conta)
export const GET = withAuth(async (req: Request, ctx: RouteContext<"/api/invites/[code]">) => {
  const inv = await findValidInvite((await ctx.params).code);
  if (!inv) throw new HttpError(404, "Esse convite não existe mais ou expirou.");
  const user = await getUser(req);
  const already = user ? !!(await one("SELECT 1 FROM workspace_members WHERE workspace_id = $1 AND user_id = $2", [inv.workspace_id, user.id])) : false;
  return Response.json({ owner_name: inv.owner_name, ws_name: inv.ws_name, role: inv.role, role_label: ROLE_LABEL[inv.role as Role], logged_in: !!user, me_name: user?.name ?? null, already });
});

// Aceitar o convite (usuário já logado)
export const POST = withAuth(async (req: Request, ctx: RouteContext<"/api/invites/[code]">) => {
  const user = await requireUser(req);
  const inv = await findValidInvite((await ctx.params).code);
  if (!inv) throw new HttpError(404, "Esse convite não existe mais ou expirou.");
  if (inv.owner_id === user.id) throw new HttpError(400, "Esse convite é da sua própria biblioteca.");
  const already = await one("SELECT 1 FROM workspace_members WHERE workspace_id = $1 AND user_id = $2", [inv.workspace_id, user.id]);
  if (!already) {
    await tx([
      ["INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1, $2, $3)", [inv.workspace_id, user.id, inv.role]],
      ["UPDATE invites SET uses = uses + 1 WHERE code = $1", [inv.code]],
      ["INSERT INTO activity (workspace_id, user_id, action, summary) VALUES ($1, $2, 'join', $3)",
        [inv.workspace_id, user.id, `entrou na equipe como ${ROLE_LABEL[inv.role as Role]}`]],
    ]);
  }
  const res = Response.json({ ok: true, workspace_id: inv.workspace_id });
  res.headers.append("Set-Cookie", cookie(WS_COOKIE, String(inv.workspace_id), 365 * 86400));
  return res;
});
