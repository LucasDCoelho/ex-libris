import { one } from "@/lib/db";
import { assertCan, getContext, HttpError, logActivity, newInviteCode, ROLE_LABEL, type Role, withAuth } from "@/lib/auth";

// Cria um link de convite pra coleção atual
export const POST = withAuth(async (req: Request) => {
  const ctx = await getContext(req);
  assertCan(ctx, "manage_team");
  const b = await req.json().catch(() => ({}));
  const role: Role = b.role === "editor" ? "editor" : "helper";
  const maxUses = b.max_uses ? Math.max(1, Number(b.max_uses)) : null;
  const days = b.days ? Math.max(1, Number(b.days)) : 7;
  if (!Number.isFinite(days)) throw new HttpError(400, "Validade inválida.");
  const inv = await one<{ code: string }>(
    `INSERT INTO invites (code, workspace_id, created_by, role, max_uses, expires_at)
     VALUES ($1, $2, $3, $4, $5, now() + ($6 || ' days')::interval) RETURNING code`,
    [newInviteCode(), ctx.ws.id, ctx.user.id, role, maxUses, String(days)],
  );
  await logActivity(ctx, "invite", `criou um convite de ${ROLE_LABEL[role]}`);
  return Response.json({ code: inv!.code });
});
