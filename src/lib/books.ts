import { createHash } from "node:crypto";
import { one, upsertBooks, type BookRow } from "./db";

/**
 * Catálogo de livros sob demanda. Não existe "baixar todos os livros": cada edição é buscada
 * quando alguém escaneia ou pesquisa, e fica guardada na tabela books pra próxima vez.
 *
 * Fontes (todas grátis):
 *  - Google Books: a melhor pra título, autor e capa. Sem chave ela bloqueia rápido (429);
 *    com GOOGLE_BOOKS_API_KEY nas variáveis da Vercel fica estável.
 *  - Open Library: autor, páginas e capa, sem chave.
 *  - BrasilAPI (CBL): acha quase todo livro brasileiro pelo ISBN, mas às vezes vem sem autor/capa.
 */

const TIMEOUT = 9000; // a Open Library às vezes demora

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "ExLibris/1.0 (biblioteca pessoal)" }, signal: AbortSignal.timeout(TIMEOUT) });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

// ---------------- ISBN ----------------

/** Limpa e valida um ISBN (10 ou 13). Devolve sempre o ISBN-13, ou null se for inválido. */
export function normalizeIsbn(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.toUpperCase().replace(/[^0-9X]/g, "");
  if (s.length === 13 && /^\d{13}$/.test(s)) {
    const sum = [...s.slice(0, 12)].reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0);
    return (10 - (sum % 10)) % 10 === Number(s[12]) ? s : null;
  }
  if (s.length === 10 && /^\d{9}[\dX]$/.test(s)) {
    const sum = [...s].reduce((t, d, i) => t + (d === "X" ? 10 : Number(d)) * (10 - i), 0);
    if (sum % 11 !== 0) return null;
    const base = "978" + s.slice(0, 9);
    const check = (10 - ([...base].reduce((t, d, i) => t + Number(d) * (i % 2 ? 3 : 1), 0) % 10)) % 10;
    return base + check;
  }
  return null;
}

export function isbn13to10(isbn13: string): string | null {
  if (!isbn13.startsWith("978")) return null;
  const core = isbn13.slice(3, 12);
  const sum = [...core].reduce((t, d, i) => t + Number(d) * (10 - i), 0);
  const c = (11 - (sum % 11)) % 11;
  return core + (c === 10 ? "X" : String(c));
}

// ---------------- texto ----------------

export const fold = (s: string | null | undefined) =>
  (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Quão parecidos são dois títulos (0 a 1), ignorando acentos, pontuação e "o/a/the". */
export function titleScore(a: string, b: string): number {
  const stop = new Set(["o", "a", "os", "as", "the", "um", "uma", "de", "do", "da", "e", "and", "of", "el", "la"]);
  const words = (s: string) => fold(s).split(" ").filter((w) => w && !stop.has(w));
  const wa = words(a), wb = new Set(words(b));
  if (!wa.length || !wb.size) return 0;
  const hit = wa.filter((w) => wb.has(w)).length;
  return hit / Math.max(wa.length, wb.size);
}

const clean = (s: unknown) => (typeof s === "string" && s.trim() ? s.trim() : null);
const LANG3: Record<string, string> = { por: "pt", eng: "en", spa: "es", fre: "fr", ger: "de", ita: "it", jpn: "ja" };
const httpsUrl = (u: string | null | undefined) => (u ? u.replace(/^http:\/\//, "https://") : null);

// ---------------- Google Books ----------------

type GVolume = {
  id: string;
  volumeInfo: {
    title?: string; subtitle?: string; authors?: string[]; publisher?: string; publishedDate?: string;
    pageCount?: number; language?: string; categories?: string[]; description?: string;
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
    industryIdentifiers?: { type: string; identifier: string }[];
  };
};

function googleUrl(q: string, max = 8) {
  const key = process.env.GOOGLE_BOOKS_API_KEY;
  return `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=${max}&printType=books${key ? `&key=${key}` : ""}`;
}

function fromGoogle(v: GVolume): BookRow | null {
  const i = v.volumeInfo;
  if (!i?.title) return null;
  const ids = i.industryIdentifiers ?? [];
  const isbn13 = normalizeIsbn(ids.find((x) => x.type === "ISBN_13")?.identifier) ?? normalizeIsbn(ids.find((x) => x.type === "ISBN_10")?.identifier);
  const thumb = i.imageLinks?.thumbnail ?? i.imageLinks?.smallThumbnail;
  return {
    id: isbn13 ? `isbn:${isbn13}` : `gb:${v.id}`,
    isbn13, isbn10: isbn13 ? isbn13to10(isbn13) : null,
    title: i.title, subtitle: clean(i.subtitle), authors: i.authors?.join(", ") || null,
    publisher: clean(i.publisher), published: clean(i.publishedDate), pages: i.pageCount || null,
    language: clean(i.language)?.slice(0, 2).toLowerCase() ?? null, categories: i.categories?.join(", ") || null,
    description: clean(i.description)?.slice(0, 4000) ?? null,
    cover_url: thumb ? httpsUrl(thumb)!.replace("&edge=curl", "").replace(/zoom=\d/, "zoom=1") : null,
    source: "google",
  };
}

// ---------------- Open Library ----------------

type OLData = {
  title?: string; subtitle?: string; authors?: { name: string }[]; publishers?: { name: string }[];
  publish_date?: string; number_of_pages?: number; subjects?: { name: string }[];
  cover?: { large?: string; medium?: string };
};

function fromOpenLibrary(d: OLData, isbn13: string): BookRow | null {
  if (!d?.title) return null;
  return {
    id: `isbn:${isbn13}`, isbn13, isbn10: isbn13to10(isbn13),
    title: d.title, subtitle: clean(d.subtitle), authors: d.authors?.map((a) => a.name).join(", ") || null,
    publisher: d.publishers?.[0]?.name ?? null, published: clean(d.publish_date), pages: d.number_of_pages || null,
    language: null, categories: d.subjects?.slice(0, 3).map((s) => s.name).join(", ") || null, description: null,
    cover_url: httpsUrl(d.cover?.large ?? d.cover?.medium), source: "openlibrary",
  };
}

type OLEdition = { key?: string; title?: string; subtitle?: string; isbn?: string[]; language?: string[]; cover_i?: number; publisher?: string[]; publish_date?: string[] };
type OLDoc = {
  key: string; title?: string; subtitle?: string; author_name?: string[]; isbn?: string[]; cover_i?: number; first_publish_year?: number;
  language?: string[]; publisher?: string[]; number_of_pages_median?: number; editions?: { docs?: OLEdition[] };
};

/**
 * A busca da Open Library devolve a "obra" (ex.: The Book Thief) e, junto, a edição que melhor combina
 * com a busca e o idioma pedido (ex.: "A menina que roubava livros", Intrínseca). Usamos a edição sempre
 * que ela parecer mais com o que a pessoa procurou — é ela que tem o ISBN e a capa certos.
 */
function fromOLDoc(d: OLDoc, query: string, preferLang: string | null): BookRow | null {
  if (!d.title) return null;
  const ed = d.editions?.docs?.[0];
  const edLangs = (ed?.language ?? []).map((l) => LANG3[l] ?? l);
  const useEdition = !!ed?.title && (
    (preferLang != null && edLangs.includes(preferLang)) || titleScore(query, ed.title) >= titleScore(query, d.title)
  );
  const isbns = ((useEdition ? ed?.isbn : null) ?? d.isbn ?? []).map((x) => normalizeIsbn(x)).filter(Boolean) as string[];
  const br = isbns.find((x) => x.startsWith("97885") || x.startsWith("97865"));
  const isbn13 = (useEdition ? isbns[0] : (preferLang === "pt" && br) || isbns[0]) || null;
  const langs = useEdition && edLangs.length ? edLangs : (d.language ?? []).map((l) => LANG3[l] ?? l);
  const cover = (useEdition ? ed?.cover_i : null) ?? d.cover_i;
  const year = useEdition ? ed?.publish_date?.[0]?.match(/\d{4}/)?.[0] : null;
  return {
    id: isbn13 ? `isbn:${isbn13}` : `ol:${(useEdition && ed?.key ? ed.key : d.key).replace(/^\/(works|books)\//, "")}`,
    isbn13, isbn10: isbn13 ? isbn13to10(isbn13) : null,
    title: useEdition ? ed!.title! : d.title,
    subtitle: clean(useEdition ? ed?.subtitle : d.subtitle),
    authors: d.author_name?.slice(0, 4).join(", ") || null,
    publisher: (useEdition ? ed?.publisher?.[0] : null) ?? d.publisher?.[0] ?? null,
    published: year ?? (d.first_publish_year ? String(d.first_publish_year) : null),
    pages: d.number_of_pages_median || null,
    language: preferLang && langs.includes(preferLang) ? preferLang : langs.length === 1 ? langs[0] : null,
    categories: null, description: null,
    cover_url: cover ? `https://covers.openlibrary.org/b/id/${cover}-L.jpg` : null,
    source: "openlibrary",
  };
}

/** Palpite de idioma do que foi digitado (o app é usado no Brasil: na dúvida, português). */
function guessLang(text: string): string {
  const f = ` ${fold(text)} `;
  const en = (f.match(/ (the|of|and|in|to|a|an|for|with|my|your|is) /g) ?? []).length;
  const pt = (f.match(/ (o|a|os|as|de|do|da|dos|das|e|que|um|uma|no|na|em|para|com) /g) ?? []).length + (/[ãõçáéíóúâêô]/i.test(text) ? 2 : 0);
  return en > pt ? "en" : "pt";
}

// ---------------- BrasilAPI ----------------

type BRBook = { isbn: string; title?: string; subtitle?: string | null; authors?: string[]; publisher?: string | null; synopsis?: string | null; year?: number | null; page_count?: number | null; subjects?: string[]; cover_url?: string | null };

function fromBrasil(b: BRBook, isbn13: string): BookRow | null {
  if (!b?.title) return null;
  return {
    id: `isbn:${isbn13}`, isbn13, isbn10: isbn13to10(isbn13),
    title: b.title, subtitle: clean(b.subtitle), authors: b.authors?.length ? b.authors.join(", ") : null,
    publisher: clean(b.publisher), published: b.year ? String(b.year) : null, pages: b.page_count || null,
    language: "pt", categories: b.subjects?.length ? b.subjects.slice(0, 3).join(", ") : null,
    description: clean(b.synopsis), cover_url: httpsUrl(b.cover_url), source: "brasilapi",
  };
}

/** Junta os dados das fontes: o primeiro que tiver cada campo ganha. */
function merge(rows: (BookRow | null)[]): BookRow | null {
  const list = rows.filter(Boolean) as BookRow[];
  if (!list.length) return null;
  const out = { ...list[0] };
  for (const r of list.slice(1)) {
    for (const k of Object.keys(out) as (keyof BookRow)[]) {
      if (out[k] == null && r[k] != null) (out as Record<string, unknown>)[k] = r[k];
    }
  }
  out.source = [...new Set(list.map((r) => r.source))].join("+");
  return out;
}

// ---------------- buscas públicas ----------------

/** Busca uma edição pelo ISBN (usa o que já está no banco se tiver sido buscado há menos de 30 dias). */
export async function lookupIsbn(isbn13: string): Promise<BookRow | null> {
  const cached = await one<BookRow>("SELECT * FROM books WHERE id = $1 AND updated_at > now() - interval '30 days'", [`isbn:${isbn13}`]);
  if (cached?.authors && cached.cover_url) return cached;

  const brazilian = isbn13.startsWith("97885") || isbn13.startsWith("97865");
  const [g, ol, br] = await Promise.all([
    getJson<{ items?: GVolume[] }>(googleUrl(`isbn:${isbn13}`, 1)),
    getJson<Record<string, OLData>>(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn13}&format=json&jscmd=data`),
    getJson<BRBook>(`https://brasilapi.com.br/api/isbn/v1/${isbn13}`),
  ]);
  const gRow = g?.items?.[0] ? fromGoogle(g.items[0]) : null;
  const olRow = ol?.[`ISBN:${isbn13}`] ? fromOpenLibrary(ol[`ISBN:${isbn13}`], isbn13) : null;
  const brRow = br ? fromBrasil(br, isbn13) : null;
  // Livro brasileiro: o título da CBL (BrasilAPI) é o da edição em português
  const merged = merge(brazilian ? [gRow, brRow, olRow] : [gRow, olRow, brRow]);
  if (!merged) return cached ?? null;
  merged.id = `isbn:${isbn13}`;
  merged.isbn13 = isbn13;
  merged.isbn10 = isbn13to10(isbn13);
  if (!merged.cover_url && olRow == null) {
    // Capa pelo ISBN direto na Open Library (o "?default=false" faz dar 404 se não houver)
    try {
      const head = await fetch(`https://covers.openlibrary.org/b/isbn/${isbn13}-L.jpg?default=false`, { method: "HEAD", signal: AbortSignal.timeout(4000) });
      if (head.ok) merged.cover_url = `https://covers.openlibrary.org/b/isbn/${isbn13}-L.jpg`;
    } catch {
      /* sem capa */
    }
  }
  await upsertBooks([merged], { overwrite: true }).catch(() => {});
  return merged;
}

/** Busca por título/autor. Devolve até 8 edições candidatas (ainda não salvas no banco). */
export async function searchBooks(opts: { title?: string | null; author?: string | null; text?: string | null; lang?: string | null }): Promise<BookRow[]> {
  const title = clean(opts.title), author = clean(opts.author), text = clean(opts.text);
  if (!title && !author && !text) return [];
  const ref = title ?? text ?? "";
  const lang = clean(opts.lang) ?? guessLang([title, text].filter(Boolean).join(" "));
  const gq = text ?? [title && `intitle:${title}`, author && `inauthor:${author}`].filter(Boolean).join(" ");
  const olq = new URLSearchParams({
    limit: "10",
    fields: "key,title,subtitle,author_name,isbn,cover_i,first_publish_year,language,publisher,number_of_pages_median,editions,editions.key,editions.title,editions.subtitle,editions.isbn,editions.language,editions.cover_i,editions.publisher,editions.publish_date",
  });
  if (text) olq.set("q", text);
  if (title) olq.set("title", title);
  if (author) olq.set("author", author);
  const LANG_OL: Record<string, string> = { pt: "por", en: "eng", es: "spa", fr: "fre", de: "ger", it: "ita", ja: "jpn" };
  if (LANG_OL[lang]) olq.set("lang", LANG_OL[lang]);

  const [g, ol] = await Promise.all([
    getJson<{ items?: GVolume[] }>(googleUrl(gq, 8) + (lang === "pt" ? "&langRestrict=pt" : "")),
    getJson<{ docs?: OLDoc[] }>(`https://openlibrary.org/search.json?${olq}`),
  ]);
  const rows = [
    ...(g?.items ?? []).map(fromGoogle),
    ...(ol?.docs ?? []).map((d) => fromOLDoc(d, ref, lang)),
  ].filter(Boolean) as BookRow[];

  // Sem repetidos (mesmo ISBN, ou mesmo título + autor)
  const seen = new Set<string>();
  const unique = rows.filter((r) => {
    const k = r.isbn13 ?? `${fold(r.title)}|${fold(r.authors?.split(",")[0])}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  // Mais parecidos com o título pedido primeiro; no idioma pedido, com capa e ISBN antes
  const scored = unique.map((r) => ({
    r,
    t: ref ? titleScore(ref, r.title) : 0,
    s: (ref ? titleScore(ref, r.title) * 2 : 0) + (r.language === lang ? 0.3 : 0) + (lang === "pt" && /^97(885|865)/.test(r.isbn13 ?? "") ? 0.25 : 0) + (r.cover_url ? 0.15 : 0) + (r.isbn13 ? 0.1 : 0)
       + (author && r.authors && titleScore(author, r.authors) > 0 ? 0.5 : 0),
  }));
  // Se algum resultado bate bem com o título, some com os que não têm nada a ver
  const good = scored.some((x) => x.t >= 0.5);
  return scored
    .filter((x) => !good || x.t >= 0.25)
    .sort((a, b) => b.s - a.s)
    .slice(0, 8)
    .map((x) => x.r);
}

/** Livro cadastrado à mão (quando nenhuma fonte encontra). */
export function manualBook(d: { title: string; authors?: string | null; publisher?: string | null; isbn13?: string | null; published?: string | null; language?: string | null }): BookRow {
  const id = d.isbn13
    ? `isbn:${d.isbn13}`
    : `man:${createHash("sha1").update(`${fold(d.title)}|${fold(d.authors)}|${fold(d.publisher)}`).digest("hex").slice(0, 16)}`;
  return {
    id, isbn13: d.isbn13 ?? null, isbn10: d.isbn13 ? isbn13to10(d.isbn13) : null,
    title: d.title.trim().slice(0, 300), subtitle: null, authors: clean(d.authors), publisher: clean(d.publisher),
    published: clean(d.published), pages: null, language: clean(d.language), categories: null, description: null,
    cover_url: null, source: "manual",
  };
}
