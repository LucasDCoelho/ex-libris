import { neon } from "@neondatabase/serverless";
import { Pool } from "pg";

/**
 * Banco Postgres.
 * - Na Vercel: Neon (a variável DATABASE_URL é criada sozinha quando você liga o Neon na aba Storage).
 * - Local: qualquer Postgres (ex.: Docker) em localhost, ou o mesmo Neon via `vercel env pull .env.local`.
 */
type Driver = {
  query: (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;
  transaction: (queries: [string, unknown[]][]) => Promise<unknown>;
};

let _sql: Driver | null = null;
function sql(): Driver {
  if (_sql) return _sql;
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  if (!url) throw new Error("DATABASE_URL não configurada (ligue o Neon na Vercel ou rode `vercel env pull .env.local`).");

  if (/@(localhost|127\.0\.0\.1|postgres|db)[:/]/.test(url)) {
    const pool = new Pool({ connectionString: url });
    _sql = {
      query: async (t, p) => (await pool.query(t, p)).rows,
      transaction: async (qs) => {
        const c = await pool.connect();
        try {
          await c.query("BEGIN");
          for (const [t, p] of qs) await c.query(t, p);
          await c.query("COMMIT");
        } catch (e) {
          await c.query("ROLLBACK");
          throw e;
        } finally {
          c.release();
        }
      },
    };
  } else {
    const n = neon(url);
    _sql = {
      query: (t, p) => n.query(t, p) as Promise<Record<string, unknown>[]>,
      transaction: (qs) => n.transaction(qs.map(([t, p]) => n.query(t, p))),
    };
  }
  return _sql;
}

const SCHEMA = [
  // Catálogo: cada edição de livro (por ISBN) que alguém já buscou. Compartilhado por todo mundo.
  `CREATE TABLE IF NOT EXISTS books (
    id          TEXT PRIMARY KEY,            -- isbn:9788532530783 ou man:xxxx (cadastrado à mão)
    isbn13      TEXT,
    isbn10      TEXT,
    title       TEXT NOT NULL,
    subtitle    TEXT,
    authors     TEXT,                        -- "Autor 1, Autor 2"
    publisher   TEXT,
    published   TEXT,                        -- ano ou data
    pages       INTEGER,
    language    TEXT,                        -- pt, en, es...
    categories  TEXT,
    description TEXT,
    cover_url   TEXT,
    source      TEXT,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_books_isbn13 ON books(isbn13)`,
  `CREATE INDEX IF NOT EXISTS idx_books_isbn10 ON books(isbn10)`,

  // ---- Contas e colaboração ----
  `CREATE TABLE IF NOT EXISTS users (
    id            SERIAL PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE,
    name          TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    is_admin      BOOLEAN NOT NULL DEFAULT false,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL
  )`,
  // Cada pessoa tem a sua biblioteca ("workspace"); outras pessoas podem entrar como ajudantes
  `CREATE TABLE IF NOT EXISTS workspaces (
    id         SERIAL PRIMARY KEY,
    owner_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS workspace_members (
    workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role         TEXT NOT NULL,              -- owner | editor | helper
    joined_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (workspace_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS invites (
    code         TEXT PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    created_by   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role         TEXT NOT NULL DEFAULT 'helper',
    max_uses     INTEGER,
    uses         INTEGER NOT NULL DEFAULT 0,
    expires_at   TIMESTAMPTZ,
    revoked      BOOLEAN NOT NULL DEFAULT false,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS activity (
    id           SERIAL PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    user_id      INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action       TEXT NOT NULL,
    summary      TEXT NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_activity_ws ON activity(workspace_id, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS password_resets (
    token_hash TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at    TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,

  // ---- Estoque: tipos de local, locais e presets ----
  `CREATE TABLE IF NOT EXISTS location_types (
    id         SERIAL PRIMARY KEY,
    owner_id   INTEGER REFERENCES users(id) ON DELETE CASCADE,  -- NULL = tipo do sistema
    key        TEXT UNIQUE,
    name       TEXT NOT NULL,
    icon       TEXT NOT NULL DEFAULT '📚',
    has_slots  BOOLEAN NOT NULL DEFAULT false,                    -- tem posições (ex.: prateleira 3)
    slot_hint  TEXT,
    capacity   INTEGER,                                           -- quantos livros cabem (opcional)
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `INSERT INTO location_types (key, name, icon, has_slots, slot_hint, capacity) VALUES
     ('estante', 'Estante', '📚', true, 'prateleira 3', NULL),
     ('prateleira', 'Prateleira', '📏', false, NULL, 40),
     ('caixa', 'Caixa', '📦', false, NULL, NULL),
     ('cabeceira', 'Mesa de cabeceira', '🛏️', false, NULL, 10),
     ('gaveta', 'Gaveta / armário', '🗄️', false, NULL, NULL),
     ('outro', 'Outro', '📍', false, NULL, NULL)
   ON CONFLICT (key) DO NOTHING`,
  `CREATE TABLE IF NOT EXISTS locations (
    id           SERIAL PRIMARY KEY,
    workspace_id INTEGER REFERENCES workspaces(id) ON DELETE CASCADE,
    name         TEXT NOT NULL,
    kind         TEXT NOT NULL DEFAULT 'estante',
    parent_id    INTEGER REFERENCES locations(id),
    type_id      INTEGER REFERENCES location_types(id) ON DELETE SET NULL,
    capacity     INTEGER,
    notes        TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_locations_ws ON locations(workspace_id)`,
  `CREATE TABLE IF NOT EXISTS presets (
    id         SERIAL PRIMARY KEY,
    owner_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    structure  JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,

  // ---- Os livros de cada biblioteca ----
  `CREATE TABLE IF NOT EXISTS collection (
    id           SERIAL PRIMARY KEY,
    workspace_id INTEGER REFERENCES workspaces(id) ON DELETE CASCADE,
    book_id      TEXT NOT NULL REFERENCES books(id),
    title        TEXT,                       -- cópia do título (pra buscas e histórico)
    quantity     INTEGER NOT NULL DEFAULT 1,
    location_id  INTEGER REFERENCES locations(id),
    slot         TEXT,
    condition    TEXT,
    notes        TEXT,
    status       TEXT,                       -- quero | lendo | lido | abandonado
    rating       INTEGER,                    -- 1 a 5
    started_at   DATE,
    finished_at  DATE,
    lent_to      TEXT,
    lent_at      DATE,
    added_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS idx_collection_ws ON collection(workspace_id, book_id)`,
  `CREATE INDEX IF NOT EXISTS idx_collection_location ON collection(location_id)`,
];

let ready: Promise<void> | null = null;
async function init() {
  // Tudo numa transação com trava: várias funções da Vercel podem acordar juntas
  // e tentar criar as tabelas ao mesmo tempo.
  await sql().transaction([
    ["SELECT pg_advisory_xact_lock(424242)", []],
    ...SCHEMA.map((stmt): [string, unknown[]] => [stmt, []]),
  ]);
}

async function db() {
  ready ??= init().catch((e) => {
    ready = null;
    throw e;
  });
  await ready;
  return sql();
}

/** Executa uma query com placeholders $1, $2... e devolve as linhas. */
export async function q<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T[]> {
  return (await (await db()).query(text, params)) as T[];
}
export async function one<T = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<T | undefined> {
  return (await q<T>(text, params))[0];
}
/** Várias queries numa transação só. */
export async function tx(queries: [string, unknown[]][]) {
  return (await db()).transaction(queries);
}

export type BookRow = {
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

export const BOOK_COLUMNS: (keyof BookRow)[] = [
  "id", "isbn13", "isbn10", "title", "subtitle", "authors", "publisher", "published",
  "pages", "language", "categories", "description", "cover_url", "source",
];

/**
 * Salva livros no catálogo. Com overwrite (dados vindos das fontes, no servidor) atualiza o que existe,
 * sem apagar campos; sem overwrite (livro mandado pelo navegador) só cria se ainda não existir.
 */
export async function upsertBooks(books: BookRow[], opts: { overwrite?: boolean } = {}) {
  for (const b of books) {
    const params = BOOK_COLUMNS.map((c) => b[c] ?? null);
    const ph = BOOK_COLUMNS.map((_, i) => `$${i + 1}`).join(", ");
    const updates = BOOK_COLUMNS.filter((c) => c !== "id")
      .map((c) => `${c} = COALESCE(EXCLUDED.${c}, books.${c})`).join(", ");
    const conflict = opts.overwrite ? `DO UPDATE SET ${updates}, updated_at = now()` : "DO NOTHING";
    await q(`INSERT INTO books (${BOOK_COLUMNS.join(", ")}) VALUES (${ph}) ON CONFLICT (id) ${conflict}`, params);
  }
}

/** Ids de um local e de todos os locais dentro dele. */
export async function descendantIds(rootId: number): Promise<number[]> {
  const rows = await q<{ id: number }>(`
    WITH RECURSIVE tree(id) AS (
      SELECT id FROM locations WHERE id = $1
      UNION ALL
      SELECT l.id FROM locations l JOIN tree t ON l.parent_id = t.id
    ) SELECT id FROM tree`, [rootId]);
  return rows.map((r) => r.id);
}
