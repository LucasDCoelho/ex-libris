import { HttpError } from "./auth";
import type { BookRow } from "./db";
import { normalizeIsbn } from "./books";

export const STATUSES = ["quero", "lendo", "lido", "abandonado"] as const;
export type Status = (typeof STATUSES)[number];
export const isStatus = (s: unknown): s is Status => typeof s === "string" && (STATUSES as readonly string[]).includes(s);

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

/** Valida um livro vindo do navegador (candidato escolhido ou cadastro manual). */
export function sanitizeBook(raw: unknown): BookRow {
  const b = (raw ?? {}) as Record<string, unknown>;
  const title = str(b.title, 300);
  const id = str(b.id, 80);
  if (!title || !id || !/^(isbn|gb|ol|man):[\w-]+$/.test(id)) throw new HttpError(400, "Livro inválido. Busque de novo.");
  const isbn13 = normalizeIsbn(str(b.isbn13, 20));
  const cover = str(b.cover_url, 500);
  return {
    id: isbn13 ? `isbn:${isbn13}` : id,
    isbn13,
    isbn10: str(b.isbn10, 13),
    title,
    subtitle: str(b.subtitle, 300),
    authors: str(b.authors, 400),
    publisher: str(b.publisher, 200),
    published: str(b.published, 20),
    pages: Number(b.pages) > 0 ? Math.min(20000, Math.round(Number(b.pages))) : null,
    language: str(b.language, 8),
    categories: str(b.categories, 300),
    description: str(b.description, 4000),
    cover_url: cover && /^https:\/\//.test(cover) ? cover : null,
    source: str(b.source, 40) ?? "manual",
  };
}

export const dateOrNull = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
