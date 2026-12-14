import { one, tx } from "@/lib/db";
import { cookie, createSession, hashPassword, HttpError, sha, WS_COOKIE, withAuth } from "@/lib/auth";

type Reset = { user_id: number; name: string; email: string };
const find = (token: string) =>
  one<Reset>(
    `SELECT r.user_id, u.name, u.email FROM password_resets r JOIN users u ON u.id = r.user_id
     WHERE r.token_hash = $1 AND r.used_at IS NULL AND r.expires_at > now()`,
    [sha(token)],
  );

// Mostra pra quem é o link (antes de digitar a senha nova)
export const GET = withAuth(async (_req: Request, rc: RouteContext<"/api/auth/reset/[token]">) => {
  const r = await find((await rc.params).token);
  if (!r) throw new HttpError(404, "Esse link de redefinição não vale mais. Peça um novo ao administrador.");
  return Response.json({ name: r.name, email: r.email });
});

// Define a senha nova, desconecta todos os aparelhos e já entra
export const POST = withAuth(async (req: Request, rc: RouteContext<"/api/auth/reset/[token]">) => {
  const token = (await rc.params).token;
  const r = await find(token);
  if (!r) throw new HttpError(404, "Esse link de redefinição não vale mais. Peça um novo ao administrador.");
  const { password } = await req.json().catch(() => ({ password: "" }));
  if (String(password ?? "").length < 6) throw new HttpError(400, "A senha precisa de pelo menos 6 caracteres.");
  await tx([
    ["UPDATE users SET password_hash = $1 WHERE id = $2", [await hashPassword(String(password)), r.user_id]],
    ["UPDATE password_resets SET used_at = now() WHERE token_hash = $1", [sha(token)]],
    ["DELETE FROM sessions WHERE user_id = $1", [r.user_id]],
  ]);
  const own = await one<{ id: number }>("SELECT id FROM workspaces WHERE owner_id = $1 ORDER BY id LIMIT 1", [r.user_id]);
  const res = Response.json({ ok: true });
  res.headers.append("Set-Cookie", await createSession(r.user_id));
  if (own) res.headers.append("Set-Cookie", cookie(WS_COOKIE, String(own.id), 365 * 86400));
  return res;
});
