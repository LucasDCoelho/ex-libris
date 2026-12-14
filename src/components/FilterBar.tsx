"use client";
import { useState } from "react";
import { ArrowDownUp, BookmarkCheck, Check, ChevronDown, Handshake, Languages, MapPin, PenTool, Search, X } from "lucide-react";
import { Sheet } from "./Sheet";
import { langName, STATUS_LABEL, STATUSES, type LocNode, type Status } from "@/lib/client";

const SORTS = [
  { value: "recent", label: "Adicionados por último" },
  { value: "title", label: "Título (A–Z)" },
  { value: "author", label: "Autor (A–Z)" },
  { value: "rating", label: "Melhor nota" },
];

type Key = "location" | "status" | "author" | "language" | "sort";

/** Opção grande do painel: toque escolhe e fecha; tocar na escolhida tira o filtro. */
function Option({ onPick, children, selected }: { onPick: () => void; children: React.ReactNode; selected: boolean }) {
  return (
    <button onClick={onPick}
      className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 text-left text-sm transition-colors ${selected ? "border-gold/70 bg-gold/12 text-gold" : "border-rope bg-white/[.03] active:bg-white/[.06]"}`}>
      <span className="flex-1 min-w-0 flex items-center gap-2.5">{children}</span>
      {selected && <Check className="w-4 h-4 shrink-0" />}
    </button>
  );
}

export function FilterBar({ filters, q, setQ, setFilter, clearAll, flat, authors, languages, countLabel }: {
  filters: Record<string, string>;
  q: string;
  setQ: (v: string) => void;
  setFilter: (k: string, v: string | null) => void;
  clearAll: () => void;
  flat: LocNode[];
  authors: { author: string; n: number }[];
  languages: { language: string | null; n: number }[];
  countLabel: string;
}) {
  const [open, setOpen] = useState<Key | null>(null);
  const [authorQ, setAuthorQ] = useState("");

  const locLabel = filters.location === "none" ? "Sem local" : flat.find((l) => l.id === Number(filters.location))?.name;
  const statusLabel = filters.status === "none" ? "Sem status" : STATUS_LABEL[filters.status as Status];
  const sort = SORTS.find((s) => s.value === filters.sort);

  const pills: { key: Key | "lent"; label: string; value?: string; Icon: typeof MapPin; hidden?: boolean }[] = [
    { key: "location", label: "Local", value: locLabel, Icon: MapPin },
    { key: "status", label: "Leitura", value: statusLabel, Icon: BookmarkCheck },
    { key: "author", label: "Autor", value: filters.author, Icon: PenTool, hidden: !authors.length },
    { key: "language", label: "Idioma", value: filters.language ? (filters.language === "none" ? "Sem idioma" : langName(filters.language)) : undefined, Icon: Languages, hidden: languages.length < 2 },
    { key: "lent", label: "Emprestados", value: filters.lent === "1" ? "Emprestados" : undefined, Icon: Handshake },
  ];
  const active = pills.filter((p) => p.value && !p.hidden).length;

  const pick = (k: Key, v: string | null) => {
    setFilter(k, v);
    setOpen(null);
  };
  const shownAuthors = authorQ.trim() ? authors.filter((a) => a.author.toLowerCase().includes(authorQ.trim().toLowerCase())) : authors;

  return (
    <section className="space-y-2.5">
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-mist pointer-events-none" />
        <input className="input pl-10 pr-10" placeholder="Buscar título, autor, editora ou ISBN" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
        {q && (
          <button className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-mist" onClick={() => setQ("")} aria-label="Limpar busca"><X className="w-4 h-4" /></button>
        )}
      </div>

      <div className="-mx-4 px-4 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_right,black_85%,transparent)]">
        {pills.filter((p) => !p.hidden).sort((a, b) => Number(!!b.value) - Number(!!a.value)).map(({ key, label, value, Icon }) => (
          <button key={key} onClick={() => (key === "lent" ? setFilter("lent", value ? null : "1") : setOpen(key))}
            className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border pl-3 pr-2.5 py-2 text-[13px] font-medium transition-colors ${value ? "border-gold/70 bg-gold/12 text-gold" : "border-rope bg-white/[.03] text-foreground/85"}`}>
            <Icon className="w-3.5 h-3.5" />
            <span className="max-w-[9.5rem] truncate">{value ?? label}</span>
            {value ? (
              <span role="button" tabIndex={0} aria-label={`Tirar filtro de ${label}`} className="-mr-0.5 p-0.5 rounded-full hover:bg-white/10"
                onClick={(e) => { e.stopPropagation(); setFilter(key, null); }}><X className="w-3.5 h-3.5" /></span>
            ) : key === "lent" ? null : (
              <ChevronDown className="w-3.5 h-3.5 opacity-70" />
            )}
          </button>
        ))}
        {active > 1 && (
          <button className="shrink-0 rounded-full px-3 py-2 text-[13px] text-mist underline underline-offset-4" onClick={clearAll}>Limpar tudo</button>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 pt-0.5">
        <p className="text-xs text-mist">{countLabel}</p>
        <button className="inline-flex items-center gap-1.5 text-xs text-foreground/85 py-1" onClick={() => setOpen("sort")}>
          <ArrowDownUp className="w-3.5 h-3.5 text-gold" /> {sort?.label ?? SORTS[0].label}
        </button>
      </div>

      <Sheet open={open === "location"} onClose={() => setOpen(null)} title="Filtrar por local">
        <div className="grid gap-2">
          <Option onPick={() => pick("location", "none")} selected={filters.location === "none"}><MapPin className="w-4 h-4 text-mist" /> Livros sem local</Option>
          {flat.map((l) => (
            <Option key={l.id} onPick={() => pick("location", String(l.id))} selected={filters.location === String(l.id)}>
              <span style={{ paddingLeft: l.depth * 14 }} className="flex items-center gap-2.5 min-w-0">
                <span className="text-base leading-none">{l.icon}</span>
                <span className="truncate">{l.name}</span>
              </span>
              <span className="ml-auto text-xs text-mist shrink-0">{l.total}</span>
            </Option>
          ))}
          {!flat.length && <p className="text-sm text-mist">Esta biblioteca ainda não tem estantes. Crie na aba Estantes.</p>}
        </div>
      </Sheet>

      <Sheet open={open === "status"} onClose={() => setOpen(null)} title="Filtrar por leitura">
        <div className="grid grid-cols-2 gap-2">
          {STATUSES.map((s) => (
            <Option key={s} onPick={() => pick("status", s)} selected={filters.status === s}>{STATUS_LABEL[s]}</Option>
          ))}
          <Option onPick={() => pick("status", "none")} selected={filters.status === "none"}>Sem status</Option>
        </div>
      </Sheet>

      <Sheet open={open === "author"} onClose={() => setOpen(null)} title="Filtrar por autor">
        <div className="space-y-2">
          {authors.length > 8 && <input className="input" placeholder="Procurar autor" value={authorQ} onChange={(e) => setAuthorQ(e.target.value)} />}
          <div className="grid gap-2">
            {shownAuthors.map((a) => (
              <Option key={a.author} onPick={() => pick("author", a.author)} selected={filters.author === a.author}>
                <span className="truncate">{a.author}</span>
                <span className="ml-auto text-xs text-mist shrink-0">{a.n}</span>
              </Option>
            ))}
          </div>
        </div>
      </Sheet>

      <Sheet open={open === "language"} onClose={() => setOpen(null)} title="Filtrar por idioma">
        <div className="grid gap-2">
          {languages.map((l) => (
            <Option key={l.language ?? "none"} onPick={() => pick("language", l.language ?? "none")} selected={filters.language === (l.language ?? "none")}>
              {langName(l.language)} <span className="ml-auto text-xs text-mist">{l.n}</span>
            </Option>
          ))}
        </div>
      </Sheet>

      <Sheet open={open === "sort"} onClose={() => setOpen(null)} title="Ordenar por">
        <div className="grid gap-2">
          {SORTS.map((s) => (
            <Option key={s.value} onPick={() => pick("sort", s.value)} selected={(filters.sort ?? "recent") === s.value}>{s.label}</Option>
          ))}
        </div>
      </Sheet>
    </section>
  );
}
