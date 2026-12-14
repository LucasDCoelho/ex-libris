import { one } from "@/lib/db";
import { assertCan, getContext, HttpError, logActivity, withAuth } from "@/lib/auth";
import { applyStructure, exportStructure, sanitizeStructure, TEMPLATES, type PresetNode } from "@/lib/storage";

/**
 * Cria locais na coleção atual a partir de:
 *  - { template: "estante" }  modelo pronto
 *  - { preset_id: 3 }                  preset salvo por você
 *  - { workspace_id: 7 }               a estrutura de outra biblioteca sua (só os locais, sem os livros)
 * Se a coleção já tiver locais, os novos entram junto (ou dentro de parent_id).
 */
export const POST = withAuth(async (req: Request) => {
  const ctx = await getContext(req);
  assertCan(ctx, "manage_locations");
  const b = await req.json().catch(() => ({}));
  let structure: PresetNode[] = [];
  let source = "";

  if (b.template) {
    const t = TEMPLATES.find((x) => x.id === b.template);
    if (!t) throw new HttpError(404, "Modelo não encontrado.");
    structure = t.structure;
    source = `o modelo ${t.name}`;
  } else if (b.preset_id) {
    const p = await one<{ name: string; structure: unknown }>("SELECT name, structure FROM presets WHERE id = $1 AND owner_id = $2", [b.preset_id, ctx.user.id]);
    if (!p) throw new HttpError(404, "Preset não encontrado.");
    structure = sanitizeStructure(p.structure);
    source = `o preset ${p.name}`;
  } else if (b.workspace_id) {
    const w = await one<{ name: string }>(
      "SELECT w.name FROM workspace_members m JOIN workspaces w ON w.id = m.workspace_id WHERE m.user_id = $1 AND w.id = $2",
      [ctx.user.id, b.workspace_id]);
    if (!w) throw new HttpError(403, "Você não faz parte dessa coleção.");
    if (Number(b.workspace_id) === ctx.ws.id) throw new HttpError(400, "Escolha outra coleção.");
    structure = await exportStructure(Number(b.workspace_id));
    source = `a estrutura de ${w.name}`;
  } else throw new HttpError(400, "Escolha um modelo, um preset ou uma coleção.");

  let parentId: number | null = null;
  if (b.parent_id != null) {
    if (!(await one("SELECT 1 FROM locations WHERE id = $1 AND workspace_id = $2", [b.parent_id, ctx.ws.id]))) throw new HttpError(400, "Local de destino inválido.");
    parentId = Number(b.parent_id);
  }
  const created = await applyStructure(structure, ctx.ws.id, ctx.ws.owner_id, parentId);
  await logActivity(ctx, "location", `montou ${created} locais usando ${source}`);
  return Response.json({ created });
});
