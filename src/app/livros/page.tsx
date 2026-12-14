"use client";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, authorsText, type Item } from "@/lib/client";
import { Cover } from "@/components/Cover";
import { useLocations } from "@/components/useLocations";
import { useMe } from "@/components/Me";
import { motion } from "motion/react";
import { Download, Handshake, MapPinOff, Star, X as XIcon } from "lucide-react";
import { FilterBar } from "@/components/FilterBar";
import CountUp from "@/components/reactbits/CountUp";

type Stats = {
  copies: number; titles: number; noLocation: number; lent: number; read: number; reading: number; pages: number;
  authors: { author: string; n: number }[]; languages: { language: string | null; n: number }[];
};

export default function Page() {
  return (
    <Suspense>
      <BooksPage />
    </Suspense>
  );
}

/** Fitinha no canto da capa com o status de leitura. */
const RIBBON: Record<string, { label: string; cls: string }> = {
  lendo: { label: "Lendo", cls: "bg-brand text-[var(--accent-ink)]" },
  lido: { label: "Lido", cls: "bg-[var(--gilt)] text-[#1d1408]" },
  quero: { label: "Quero ler", cls: "bg-white/85 text-[#1d1408]" },
  abandonado: { label: "Parei", cls: "bg-white/40 text-[#1d1408]" },
};

function BooksPage() {
  const router = useRouter();
  const sp = useSearchParams();
  const { flat } = useLocations();
  const { me } = useMe();
  const [items, setItems] = useState<Item[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  const [q, setQ] = useState(sp.get("q") ?? "");

  const filters = useMemo(() => Object.fromEntries(sp.entries()), [sp]);
  const setFilter = (k: string, v: string | null) => {
    const n = new URLSearchParams(sp);
    if (v == null || v === "" || n.get(k) === v) n.delete(k);
    else n.set(k, v);
    router.replace(`/livros?${n}`);
  };

  const load = useCallback(() => {
    const p = new URLSearchParams(filters);
    if (q.trim()) p.set("q", q.trim());
    else p.delete("q");
    api<{ items: Item[] }>(`/api/collection?${p}`).then((d) => { setItems(d.items); setLoaded(true); });
    api<Stats>("/api/stats").then(setStats);
  }, [filters, q]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const shown = items.reduce((s, i) => s + i.quantity, 0);
  const filtered = Object.keys(filters).some((k) => k !== "sort") || q.trim();

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between">
        <h1 className="text-[30px] leading-tight">{me && !me.current.mine ? `Livros de ${me.current.owner_name}` : "Livros"}</h1>
        <a href="/api/export" className="btn-ghost px-3 py-2 text-xs"><Download className="w-4 h-4" /> Planilha</a>
      </header>

      {stats && stats.copies > 0 && (
        <section className="panel px-4 py-3.5 flex items-end justify-between gap-4">
          <div>
            <CountUp to={stats.copies} separator="." duration={1.1} className="font-display text-[44px] leading-none font-semibold text-gilt" />
            <p className="text-xs text-mist mt-1">livro{stats.copies !== 1 ? "s" : ""} na biblioteca</p>
          </div>
          <dl className="text-right text-sm space-y-0.5">
            <div><dt className="inline text-mist">lidos </dt><dd className="inline font-semibold"><CountUp to={stats.read} separator="." duration={1.1} /></dd></div>
            {stats.reading > 0 && <div><dt className="inline text-mist">lendo </dt><dd className="inline font-semibold">{stats.reading}</dd></div>}
            {stats.pages > 0 && <div><dt className="inline text-mist">páginas lidas </dt><dd className="inline font-semibold">{stats.pages.toLocaleString("pt-BR")}</dd></div>}
          </dl>
        </section>
      )}
      {stats && (stats.noLocation > 0 || stats.lent > 0) && (
        <div className="flex gap-2 flex-wrap">
          {stats.noLocation > 0 && <button className="chip border-amber-400/40 text-amber-300" onClick={() => setFilter("location", "none")}><MapPinOff className="w-3.5 h-3.5" /> {stats.noLocation} sem local</button>}
          {stats.lent > 0 && <button className="chip border-sky-300/40 text-sky-200" onClick={() => setFilter("lent", "1")}><Handshake className="w-3.5 h-3.5" /> {stats.lent} emprestado{stats.lent > 1 ? "s" : ""}</button>}
        </div>
      )}

      <FilterBar
        filters={filters}
        q={q}
        setQ={setQ}
        setFilter={(k, v) => setFilter(k, k === "sort" && v === "recent" ? null : v)}
        clearAll={() => { setQ(""); router.replace("/livros"); }}
        flat={flat}
        authors={stats?.authors ?? []}
        languages={stats?.languages ?? []}
        countLabel={`${shown.toLocaleString("pt-BR")} livro${shown !== 1 ? "s" : ""}${items.length !== shown ? ` (${items.length} títulos)` : ""}`}
      />
      {filters.added_by && (
        <button className="chip-on" onClick={() => setFilter("added_by", null)}>
          Adicionados por {items[0]?.added_by_name ?? "alguém"} <XIcon className="w-3.5 h-3.5" />
        </button>
      )}

      {loaded && items.length === 0 ? (
        <div className="text-center text-mist py-12 text-sm">
          {filtered ? "Nenhum livro com esses filtros." : "Sua estante está vazia. Escaneie os primeiros livros na aba Escanear."}
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-x-3 gap-y-4">
          {items.map((it) => (
            <motion.button key={it.id} className="text-left relative" onClick={() => router.push(`/livros/${it.id}`)} whileTap={{ scale: 0.95 }}>
              <div className="relative">
                <Cover src={it.cover_url} title={it.title} authors={it.authors} className="w-full" size="sm" />
                {it.quantity > 1 && <span className="absolute top-1.5 right-1.5 rounded-full bg-background/85 backdrop-blur px-1.5 py-0.5 text-[10px] font-bold">×{it.quantity}</span>}
                <div className="absolute bottom-1.5 left-0 right-1.5 flex flex-col items-start gap-1">
                  {it.lent_to && <span className="max-w-full ml-1.5 rounded-md bg-sky-950/85 backdrop-blur text-sky-100 px-1.5 py-0.5 text-[9px] truncate">com {it.lent_to}</span>}
                  {it.status && <span className={`rounded-r-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide shadow ${RIBBON[it.status].cls}`}>{RIBBON[it.status].label}</span>}
                </div>
              </div>
              <p className="text-[12px] mt-1.5 leading-tight line-clamp-2 font-medium">{it.title}</p>
              <p className="text-[10.5px] text-mist truncate">{authorsText(it.authors) || "—"}</p>
              <p className="text-[10px] text-mist/75 truncate flex items-center gap-1">
                {it.rating ? <span className="text-gilt inline-flex items-center gap-0.5"><Star className="w-2.5 h-2.5 fill-current" />{it.rating}</span> : null}
                {it.location_name ?? "sem local"}{it.slot ? ` · ${it.slot}` : ""}
              </p>
            </motion.button>
          ))}
        </div>
      )}
    </div>
  );
}
