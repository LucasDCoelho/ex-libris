import { one, q, tx } from "@/lib/db";
import { assertCan, getContext, HttpError, withAuth } from "@/lib/auth";

async function loadCustom(req: Request, id: number) {
  const ctx = await getContext(req);
  assertCan(ctx, "manage_locations");
  const t = await one<{ id: number; name: string }>("SELECT id, name FROM location_types WHERE id = $1 AND owner_id = $2", [id, ctx.ws.owner_id]);
  if (!t) throw new HttpError(404, "Só dá pra mudar tipos criados por você (os do sistema são fixos).");
  return { ctx, t };
}

export const PATCH = withAuth(async (req: Request, rc: RouteContext<"/api/location-types/[id]">) => {
  const { ctx, t } = await loadCustom(req, Number((await rc.params).id));
  const b = await req.json().catch(() => ({}));
  const name = b.name != null ? String(b.name).trim().slice(0, 40) : t.name;
  if (!name) throw new HttpError(400, "Dê um nome pro tipo.");
  if (name.toLowerCase() !== t.name.toLowerCase() &&
      (await one("SELECT 1 FROM location_types WHERE (owner_id IS NULL OR owner_id = $1) AND lower(name) = lower($2)", [ctx.ws.owner_id, name])))
    throw new HttpError(409, "Já existe um tipo com esse nome.");
  await q(
    `UPDATE location_types SET name = $1, icon = COALESCE($2, icon), has_slots = COALESCE($3, has_slots),
       slot_hint = CASE WHEN $4::boolean THEN $5 ELSE slot_hint END,
       capacity = CASE WHEN $6::boolean THEN $7::int ELSE capacity END
     WHERE id = $8`,
    [name, b.icon ? String(b.icon).slice(0, 8) : null, typeof b.has_slots === "boolean" ? b.has_slots : null,
     "slot_hint" in b, b.slot_hint ? String(b.slot_hint).slice(0, 60) : null,
     "capacity" in b, b.capacity ? Math.max(1, Number(b.capacity)) : null, t.id],
  );
  return Response.json({ ok: true });
});

// Apagar um tipo: os locais que usavam ele viram "Outro"
export const DELETE = withAuth(async (req: Request, rc: RouteContext<"/api/location-types/[id]">) => {
  const { t } = await loadCustom(req, Number((await rc.params).id));
  await tx([
    ["UPDATE locations SET type_id = (SELECT id FROM location_types WHERE key = 'outro'), kind = 'outro' WHERE type_id = $1", [t.id]],
    ["DELETE FROM location_types WHERE id = $1", [t.id]],
  ]);
  return Response.json({ ok: true });
});
