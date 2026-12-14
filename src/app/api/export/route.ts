import { q } from "@/lib/db";
import { getContext, withAuth } from "@/lib/auth";

function csv(v: unknown) {
  const s = v == null ? "" : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const GET = withAuth(async (req: Request) => {
  const ctx = await getContext(req);
  const rows = (await q(`
    WITH RECURSIVE path(id, fullpath) AS (
      SELECT id, name::text FROM locations WHERE parent_id IS NULL AND workspace_id = $1
      UNION ALL SELECT l.id, p.fullpath || ' > ' || l.name FROM locations l JOIN path p ON l.parent_id = p.id
    )
    SELECT b.title AS titulo, b.subtitle AS subtitulo, b.authors AS autores, b.publisher AS editora, b.published AS ano,
           b.isbn13 AS isbn, b.pages AS paginas, b.language AS idioma, c.quantity AS quantidade, p.fullpath AS local,
           c.slot AS posicao, c.status AS leitura, c.rating AS nota, c.lent_to AS emprestado_para, to_char(c.lent_at, 'YYYY-MM-DD') AS emprestado_em,
           c.condition AS estado, c.notes AS notas, ab.name AS adicionado_por
    FROM collection c JOIN books b ON b.id = c.book_id LEFT JOIN path p ON p.id = c.location_id LEFT JOIN users ab ON ab.id = c.added_by
    WHERE c.workspace_id = $1
    ORDER BY lower(b.title)`, [ctx.ws.id])) as Record<string, unknown>[];
  const header = ["titulo", "subtitulo", "autores", "editora", "ano", "isbn", "paginas", "idioma", "quantidade", "local", "posicao", "leitura", "nota", "emprestado_para", "emprestado_em", "estado", "notas", "adicionado_por"];
  const body = [header.join(","), ...rows.map((r) => header.map((h) => csv(r[h])).join(","))].join("\n");
  return new Response("﻿" + body, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="minha-biblioteca.csv"' },
  });
});
