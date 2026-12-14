import { one, q } from "@/lib/db";
import { getContext, withAuth } from "@/lib/auth";

export const GET = withAuth(async (req: Request) => {
  const ctx = await getContext(req);
  const ws = ctx.ws.id;
  const n = async (sql: string) => (await one<{ n: number }>(sql, [ws]))!.n;
  const [copies, titles, noLocation, lent, read, reading, pages, authors] = await Promise.all([
    n("SELECT COALESCE(SUM(quantity),0)::int AS n FROM collection WHERE workspace_id = $1"),
    n("SELECT COUNT(DISTINCT book_id)::int AS n FROM collection WHERE workspace_id = $1"),
    n("SELECT COALESCE(SUM(quantity),0)::int AS n FROM collection WHERE location_id IS NULL AND workspace_id = $1"),
    n("SELECT COUNT(*)::int AS n FROM collection WHERE lent_to IS NOT NULL AND workspace_id = $1"),
    n("SELECT COUNT(*)::int AS n FROM collection WHERE status = 'lido' AND workspace_id = $1"),
    n("SELECT COUNT(*)::int AS n FROM collection WHERE status = 'lendo' AND workspace_id = $1"),
    n(`SELECT COALESCE(SUM(b.pages),0)::int AS n FROM collection c JOIN books b ON b.id = c.book_id WHERE c.status = 'lido' AND c.workspace_id = $1`),
    q<{ author: string; n: number }>(
      `SELECT trim(a) AS author, COUNT(*)::int AS n FROM collection c JOIN books b ON b.id = c.book_id,
         LATERAL unnest(string_to_array(b.authors, ',')) a
       WHERE c.workspace_id = $1 AND b.authors IS NOT NULL GROUP BY trim(a) ORDER BY n DESC, author LIMIT 40`, [ws]),
  ]);
  const languages = await q<{ language: string | null; n: number }>(
    `SELECT b.language, COUNT(*)::int AS n FROM collection c JOIN books b ON b.id = c.book_id WHERE c.workspace_id = $1 GROUP BY b.language ORDER BY n DESC`, [ws]);
  return Response.json({ copies, titles, noLocation, lent, read, reading, pages, authors, languages });
});
