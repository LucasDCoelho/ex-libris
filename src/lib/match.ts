import { q, type BookRow } from "./db";
import { lookupIsbn, manualBook, normalizeIsbn, searchBooks, titleScore } from "./books";
import type { Detection } from "./gemini";

/**
 * Resultado de uma leitura (foto ou digitação):
 *  - found:  achou a edição (book), com outras edições parecidas em candidates
 *  - choose: achou algumas possibilidades e a pessoa escolhe
 *  - manual: nada encontrado; book é um rascunho com o que foi lido, pra salvar à mão
 */
export type MatchResult = {
  detection: Detection;
  status: "found" | "choose" | "manual";
  book: BookRow | null;
  candidates: BookRow[];
  owned: { id: number; quantity: number; location_name: string | null }[];
};

async function ownedIn(wsId: number, book: BookRow | null) {
  if (!book) return [];
  return q<{ id: number; quantity: number; location_name: string | null }>(
    `SELECT c.id, c.quantity, l.name AS location_name FROM collection c LEFT JOIN locations l ON l.id = c.location_id
     WHERE c.workspace_id = $1 AND (c.book_id = $2 OR ($3::text IS NOT NULL AND c.book_id IN (SELECT id FROM books WHERE isbn13 = $3)))
     ORDER BY c.id`,
    [wsId, book.id, book.isbn13],
  );
}

export async function matchDetection(d: Detection, wsId: number): Promise<MatchResult> {
  const isbn = normalizeIsbn(d.isbn);
  const author = d.authors[0] ?? null;

  // 1) ISBN legível: é a edição exata
  if (isbn) {
    const book = await lookupIsbn(isbn);
    if (book) return { detection: d, status: "found", book, candidates: [], owned: await ownedIn(wsId, book) };
  }

  // 2) Título (e autor): procura edições
  if (d.title) {
    let candidates = await searchBooks({ title: d.title, author, lang: d.language });
    if (!candidates.length && author) candidates = await searchBooks({ title: d.title, lang: d.language });
    if (!candidates.length) candidates = await searchBooks({ text: [d.title, author].filter(Boolean).join(" ") });
    if (candidates.length) {
      const best = candidates[0];
      const sure = titleScore(d.title, best.title) >= 0.75 && (!author || titleScore(author, best.authors ?? "") > 0);
      if (sure) return { detection: d, status: "found", book: best, candidates: candidates.slice(1, 6), owned: await ownedIn(wsId, best) };
      return { detection: d, status: "choose", book: null, candidates, owned: [] };
    }
  }

  // 3) Nada: rascunho com o que foi lido
  const draft = d.title
    ? manualBook({ title: d.title, authors: d.authors.join(", ") || null, publisher: d.publisher, isbn13: isbn, language: d.language })
    : null;
  return { detection: d, status: "manual", book: draft, candidates: [], owned: [] };
}

export const emptyDetection = (over: Partial<Detection> = {}): Detection => ({
  isbn: null, title: "", subtitle: null, authors: [], publisher: null, language: null, seen: "outro", confidence: 1, ...over,
});
