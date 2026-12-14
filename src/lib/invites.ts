import { one } from "./db";

export type InviteRow = { code: string; workspace_id: number; role: string; ws_name: string; owner_name: string; owner_id: number };

export async function findValidInvite(code: string): Promise<InviteRow | null> {
  if (!code) return null;
  return (await one<InviteRow>(
    `SELECT i.code, i.workspace_id, i.role, w.name AS ws_name, o.name AS owner_name, w.owner_id
     FROM invites i JOIN workspaces w ON w.id = i.workspace_id JOIN users o ON o.id = w.owner_id
     WHERE i.code = $1 AND NOT i.revoked AND (i.expires_at IS NULL OR i.expires_at > now())
       AND (i.max_uses IS NULL OR i.uses < i.max_uses)`,
    [code],
  )) ?? null;
}
