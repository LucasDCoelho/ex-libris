import { one, q, upsertBooks } from "@/lib/db";
import { can, getContext, HttpError, logActivity, type Ctx, withAuth } from "@/lib/auth";
import { dateOrNull, isStatus, sanitizeBook } from "@/lib/items";

type Row = { id: number; title: string; quantity: number; added_by: number | null; location_id: number | null; lent_to: string | null; status: string | null };

/** Busca o item garantindo que é da biblioteca atual e que a pessoa pode mexer nele. */
async function loadEditable(ctx: Ctx, id: number): Promise<Row> {
  const it = await one<Row>(
    `SELECT c.id, COALESCE(b.title, c.title) AS title, c.quantity, c.added_by, c.location_id, c.lent_to, c.status
     FROM collection c LEFT JOIN books b ON b.id = c.book_id WHERE c.id = $1 AND c.workspace_id = $2`, [id, ctx.ws.id]);
  if (!it) throw new HttpError(404, "Livro não encontrado nesta biblioteca.");
  if (!can(ctx.role, "edit_any_card") && it.added_by !== ctx.user.id)
    throw new HttpError(403, "Como ajudante, você só pode mexer nos livros que você mesmo adicionou.");
  return it;
}

/** Tudo sobre um exemplar: o livro, onde mais você tem ele e quem adicionou. */
export const GET = withAuth(async (req: Request, rc: RouteContext<"/api/collection/[id]">) => {
  const ctx = await getContext(req);
  const id = Number((await rc.params).id);
  const item = await one<Record<string, unknown> & { book_id: string; added_by: number | null; isbn13: string | null }>(
    `SELECT c.id, c.book_id, c.quantity, c.location_id, c.slot, c.condition, c.notes, c.status, c.rating,
            to_char(c.started_at, 'YYYY-MM-DD') AS started_at, to_char(c.finished_at, 'YYYY-MM-DD') AS finished_at,
            c.lent_to, to_char(c.lent_at, 'YYYY-MM-DD') AS lent_at,
            c.created_at, c.updated_at, c.added_by, ab.name AS added_by_name,
            l.name AS location_name, t.has_slots, t.slot_hint, COALESCE(t.icon, '📍') AS location_icon,
            b.title, b.subtitle, b.authors, b.publisher, b.published, b.pages, b.language, b.categories,
            b.description, b.cover_url, b.isbn13, b.isbn10, b.source
     FROM collection c
     JOIN books b ON b.id = c.book_id
     LEFT JOIN locations l ON l.id = c.location_id
     LEFT JOIN location_types t ON t.id = l.type_id
     LEFT JOIN users ab ON ab.id = c.added_by
     WHERE c.id = $1 AND c.workspace_id = $2`,
    [id, ctx.ws.id],
  );
  if (!item) throw new HttpError(404, "Livro não encontrado nesta biblioteca.");
  const elsewhere = await q(
    `SELECT c.id, c.quantity, c.slot, l.name AS location_name, COALESCE(t.icon, '📍') AS icon
     FROM collection c LEFT JOIN locations l ON l.id = c.location_id LEFT JOIN location_types t ON t.id = l.type_id
     WHERE c.workspace_id = $1 AND c.id <> $2 AND (c.book_id = $3 OR c.book_id IN (SELECT id FROM books WHERE isbn13 = $4))
     ORDER BY c.quantity DESC`, [ctx.ws.id, id, item.book_id, item.isbn13]);
  return Response.json({ item, elsewhere, can_edit: can(ctx.role, "edit_any_card") || item.added_by === ctx.user.id });
});

export const PATCH = withAuth(async (req: Request, rc: RouteContext<"/api/collection/[id]">) => {
  const ctx = await getContext(req);
  const it = await loadEditable(ctx, Number((await rc.params).id));
  const b = await req.json();
  if ("quantity" in b && Number(b.quantity) <= 0) {
    await q("DELETE FROM collection WHERE id = $1", [it.id]);
    await logActivity(ctx, "delete", `removeu “${it.title}”`);
    return Response.json({ ok: true, deleted: true });
  }
  if (b.location_id != null && !(await one("SELECT 1 FROM locations WHERE id = $1 AND workspace_id = $2", [b.location_id, ctx.ws.id])))
    throw new HttpError(400, "Esse local não é desta biblioteca.");

  const sets: string[] = [];
  const args: unknown[] = [];
  const put = (col: string, v: unknown) => { args.push(v); sets.push(`${col} = $${args.length}`); };
  if ("quantity" in b) put("quantity", Math.min(99, Math.round(Number(b.quantity))));
  if ("location_id" in b) put("location_id", b.location_id ?? null);
  for (const k of ["slot", "condition", "notes"] as const) if (k in b) put(k, typeof b[k] === "string" && b[k].trim() ? b[k].trim().slice(0, 1000) : null);
  if ("status" in b) put("status", isStatus(b.status) ? b.status : null);
  if ("rating" in b) put("rating", Number(b.rating) >= 1 && Number(b.rating) <= 5 ? Math.round(Number(b.rating)) : null);
  for (const k of ["started_at", "finished_at", "lent_at"] as const) if (k in b) put(k, dateOrNull(b[k]));
  if ("lent_to" in b) put("lent_to", typeof b.lent_to === "string" && b.lent_to.trim() ? b.lent_to.trim().slice(0, 80) : null);
  // Trocar a edição (ex.: escolheu outra capa/ISBN)
  if (b.book) {
    const book = sanitizeBook(b.book);
    await upsertBooks([book]);
    put("book_id", book.id);
    put("title", book.title);
  }
  if (!sets.length) return Response.json({ ok: true });
  args.push(it.id);
  await q(`UPDATE collection SET ${sets.join(", ")}, updated_at = now() WHERE id = $${args.length}`, args);

  if ("location_id" in b && b.location_id !== it.location_id) {
    const dest = b.location_id ? (await one<{ name: string }>("SELECT name FROM locations WHERE id = $1", [b.location_id]))?.name : "sem local";
    await logActivity(ctx, "move", `moveu “${it.title}” para ${dest}`);
  }
  if ("lent_to" in b && (b.lent_to || null) !== it.lent_to) {
    await logActivity(ctx, "lend", b.lent_to ? `emprestou “${it.title}” para ${String(b.lent_to).trim()}` : `marcou “${it.title}” como devolvido`);
  }
  if ("status" in b && b.status === "lido" && it.status !== "lido") await logActivity(ctx, "read", `terminou de ler “${it.title}”`);
  return Response.json({ ok: true });
});

export const DELETE = withAuth(async (req: Request, rc: RouteContext<"/api/collection/[id]">) => {
  const ctx = await getContext(req);
  const it = await loadEditable(ctx, Number((await rc.params).id));
  await q("DELETE FROM collection WHERE id = $1", [it.id]);
  await logActivity(ctx, "delete", `removeu “${it.title}”`);
  return Response.json({ ok: true });
});
