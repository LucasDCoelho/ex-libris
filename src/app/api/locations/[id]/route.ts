import { descendantIds, one, q, tx } from "@/lib/db";
import { assertCan, getContext, HttpError, logActivity, withAuth } from "@/lib/auth";
import { assertTypeVisible } from "@/lib/storage";

type Loc = { id: number; name: string; kind: string; parent_id: number | null; notes: string | null; type_id: number | null; capacity: number | null };

export const PATCH = withAuth(async (req: Request, rc: RouteContext<"/api/locations/[id]">) => {
  const ctx = await getContext(req);
  assertCan(ctx, "manage_locations");
  const id = Number((await rc.params).id);
  const b = await req.json();
  const cur = await one<Loc>("SELECT * FROM locations WHERE id = $1 AND workspace_id = $2", [id, ctx.ws.id]);
  if (!cur) throw new HttpError(404, "Local não encontrado");
  if (b.parent_id != null) {
    if (!(await one("SELECT 1 FROM locations WHERE id = $1 AND workspace_id = $2", [b.parent_id, ctx.ws.id]))) throw new HttpError(400, "O local de cima não é desta coleção.");
    if ((await descendantIds(id)).includes(Number(b.parent_id))) throw new HttpError(400, "Não dá pra colocar um local dentro dele mesmo.");
  }
  let typeId = cur.type_id;
  let kind = cur.kind;
  if (b.type_id != null && b.type_id !== cur.type_id) {
    const t = await assertTypeVisible(Number(b.type_id), ctx.ws.owner_id);
    typeId = t.id;
    kind = t.key ?? "custom";
  }
  const capacity = "capacity" in b ? (b.capacity ? Math.max(1, Number(b.capacity)) : null) : cur.capacity;
  await q("UPDATE locations SET name = $1, kind = $2, parent_id = $3, notes = $4, type_id = $5, capacity = $6 WHERE id = $7", [
    (b.name ?? cur.name).toString().slice(0, 80), kind, "parent_id" in b ? b.parent_id : cur.parent_id, "notes" in b ? b.notes : cur.notes, typeId, capacity, id,
  ]);
  return Response.json({ ok: true });
});

// Ao apagar, livros e sublocais sobem para o local pai (nada se perde)
export const DELETE = withAuth(async (req: Request, rc: RouteContext<"/api/locations/[id]">) => {
  const ctx = await getContext(req);
  assertCan(ctx, "manage_locations");
  const id = Number((await rc.params).id);
  const cur = await one<Loc>("SELECT * FROM locations WHERE id = $1 AND workspace_id = $2", [id, ctx.ws.id]);
  if (!cur) throw new HttpError(404, "Local não encontrado");
  await tx([
    ["UPDATE collection SET location_id = $1 WHERE location_id = $2", [cur.parent_id, id]],
    ["UPDATE locations SET parent_id = $1 WHERE parent_id = $2", [cur.parent_id, id]],
    ["DELETE FROM locations WHERE id = $1", [id]],
  ]);
  await logActivity(ctx, "location", `apagou o local ${cur.name}`);
  return Response.json({ ok: true });
});
