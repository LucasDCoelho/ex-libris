import { SESSION_COOKIE, WS_COOKIE, cookie, destroySession, withAuth } from "@/lib/auth";

export const POST = withAuth(async (req: Request) => {
  await destroySession(req);
  const res = Response.json({ ok: true });
  res.headers.append("Set-Cookie", cookie(SESSION_COOKIE, "", 0));
  res.headers.append("Set-Cookie", cookie(WS_COOKIE, "", 0));
  return res;
});
