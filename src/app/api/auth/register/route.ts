import { one, tx } from "@/lib/db";
import { WS_COOKIE, cookie, createSession, hashPassword, HttpError, ROLE_LABEL, type Role, withAuth } from "@/lib/auth";
import { findValidInvite } from "@/lib/invites";
import { ensureOwnWorkspace } from "@/lib/workspaces";

/**
 * Cria conta. Qualquer pessoa pode criar a sua e ganha a própria biblioteca.
 * A primeira conta do sistema vira admin. Com um convite (opcional), a pessoa também entra como
 * ajudante/editor na biblioteca de quem convidou.
 */
export const POST = withAuth(async (req: Request) => {
  const b = await req.json().catch(() => ({}));
  const name = String(b.name ?? "").trim();
  const email = String(b.email ?? "").trim().toLowerCase();
  const password = String(b.password ?? "");
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, "Preencha nome e um e-mail válido.");
  if (password.length < 6) throw new HttpError(400, "A senha precisa de pelo menos 6 caracteres.");
  if (await one("SELECT 1 FROM users WHERE email = $1", [email])) throw new HttpError(409, "Já existe uma conta com esse e-mail. Faça login.");

  const { n: userCount } = (await one<{ n: number }>("SELECT COUNT(*)::int AS n FROM users"))!;
  const first = userCount === 0;
  const code = String(b.invite ?? "").trim();
  const invite = code ? await findValidInvite(code) : null;
  if (code && !invite) throw new HttpError(400, "Esse convite não existe mais ou expirou. Peça um link novo, ou crie a conta sem convite.");

  const { id: userId } = (await one<{ id: number }>(
    "INSERT INTO users (email, name, password_hash, is_admin) VALUES ($1, $2, $3, $4) RETURNING id",
    [email, name, await hashPassword(password), first],
  ))!;

  const created = { user_id: userId, ws_id: await ensureOwnWorkspace(userId, name) };
  // Bibliotecas novas começam sem locais: o assistente da aba Locais ajuda a montar as estantes

  let currentWs = created.ws_id;
  if (invite) {
    await tx([
      ["INSERT INTO workspace_members (workspace_id, user_id, role) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [invite.workspace_id, created.user_id, invite.role]],
      ["UPDATE invites SET uses = uses + 1 WHERE code = $1", [invite.code]],
      ["INSERT INTO activity (workspace_id, user_id, action, summary) VALUES ($1, $2, 'join', $3)",
        [invite.workspace_id, created.user_id, `entrou na equipe como ${ROLE_LABEL[invite.role as Role]}`]],
    ]);
    currentWs = invite.workspace_id;
  }

  const res = Response.json({ ok: true, workspace_id: currentWs });
  res.headers.append("Set-Cookie", await createSession(created.user_id));
  res.headers.append("Set-Cookie", cookie(WS_COOKIE, String(currentWs), 365 * 86400));
  return res;
});

/** A tela de cadastro pergunta se ainda não existe nenhuma conta (a primeira vira admin). */
export const GET = withAuth(async () => {
  const { n } = (await one<{ n: number }>("SELECT COUNT(*)::int AS n FROM users"))!;
  const admin = await one<{ name: string }>("SELECT name FROM users WHERE is_admin ORDER BY id LIMIT 1");
  return Response.json({ first: n === 0, admin_name: admin?.name ?? null });
});
