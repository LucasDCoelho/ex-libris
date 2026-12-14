import { one } from "@/lib/db";
import { assertCan, getContext, HttpError, logActivity, withAuth } from "@/lib/auth";
import { listTypes } from "@/lib/storage";

// Tipos de local disponíveis na coleção atual (os do sistema + os do dono da coleção)
export const GET = withAuth(async (req: Request) => {
  const ctx = await getContext(req);
  return Response.json({ types: await listTypes(ctx.ws.owner_id) });
});

// Criar um tipo novo (fica do dono da coleção e serve pra todas as coleções dele)
export const POST = withAuth(async (req: Request) => {
  const ctx = await getContext(req);
  assertCan(ctx, "manage_locations");
  const b = await req.json().catch(() => ({}));
  const name = String(b.name ?? "").trim().slice(0, 40);
  if (!name) throw new HttpError(400, "Dê um nome pro tipo.");
  if (await one("SELECT 1 FROM location_types WHERE (owner_id IS NULL OR owner_id = $1) AND lower(name) = lower($2)", [ctx.ws.owner_id, name]))
    throw new HttpError(409, "Já existe um tipo com esse nome.");
  const t = await one(
    "INSERT INTO location_types (owner_id, name, icon, has_slots, slot_hint, capacity) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *",
    [ctx.ws.owner_id, name, String(b.icon || "📚").slice(0, 8), !!b.has_slots, b.slot_hint ? String(b.slot_hint).slice(0, 60) : null, b.capacity ? Math.max(1, Number(b.capacity)) : null],
  );
  await logActivity(ctx, "location", `criou o tipo de local ${name}`);
  return Response.json({ type: t });
});
