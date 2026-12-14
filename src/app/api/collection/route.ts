import { descendantIds, one, q, upsertBooks } from "@/lib/db";
import { assertCan, getContext, HttpError, logActivity, withAuth } from "@/lib/auth";
import { isStatus, sanitizeBook } from "@/lib/items";

const SELECT = `
  SELECT c.id, c.book_id, COALESCE(b.title, c.title) AS title, b.subtitle, b.authors, b.publisher, b.published,
         b.cover_url, b.isbn13, b.language, b.categories, b.pages,
         c.quantity, c.location_id, c.slot, c.condition, c.notes, c.status, c.rating, c.lent_to, c.lent_at,
         c.created_at, c.added_by, ab.name AS added_by_name, l.name AS location_name
  FROM collection c
  JOIN books b ON b.id = c.book_id
  LEFT JOIN locations l ON l.id = c.location_id
  LEFT JOIN users ab ON ab.id = c.added_by`;

export const GET = withAuth(async (req: Request) => {
  const ctx = await getContext(req);
  const p = new URL(req.url).searchParams;
  const args: unknown[] = [ctx.ws.id];
  const where: string[] = ["c.workspace_id = $1"];
  const $ = (v: unknown) => { args.push(v); return `$${args.length}`; };

  const s = p.get("q")?.trim();
  if (s) {
    const ph = $(`%${s}%`);
    where.push(`(b.title ILIKE ${ph} OR b.subtitle ILIKE ${ph} OR b.authors ILIKE ${ph} OR b.publisher ILIKE ${ph} OR b.isbn13 ILIKE ${ph} OR c.notes ILIKE ${ph})`);
  }
  const loc = p.get("location");
  if (loc === "none") where.push("c.location_id IS NULL");
  else if (loc) {
    const ids = p.get("deep") === "0" ? [Number(loc)] : await descendantIds(Number(loc));
    where.push(`c.location_id = ANY(${$(ids)}::int[])`);
  }
  const status = p.get("status");
  if (status === "none") where.push("c.status IS NULL");
  else if (isStatus(status)) where.push(`c.status = ${$(status)}`);
  const author = p.get("author");
  if (author) where.push(`b.authors ILIKE ${$(`%${author}%`)}`);
  const cat = p.get("category");
  if (cat) where.push(`b.categories ILIKE ${$(`%${cat}%`)}`);
  const lang = p.get("language");
  if (lang === "none") where.push("b.language IS NULL");
  else if (lang) where.push(`b.language = ${$(lang)}`);
  if (p.get("lent") === "1") where.push("c.lent_to IS NOT NULL");
  const by = p.get("added_by");
  if (by) where.push(`c.added_by = ${$(Number(by))}`);

  const order = ({
    recent: "c.created_at DESC",
    title: "lower(b.title)",
    author: "lower(COALESCE(b.authors, 'zzz')), lower(b.title)",
    rating: "c.rating DESC NULLS LAST, lower(b.title)",
  } as Record<string, string>)[p.get("sort") ?? "recent"] ?? "c.created_at DESC";

  const items = await q(`${SELECT} WHERE ${where.join(" AND ")} ORDER BY ${order} LIMIT 3000`, args);
  return Response.json({ items });
});

type NewItem = { book?: unknown; book_id?: string; quantity?: number; location_id?: number | null; slot?: string | null; condition?: string | null; notes?: string | null; status?: string | null };

/** Adiciona livro(s) na biblioteca atual. Mesmo livro no mesmo local e posição soma a quantidade. */
export const POST = withAuth(async (req: Request) => {
  const ctx = await getContext(req);
  assertCan(ctx, "add_card");
  const body = await req.json();
  const items: NewItem[] = Array.isArray(body) ? body : [body];

  const locIds = [...new Set(items.map((i) => i.location_id).filter((x): x is number => x != null))];
  if (locIds.length) {
    const ok = await q<{ id: number }>("SELECT id FROM locations WHERE id = ANY($1::int[]) AND workspace_id = $2", [locIds, ctx.ws.id]);
    if (ok.length !== locIds.length) throw new HttpError(400, "Esse local não é desta biblioteca. Escolha o local de novo.");
  }

  const ids: number[] = [];
  const titles: string[] = [];
  let total = 0;
  for (const it of items) {
    let bookId = it.book_id ?? null;
    let title: string | null = null;
    if (it.book) {
      const book = sanitizeBook(it.book);
      await upsertBooks([book]);
      bookId = book.id;
      title = book.title;
    }
    if (!bookId) continue;
    const exists = await one<{ title: string }>("SELECT title FROM books WHERE id = $1", [bookId]);
    if (!exists) throw new HttpError(400, "Livro não encontrado. Busque de novo.");
    title ??= exists.title;
    const qty = Math.max(1, Math.min(99, Number(it.quantity ?? 1)));
    total += qty;
    titles.push(title);
    const ex = await one<{ id: number }>(
      `SELECT id FROM collection WHERE workspace_id = $1 AND book_id = $2
         AND COALESCE(location_id,-1) = COALESCE($3::int,-1) AND COALESCE(slot,'') = COALESCE($4::text,'')`,
      [ctx.ws.id, bookId, it.location_id ?? null, it.slot ?? null],
    );
    if (ex) {
      await q("UPDATE collection SET quantity = quantity + $1, updated_at = now() WHERE id = $2", [qty, ex.id]);
      ids.push(ex.id);
    } else {
      const r = await one<{ id: number }>(
        `INSERT INTO collection (workspace_id, book_id, title, quantity, location_id, slot, condition, notes, status, added_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
        [ctx.ws.id, bookId, title, qty, it.location_id ?? null, it.slot ?? null, it.condition ?? null, it.notes ?? null, isStatus(it.status) ? it.status : null, ctx.user.id],
      );
      ids.push(r!.id);
    }
  }
  if (total) {
    const where = locIds.length === 1 ? (await one<{ name: string }>("SELECT name FROM locations WHERE id = $1", [locIds[0]]))?.name : null;
    const list = titles.slice(0, 3).map((t) => `“${t.length > 40 ? t.slice(0, 38) + "…" : t}”`).join(", ");
    await logActivity(ctx, "add", `adicionou ${total} livro${total > 1 ? "s" : ""} (${list}${titles.length > 3 ? "…" : ""})${where ? ` em ${where}` : ""}`);
  }
  return Response.json({ ids });
});
