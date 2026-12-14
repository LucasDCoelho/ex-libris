import { emptyDetection, matchDetection } from "@/lib/match";
import { normalizeIsbn, searchBooks } from "@/lib/books";
import { getContext, HttpError, withAuth } from "@/lib/auth";

/**
 * Busca sem foto.
 *  ?isbn=9788532530783   → a edição exata
 *  ?q=harry potter pedra → lista de edições pra escolher
 */
export const GET = withAuth(async (req: Request) => {
  const ctx = await getContext(req);
  const p = new URL(req.url).searchParams;
  const raw = (p.get("isbn") ?? p.get("q") ?? "").trim();
  if (!raw) throw new HttpError(400, "Digite o ISBN ou o nome do livro.");

  const isbn = normalizeIsbn(raw);
  if (isbn) return Response.json({ result: await matchDetection(emptyDetection({ isbn }), ctx.ws.id) });
  if (/^[\d\s-]{9,}[\dxX]?$/.test(raw)) throw new HttpError(400, "Esse ISBN não confere. Veja se não faltou ou trocou algum dígito.");

  const candidates = await searchBooks({ text: raw, lang: p.get("lang") });
  return Response.json({
    result: { detection: emptyDetection({ title: raw }), status: candidates.length ? "choose" : "manual", book: null, candidates, owned: [] },
  });
});
