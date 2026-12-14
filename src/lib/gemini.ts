import { GoogleGenAI } from "@google/genai";

/** O que o Gemini leu de um livro na foto. */
export type Detection = {
  isbn: string | null;
  title: string;
  subtitle: string | null;
  authors: string[];
  publisher: string | null;
  language: string | null;
  seen: "capa" | "lombada" | "verso" | "ficha" | "outro";
  confidence: number;
};

/** Erro "Gemini ocupado": o app mostra uma mensagem amigável e tenta de novo sozinho. */
export class GeminiBusyError extends Error {}

const PROMPT = `Você está vendo uma foto com um ou mais LIVROS físicos. Pode ser:
- a capa de um livro;
- a quarta capa (verso), com código de barras e o ISBN impresso;
- a ficha catalográfica (página de créditos, com "ISBN 978-...");
- uma estante ou pilha, com várias LOMBADAS lado a lado (leia cada lombada como um livro separado).
Para CADA livro visível, devolva:
- isbn: o ISBN impresso (13 ou 10 dígitos, só números, X permitido no fim do ISBN-10). Leia os dígitos embaixo do código de barras ou depois de "ISBN". null se não estiver visível. NUNCA invente um ISBN.
- title: o título como está escrito (sem o nome do autor).
- subtitle: subtítulo se houver, senão null.
- authors: lista de autores como impresso (pode ser vazia).
- publisher: a editora se aparecer (logo na lombada ou na capa), senão null.
- language: idioma do texto do livro ("pt", "en", "es"...).
- seen: "capa", "lombada", "verso", "ficha" ou "outro".
- confidence: 0 a 1, o quanto você tem certeza do título (ou do ISBN, se leu ISBN).
Se for o verso só com ISBN e sem título legível, devolva title vazio. Se não houver livro, devolva lista vazia.`;

const SCHEMA = {
  type: "object",
  properties: {
    books: {
      type: "array",
      items: {
        type: "object",
        properties: {
          isbn: { type: ["string", "null"] },
          title: { type: "string" },
          subtitle: { type: ["string", "null"] },
          authors: { type: "array", items: { type: "string" } },
          publisher: { type: ["string", "null"] },
          language: { type: ["string", "null"] },
          seen: { type: "string", enum: ["capa", "lombada", "verso", "ficha", "outro"] },
          confidence: { type: "number" },
        },
        required: ["isbn", "title", "authors", "seen", "confidence"],
      },
    },
  },
  required: ["books"],
};

/**
 * Modelos tentados em ordem. Quando um está sobrecarregado (503) ou no limite (429),
 * o app tenta de novo rapidinho e depois passa pro próximo modelo.
 * Dá pra trocar a lista com GEMINI_MODELS="modelo-a,modelo-b".
 */
export function modelChain(): string[] {
  const list = process.env.GEMINI_MODELS?.split(",").map((m) => m.trim()).filter(Boolean);
  if (list?.length) return list;
  const primary = process.env.GEMINI_MODEL || "gemini-3.5-flash";
  return [...new Set([primary, "gemini-3.5-flash-lite", "gemini-2.5-flash", "gemini-2.5-flash-lite"])];
}

function statusOf(e: unknown): number {
  const err = e as { status?: number; code?: number; message?: string };
  if (typeof err.status === "number") return err.status;
  if (typeof err.code === "number") return err.code;
  const m = String(err.message ?? "").match(/"code"\s*:\s*(\d{3})/) ?? String(err.message ?? "").match(/\b(429|500|502|503|504|404)\b/);
  return m ? Number(m[1]) : 0;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function readBooks(image: Buffer, mimeType: string, opts: { deadlineMs?: number } = {}): Promise<{ books: Detection[]; model: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY não configurada nas variáveis de ambiente.");
  const ai = new GoogleGenAI({ apiKey });
  const deadline = Date.now() + (opts.deadlineMs ?? 50_000);
  let lastErr: unknown = null;

  for (const model of modelChain()) {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (Date.now() > deadline - 4_000) break;
      try {
        const res = await ai.models.generateContent({
          model,
          contents: [{ role: "user", parts: [{ inlineData: { mimeType, data: image.toString("base64") } }, { text: PROMPT }] }],
          config: { responseMimeType: "application/json", responseJsonSchema: SCHEMA, temperature: 0 },
        });
        type Raw = Partial<Detection> & { authors?: string[] };
        const parsed = JSON.parse(res.text ?? "{}") as { books?: Raw[] };
        const books: Detection[] = (parsed.books ?? [])
          .map((b) => ({
            isbn: b.isbn ? String(b.isbn).replace(/[^0-9Xx]/g, "") || null : null,
            title: String(b.title ?? "").trim(),
            subtitle: b.subtitle?.trim() || null,
            authors: (b.authors ?? []).map((a) => String(a).trim()).filter(Boolean),
            publisher: b.publisher?.trim() || null,
            language: b.language ? String(b.language).toLowerCase().slice(0, 2) : null,
            seen: (b.seen ?? "outro") as Detection["seen"],
            confidence: typeof b.confidence === "number" ? b.confidence : 1,
          }))
          .filter((b) => b.title || b.isbn);
        return { books, model };
      } catch (e) {
        lastErr = e;
        const st = statusOf(e);
        console.warn(`[gemini] ${model} tentativa ${attempt + 1} falhou (${st || "?"})`);
        if (st === 401 || st === 403) throw new Error("A chave do Gemini foi recusada. Confira a GEMINI_API_KEY.");
        if (st === 404 || st === 400) break;
        if (st === 429 || st >= 500 || st === 0) {
          await sleep(attempt === 0 ? 700 : 1500);
          continue;
        }
        break;
      }
    }
  }
  console.error("[gemini] todos os modelos falharam", lastErr);
  throw new GeminiBusyError("O Gemini está sobrecarregado agora. Sua foto ficou guardada; vou tentar de novo.");
}
