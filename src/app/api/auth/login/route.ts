import { one } from "@/lib/db";
import { WS_COOKIE, cookie, createSession, HttpError, verifyPassword, withAuth } from "@/lib/auth";

export const POST = withAuth(async (req: Request) => {
  const b = await req.json().catch(() => ({}));
  const email = String(b.email ?? "").trim().toLowerCase();
  const u = await one<{ id: number; password_hash: string }>("SELECT id, password_hash FROM users WHERE email = $1", [email]);
  if (!u || !(await verifyPassword(String(b.password ?? ""), u.password_hash))) throw new HttpError(401, "E-mail ou senha errados.");
  const own = await one<{ id: number }>("SELECT id FROM workspaces WHERE owner_id = $1 ORDER BY id LIMIT 1", [u.id]);
  const res = Response.json({ ok: true });
  res.headers.append("Set-Cookie", await createSession(u.id));
  if (own) res.headers.append("Set-Cookie", cookie(WS_COOKIE, String(own.id), 365 * 86400));
  return res;
});
