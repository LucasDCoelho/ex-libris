import { one, q } from "./db";
import { HttpError } from "./auth";

/** Tipo de local referenciado num preset: tipos do sistema por "key", tipos da pessoa por nome. */
export type TypeRef = { key?: string | null; name: string; icon: string; has_slots: boolean; slot_hint: string | null; capacity: number | null };
export type PresetNode = { name: string; type: TypeRef; capacity?: number | null; notes?: string | null; children?: PresetNode[] };

export type LocType = { id: number; owner_id: number | null; key: string | null; name: string; icon: string; has_slots: boolean; slot_hint: string | null; capacity: number | null };

const sys = (key: string, name: string, icon: string, extra: Partial<TypeRef> = {}): TypeRef => ({
  key, name, icon, has_slots: false, slot_hint: null, capacity: null, ...extra,
});
const T = {
  estante: sys("estante", "Estante", "📚", { has_slots: true, slot_hint: "prateleira 3" }),
  prateleira: sys("prateleira", "Prateleira", "📏", { capacity: 40 }),
  caixa: sys("caixa", "Caixa", "📦"),
  cabeceira: sys("cabeceira", "Mesa de cabeceira", "🛏️", { capacity: 10 }),
  gaveta: sys("gaveta", "Gaveta / armário", "🗄️"),
};
const n = (name: string, type: TypeRef, children?: PresetNode[]): PresetNode => ({ name, type, children });
const shelves = (count: number) => Array.from({ length: count }, (_, i) => n(`Prateleira ${i + 1}`, T.prateleira));

/** Modelos prontos oferecidos no assistente. */
export const TEMPLATES: { id: string; name: string; description: string; structure: PresetNode[] }[] = [
  { id: "estante", name: "Uma estante", description: "Uma estante; você diz a prateleira de cada livro", structure: [n("Estante", T.estante)] },
  {
    id: "estante-prateleiras",
    name: "Estante com prateleiras",
    description: "Uma estante com 5 prateleiras separadas",
    structure: [n("Estante", T.estante, shelves(5))],
  },
  {
    id: "caixas",
    name: "Caixas",
    description: "3 caixas (pra mudança ou livros guardados)",
    structure: [n("Caixa 1", T.caixa), n("Caixa 2", T.caixa), n("Caixa 3", T.caixa)],
  },
  {
    id: "casa",
    name: "Casa toda",
    description: "Estante da sala com prateleiras, estante do quarto, cabeceira e caixas",
    structure: [
      n("Estante da sala", T.estante, shelves(4)),
      n("Estante do quarto", T.estante),
      n("Mesa de cabeceira", T.cabeceira),
      n("Caixas guardadas", T.caixa),
    ],
  },
];

/** Tipos que a biblioteca pode usar: os do sistema + os do dono. */
export const listTypes = (ownerId: number) =>
  q<LocType>("SELECT id, owner_id, key, name, icon, has_slots, slot_hint, capacity FROM location_types WHERE owner_id IS NULL OR owner_id = $1 ORDER BY owner_id NULLS FIRST, id", [ownerId]);

export async function assertTypeVisible(typeId: number, ownerId: number): Promise<LocType> {
  const t = await one<LocType>("SELECT * FROM location_types WHERE id = $1 AND (owner_id IS NULL OR owner_id = $2)", [typeId, ownerId]);
  if (!t) throw new HttpError(400, "Tipo de local inválido.");
  return t;
}

/** Acha (ou cria) o tipo certo pro dono da coleção. */
async function resolveType(ref: TypeRef, ownerId: number): Promise<LocType> {
  if (ref.key) {
    const t = await one<LocType>("SELECT * FROM location_types WHERE key = $1", [ref.key]);
    if (t) return t;
  }
  const mine = await one<LocType>("SELECT * FROM location_types WHERE owner_id = $1 AND lower(name) = lower($2)", [ownerId, ref.name]);
  if (mine) return mine;
  return (await one<LocType>(
    "INSERT INTO location_types (owner_id, name, icon, has_slots, slot_hint, capacity) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *",
    [ownerId, ref.name, ref.icon || "📦", !!ref.has_slots, ref.slot_hint ?? null, ref.capacity ?? null],
  ))!;
}

/** Cria a árvore de locais na coleção (dentro de parentId, ou na raiz). Devolve quantos locais criou. */
export async function applyStructure(nodes: PresetNode[], wsId: number, ownerId: number, parentId: number | null = null): Promise<number> {
  let count = 0;
  const cache = new Map<string, LocType>();
  async function walk(list: PresetNode[], parent: number | null) {
    for (const node of list) {
      const key = node.type.key ?? `custom:${node.type.name.toLowerCase()}`;
      if (!cache.has(key)) cache.set(key, await resolveType(node.type, ownerId));
      const t = cache.get(key)!;
      const row = await one<{ id: number }>(
        "INSERT INTO locations (name, kind, parent_id, notes, workspace_id, type_id, capacity) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id",
        [node.name.slice(0, 80), t.key ?? "custom", parent, node.notes ?? null, wsId, t.id, node.capacity ?? null],
      );
      count++;
      if (node.children?.length) await walk(node.children, row!.id);
    }
  }
  await walk(nodes, parentId);
  return count;
}

/** Lê a estrutura de locais de uma biblioteca (sem os livros) no formato de preset. */
export async function exportStructure(wsId: number): Promise<PresetNode[]> {
  const rows = await q<{ id: number; parent_id: number | null; name: string; notes: string | null; capacity: number | null; t_key: string | null; t_name: string | null; t_icon: string | null; t_slots: boolean | null; t_hint: string | null; t_cap: number | null }>(
    `SELECT l.id, l.parent_id, l.name, l.notes, l.capacity, t.key AS t_key, t.name AS t_name, t.icon AS t_icon,
            t.has_slots AS t_slots, t.slot_hint AS t_hint, t.capacity AS t_cap
     FROM locations l LEFT JOIN location_types t ON t.id = l.type_id
     WHERE l.workspace_id = $1 ORDER BY l.id`,
    [wsId],
  );
  const byParent = new Map<number | null, typeof rows>();
  for (const r of rows) {
    const k = rows.some((x) => x.id === r.parent_id) ? r.parent_id : null;
    byParent.set(k, [...(byParent.get(k) ?? []), r]);
  }
  const build = (parent: number | null): PresetNode[] =>
    (byParent.get(parent) ?? []).map((r) => ({
      name: r.name,
      notes: r.notes,
      capacity: r.capacity,
      type: { key: r.t_key, name: r.t_name ?? "Outro", icon: r.t_icon ?? "📍", has_slots: !!r.t_slots, slot_hint: r.t_hint, capacity: r.t_cap },
      children: build(r.id),
    }));
  return build(null);
}

export const countNodes = (nodes: PresetNode[]): number => nodes.reduce((s, x) => s + 1 + countNodes(x.children ?? []), 0);

/** Valida e limpa uma estrutura vinda de fora (preset salvo). */
export function sanitizeStructure(raw: unknown, depth = 0): PresetNode[] {
  if (!Array.isArray(raw) || depth > 6) return [];
  return raw.slice(0, 200).flatMap((x) => {
    const r = x as Partial<PresetNode>;
    if (!r?.name || !r.type?.name) return [];
    return [{
      name: String(r.name).slice(0, 80),
      notes: r.notes ? String(r.notes).slice(0, 200) : null,
      capacity: r.capacity ? Number(r.capacity) || null : null,
      type: {
        key: r.type.key ?? null, name: String(r.type.name).slice(0, 40), icon: String(r.type.icon ?? "📦").slice(0, 8),
        has_slots: !!r.type.has_slots, slot_hint: r.type.slot_hint ? String(r.type.slot_hint).slice(0, 60) : null,
        capacity: r.type.capacity ? Number(r.type.capacity) || null : null,
      },
      children: sanitizeStructure(r.children, depth + 1),
    }];
  });
}
