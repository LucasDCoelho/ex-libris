import { one } from "./db";

/** Cria a biblioteca da pessoa (se ainda não existir) e devolve o id. */
export async function ensureOwnWorkspace(userId: number, userName: string): Promise<number> {
  const existing = await one<{ id: number }>("SELECT id FROM workspaces WHERE owner_id = $1 ORDER BY id LIMIT 1", [userId]);
  if (existing) return existing.id;
  const ws = (await one<{ id: number }>(
    `WITH w AS (INSERT INTO workspaces (owner_id, name) VALUES ($1, $2) RETURNING id, owner_id),
          m AS (INSERT INTO workspace_members (workspace_id, user_id, role) SELECT id, owner_id, 'owner' FROM w)
     SELECT id FROM w`,
    [userId, `Biblioteca de ${userName.split(" ")[0]}`],
  ))!;
  return ws.id;
}
