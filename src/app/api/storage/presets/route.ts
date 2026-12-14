import { one, q } from "@/lib/db";
import { assertCan, getContext, HttpError, withAuth } from "@/lib/auth";
import { countNodes, exportStructure, TEMPLATES } from "@/lib/storage";

// Opções pra montar o estoque: modelos prontos, presets salvos e as outras coleções da pessoa
export const GET = withAuth(async (req: Request) => {
  const ctx = await getContext(req);
  const presets = await q<{ id: number; name: string; structure: unknown[]; created_at: string }>(
    "SELECT id, name, structure, created_at FROM presets WHERE owner_id = $1 ORDER BY created_at DESC", [ctx.user.id]);
  const collections = await q(
    `SELECT w.id, w.name, (SELECT COUNT(*)::int FROM locations l WHERE l.workspace_id = w.id) AS locations
     FROM workspace_members m JOIN workspaces w ON w.id = m.workspace_id
     WHERE m.user_id = $1 AND w.id <> $2 ORDER BY (w.owner_id = $1) DESC, w.name`,
    [ctx.user.id, ctx.ws.id],
  );
  return Response.json({
    templates: TEMPLATES.map((t) => ({ id: t.id, name: t.name, description: t.description, structure: t.structure })),
    presets: presets.map((p) => ({ ...p, size: countNodes(p.structure as never) })),
    collections: collections.filter((c) => (c.locations as number) > 0),
  });
});

// Salvar a estrutura de locais da coleção atual como um preset seu
export const POST = withAuth(async (req: Request) => {
  const ctx = await getContext(req);
  assertCan(ctx, "manage_locations");
  const b = await req.json().catch(() => ({}));
  const name = String(b.name ?? "").trim().slice(0, 60);
  if (!name) throw new HttpError(400, "Dê um nome pro preset.");
  const structure = await exportStructure(ctx.ws.id);
  if (!structure.length) throw new HttpError(400, "Esta coleção ainda não tem locais pra salvar.");
  const p = await one<{ id: number }>("INSERT INTO presets (owner_id, name, structure) VALUES ($1, $2, $3::jsonb) RETURNING id",
    [ctx.user.id, name, JSON.stringify(structure)]);
  return Response.json({ id: p!.id, size: countNodes(structure) });
});
