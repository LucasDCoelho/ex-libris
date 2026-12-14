import { one, q } from "@/lib/db";
import { assertCan, getContext, HttpError, logActivity, ROLE_LABEL, withAuth } from "@/lib/auth";

type Member = { name: string; role: string };

// Dono muda o papel de alguém
export const PATCH = withAuth(async (req: Request, rc: RouteContext<"/api/team/members/[userId]">) => {
  const ctx = await getContext(req);
  assertCan(ctx, "manage_team");
  const uid = Number((await rc.params).userId);
  const { role } = await req.json();
  if (role !== "editor" && role !== "helper") throw new HttpError(400, "Papel inválido.");
  const m = await one<Member>("SELECT u.name, m.role FROM workspace_members m JOIN users u ON u.id = m.user_id WHERE m.workspace_id = $1 AND m.user_id = $2", [ctx.ws.id, uid]);
  if (!m || m.role === "owner") throw new HttpError(400, "Não dá pra mudar o papel do dono.");
  await q("UPDATE workspace_members SET role = $1 WHERE workspace_id = $2 AND user_id = $3", [role, ctx.ws.id, uid]);
  await logActivity(ctx, "role", `mudou ${m.name} para ${ROLE_LABEL[role as "editor" | "helper"]}`);
  return Response.json({ ok: true });
});

// Dono remove alguém, ou a própria pessoa sai da equipe
export const DELETE = withAuth(async (req: Request, rc: RouteContext<"/api/team/members/[userId]">) => {
  const ctx = await getContext(req);
  const uid = Number((await rc.params).userId);
  const self = uid === ctx.user.id;
  if (!self) assertCan(ctx, "manage_team");
  const m = await one<Member>("SELECT u.name, m.role FROM workspace_members m JOIN users u ON u.id = m.user_id WHERE m.workspace_id = $1 AND m.user_id = $2", [ctx.ws.id, uid]);
  if (!m) throw new HttpError(404, "Essa pessoa não está na equipe.");
  if (m.role === "owner") throw new HttpError(400, "O dono não pode sair da própria coleção.");
  await q("DELETE FROM workspace_members WHERE workspace_id = $1 AND user_id = $2", [ctx.ws.id, uid]);
  await logActivity(ctx, "leave", self ? "saiu da equipe" : `removeu ${m.name} da equipe`);
  return Response.json({ ok: true });
});
