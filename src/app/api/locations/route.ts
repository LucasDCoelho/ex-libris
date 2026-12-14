import { one, q } from "@/lib/db";
import { assertCan, getContext, HttpError, logActivity, withAuth } from "@/lib/auth";
import { assertTypeVisible } from "@/lib/storage";

export const GET = withAuth(async (req: Request) => {
  const ctx = await getContext(req);
  const locations = await q(`
    SELECT l.id, l.name, l.kind, l.parent_id, l.notes, l.type_id, l.capacity AS own_capacity,
      t.name AS type_name, COALESCE(t.icon, '📍') AS icon, COALESCE(t.has_slots, false) AS has_slots, t.slot_hint,
      COALESCE(l.capacity, t.capacity) AS capacity,
      (SELECT COALESCE(SUM(quantity),0)::int FROM collection c WHERE c.location_id = l.id) AS direct_count
    FROM locations l LEFT JOIN location_types t ON t.id = l.type_id WHERE l.workspace_id = $1
    ORDER BY l.parent_id IS NOT NULL, l.parent_id, l.name`, [ctx.ws.id]);
  return Response.json({ locations });
});

export const POST = withAuth(async (req: Request) => {
  const ctx = await getContext(req);
  assertCan(ctx, "create_location");
  const b = await req.json();
  if (!b.name?.trim()) throw new HttpError(400, "Nome obrigatório");
  if (b.parent_id != null && !(await one("SELECT 1 FROM locations WHERE id = $1 AND workspace_id = $2", [b.parent_id, ctx.ws.id])))
    throw new HttpError(400, "O local de cima não é desta coleção.");
  const t = b.type_id
    ? await assertTypeVisible(Number(b.type_id), ctx.ws.owner_id)
    : (await one<{ id: number; key: string }>("SELECT id, key FROM location_types WHERE key = $1", [b.kind ?? "outro"]))!;
  const r = await one<{ id: number }>(
    "INSERT INTO locations (name, kind, parent_id, notes, workspace_id, type_id, capacity) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id",
    [b.name.trim().slice(0, 80), t.key ?? "custom", b.parent_id ?? null, b.notes ?? null, ctx.ws.id, t.id, b.capacity ? Math.max(1, Number(b.capacity)) : null]);
  await logActivity(ctx, "location", `criou o local ${b.name.trim()}`);
  return Response.json({ id: r!.id });
});
