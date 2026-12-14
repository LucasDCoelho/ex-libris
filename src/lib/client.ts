// Tipos e utilitários usados no navegador.

export type Book = {
  id: string;
  isbn13: string | null;
  isbn10: string | null;
  title: string;
  subtitle: string | null;
  authors: string | null;
  publisher: string | null;
  published: string | null;
  pages: number | null;
  language: string | null;
  categories: string | null;
  description: string | null;
  cover_url: string | null;
  source: string | null;
};

export type Loc = {
  id: number;
  name: string;
  kind: string;
  parent_id: number | null;
  notes: string | null;
  direct_count: number;
  type_id: number | null;
  type_name: string | null;
  icon: string;
  has_slots: boolean;
  slot_hint: string | null;
  capacity: number | null;     // capacidade efetiva (do local ou do tipo)
  own_capacity: number | null; // capacidade definida só neste local
};

export type LocType = { id: number; owner_id: number | null; key: string | null; name: string; icon: string; has_slots: boolean; slot_hint: string | null; capacity: number | null };

export type LocNode = Loc & { children: LocNode[]; total: number; path: string; depth: number };

export type Status = "quero" | "lendo" | "lido" | "abandonado";
export const STATUS_LABEL: Record<Status, string> = { quero: "Quero ler", lendo: "Lendo", lido: "Lido", abandonado: "Abandonei" };
export const STATUSES = Object.keys(STATUS_LABEL) as Status[];

export type Item = {
  id: number;
  book_id: string;
  title: string;
  subtitle: string | null;
  authors: string | null;
  publisher: string | null;
  published: string | null;
  cover_url: string | null;
  isbn13: string | null;
  language: string | null;
  categories: string | null;
  pages: number | null;
  quantity: number;
  location_id: number | null;
  location_name: string | null;
  slot: string | null;
  condition: string | null;
  notes: string | null;
  status: Status | null;
  rating: number | null;
  lent_to: string | null;
  lent_at: string | null;
  added_by: number | null;
  added_by_name: string | null;
};

export const LANG_NAME: Record<string, string> = { pt: "Português", en: "Inglês", es: "Espanhol", fr: "Francês", de: "Alemão", it: "Italiano", ja: "Japonês" };
export const langName = (l: string | null | undefined) => (l ? LANG_NAME[l] ?? l.toUpperCase() : "Sem idioma");

/** "Paulo Coelho, Outro" → "Paulo Coelho e Outro" */
export const authorsText = (a: string | null | undefined) => {
  const list = (a ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  return list.length <= 1 ? list[0] ?? "" : `${list.slice(0, -1).join(", ")} e ${list[list.length - 1]}`;
};

export const year = (d: string | null | undefined) => d?.match(/\d{4}/)?.[0] ?? null;

export function buildTree(locs: Loc[]): { roots: LocNode[]; flat: LocNode[] } {
  const map = new Map<number, LocNode>();
  for (const l of locs) map.set(l.id, { ...l, children: [], total: 0, path: l.name, depth: 0 });
  const roots: LocNode[] = [];
  for (const n of map.values()) {
    const parent = n.parent_id != null ? map.get(n.parent_id) : undefined;
    if (parent) parent.children.push(n);
    else roots.push(n);
  }
  const flat: LocNode[] = [];
  const walk = (n: LocNode, path: string, depth: number): number => {
    n.path = path ? `${path} › ${n.name}` : n.name;
    n.depth = depth;
    flat.push(n);
    n.total = n.direct_count + n.children.reduce((s, c) => s + walk(c, n.path, depth + 1), 0);
    return n.total;
  };
  roots.forEach((r) => walk(r, "", 0));
  return { roots, flat };
}

export async function api<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.json !== undefined ? { "Content-Type": "application/json" } : init?.headers,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
  });
  if (res.status === 401) {
    window.location.href = "/login";
    throw new Error("Faça login de novo.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Erro ${res.status}`);
  return data as T;
}

/** Reduz a foto no celular antes de enviar (mais rápido e gasta menos da cota do Gemini). */
export async function resizeImage(file: File, maxSide = 2000): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Falha ao processar a imagem"))), "image/jpeg", 0.88),
  );
}
