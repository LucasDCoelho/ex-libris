import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { one, q } from "./db";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export const SESSION_COOKIE = "el_session";
export const WS_COOKIE = "el_ws";
const SESSION_DAYS = 180;

export type Role = "owner" | "editor" | "helper";
export const ROLE_LABEL: Record<Role, string> = { owner: "Dono", editor: "Editor", helper: "Ajudante" };

export type User = { id: number; email: string; name: string; is_admin: boolean };
export type Ctx = { user: User; ws: { id: number; name: string; owner_id: number; owner_name: string }; role: Role };

/** Erro com status HTTP; withAuth transforma em resposta JSON. */
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// ---------- senhas ----------
export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}
export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [alg, saltHex, hashHex] = stored.split("$");
  if (alg !== "scrypt" || !saltHex || !hashHex) return false;
  const hash = await scrypt(pw, Buffer.from(saltHex, "hex"), 64);
  const expected = Buffer.from(hashHex, "hex");
  return expected.length === hash.length && timingSafeEqual(expected, hash);
}

// ---------- cookies e sessões ----------
export const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export function readCookie(req: Request, name: string): string | null {
  const raw = req.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

const secure = process.env.NODE_ENV === "production" ? " Secure;" : "";
export const cookie = (name: string, value: string, maxAgeSec: number) =>
  `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly;${secure} SameSite=Lax; Max-Age=${maxAgeSec}`;

export async function createSession(userId: number): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await q("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + ($3 || ' days')::interval)", [sha(token), userId, String(SESSION_DAYS)]);
  return cookie(SESSION_COOKIE, token, SESSION_DAYS * 86400);
}

export async function destroySession(req: Request) {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) await q("DELETE FROM sessions WHERE token_hash = $1", [sha(token)]);
}

export async function getUser(req: Request): Promise<User | null> {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return null;
  return (await one<User>(
    `SELECT u.id, u.email, u.name, u.is_admin FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha(token)],
  )) ?? null;
}

export async function requireUser(req: Request): Promise<User> {
  const u = await getUser(req);
  if (!u) throw new HttpError(401, "Faça login de novo.");
  return u;
}

/** Usuário + coleção em que ele está trabalhando agora (a dele ou uma que ele ajuda). */
export async function getContext(req: Request): Promise<Ctx> {
  const user = await requireUser(req);
  const wanted = Number(readCookie(req, WS_COOKIE) ?? req.headers.get("x-ws") ?? 0);
  const sql = `SELECT w.id, w.name, w.owner_id, o.name AS owner_name, m.role
               FROM workspace_members m JOIN workspaces w ON w.id = m.workspace_id JOIN users o ON o.id = w.owner_id
               WHERE m.user_id = $1`;
  type Row = { id: number; name: string; owner_id: number; owner_name: string; role: Role };
  let row = wanted ? await one<Row>(`${sql} AND w.id = $2`, [user.id, wanted]) : undefined;
  row ??= await one<Row>(`${sql} AND w.owner_id = $1 ORDER BY w.id LIMIT 1`, [user.id]);
  if (!row) throw new HttpError(403, "Você não tem nenhuma biblioteca.");
  const { role, ...ws } = row;
  return { user, ws, role };
}

// ---------- permissões ----------
export type Action = "add_card" | "edit_any_card" | "manage_locations" | "create_location" | "manage_team";
const MATRIX: Record<Action, Role[]> = {
  add_card: ["owner", "editor", "helper"],
  create_location: ["owner", "editor", "helper"],
  edit_any_card: ["owner", "editor"],
  manage_locations: ["owner", "editor"],
  manage_team: ["owner"],
};
export const can = (role: Role, action: Action) => MATRIX[action].includes(role);
export function assertCan(ctx: Ctx, action: Action) {
  if (!can(ctx.role, action)) throw new HttpError(403, "Seu papel nesta biblioteca não permite isso.");
}

export async function logActivity(ctx: Ctx, action: string, summary: string) {
  await q("INSERT INTO activity (workspace_id, user_id, action, summary) VALUES ($1, $2, $3, $4)", [ctx.ws.id, ctx.user.id, action, summary]);
}

/** Envolve um handler: trata HttpError e erros inesperados. */
export function withAuth<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
      console.error(e);
      return Response.json({ error: (e as Error).message ?? "Erro inesperado" }, { status: 500 });
    }
  };
}

export const newInviteCode = () => randomBytes(6).toString("base64url").replace(/[-_]/g, "x");

/** Cria um link de redefinição de senha (uso único, vale 1 hora). Devolve o token puro. */
export async function createResetToken(userId: number, createdBy: number | null): Promise<string> {
  const token = randomBytes(24).toString("base64url");
  await q("UPDATE password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL", [userId]); // só o último vale
  await q("INSERT INTO password_resets (token_hash, user_id, created_by, expires_at) VALUES ($1, $2, $3, now() + interval '1 hour')", [sha(token), userId, createdBy]);
  return token;
}

export async function requireAdmin(req: Request): Promise<User> {
  const u = await requireUser(req);
  if (!u.is_admin) throw new HttpError(403, "Só o administrador pode fazer isso.");
  return u;
}
