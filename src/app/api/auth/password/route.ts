import { one, q } from "@/lib/db";
import { hashPassword, HttpError, readCookie, requireUser, SESSION_COOKIE, sha, verifyPassword, withAuth } from "@/lib/auth";

// Trocar a própria senha (logado). Desconecta os outros aparelhos e mantém este.
export const POST = withAuth(async (req: Request) => {
  const user = await requireUser(req);
  const b = await req.json().catch(() => ({}));
  const row = await one<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = $1", [user.id]);
  if (!row || !(await verifyPassword(String(b.current ?? ""), row.password_hash))) throw new HttpError(401, "A senha atual está errada.");
  if (String(b.password ?? "").length < 6) throw new HttpError(400, "A senha nova precisa de pelo menos 6 caracteres.");
  await q("UPDATE users SET password_hash = $1 WHERE id = $2", [await hashPassword(String(b.password)), user.id]);
  await q("DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2", [user.id, sha(readCookie(req, SESSION_COOKIE) ?? "")]);
  return Response.json({ ok: true });
});
