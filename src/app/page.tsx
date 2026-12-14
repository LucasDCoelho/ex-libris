"use client";
import { useEffect, useRef, useState } from "react";
import { api, authorsText, resizeImage, STATUS_LABEL, year, type Book, type Status } from "@/lib/client";
import { Cover } from "@/components/Cover";
import { LocationSelect } from "@/components/LocationSelect";
import { Stepper } from "@/components/Stepper";
import { Toast } from "@/components/Toast";
import { useLocations } from "@/components/useLocations";
import { useMe } from "@/components/Me";
import { AnimatePresence, motion } from "motion/react";
import { Barcode, Camera, Images, PenLine, RotateCw, Search, X as XIcon } from "lucide-react";
import ShinyText from "@/components/reactbits/ShinyText";
import ClickSpark from "@/components/reactbits/ClickSpark";

type Detection = { isbn: string | null; title: string; authors: string[]; publisher: string | null; seen: string; confidence: number };
type MatchResult = {
  detection: Detection;
  status: "found" | "choose" | "manual";
  book: Book | null;
  candidates: Book[];
  owned: { id: number; quantity: number; location_name: string | null }[];
};

/** Um livro esperando pra ser salvo. */
type Pending = {
  key: string;
  mode: "found" | "choose" | "manual";
  book: Book | null;
  candidates: Book[];
  draft: { title: string; authors: string; publisher: string; isbn: string };
  seen: string;
  quantity: number;
  status: Status | null;
  owned: MatchResult["owned"];
};

let seq = 0;
const toPending = (r: MatchResult): Pending => ({
  key: `p${++seq}`,
  mode: r.status,
  book: r.book,
  candidates: r.candidates,
  draft: {
    title: r.book?.title ?? r.detection.title ?? "",
    authors: r.book?.authors ?? r.detection.authors.join(", "),
    publisher: r.book?.publisher ?? r.detection.publisher ?? "",
    isbn: r.book?.isbn13 ?? r.detection.isbn ?? "",
  },
  seen: r.detection.seen,
  quantity: 1,
  status: null,
  owned: r.owned,
});

/** Uma foto na fila de leitura. Fica guardada até dar certo (ou você descartar). */
type Job = { id: number; blob: Blob; preview: string; status: "fila" | "lendo" | "esperando" | "erro"; attempts: number; message?: string; retryAt?: number };

const RETRY_DELAYS = [3000, 6000, 12000, 20000, 30000];

// Leitor de código de barras do próprio navegador (Chrome no Android). Lê o ISBN sem gastar Gemini.
type Detector = { detect: (img: ImageBitmapSource) => Promise<{ rawValue: string }[]> };
function barcodeDetector(): Detector | null {
  const BD = (globalThis as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
  try {
    return BD ? new BD({ formats: ["ean_13"] }) : null;
  } catch {
    return null;
  }
}

export default function ScanPage() {
  const { flat } = useLocations();
  const { me } = useMe();
  const wsId = me?.current.id ?? null;
  const locKey = `el.location.${wsId}`;
  const [locationId, setLocationId] = useState<number | null>(null);
  const [slot, setSlot] = useState("");
  const [pending, setPending] = useState<Pending[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const camRef = useRef<HTMLInputElement>(null);
  const galRef = useRef<HTMLInputElement>(null);
  const working = useRef(false);

  // O último local usado é lembrado separadamente pra cada biblioteca
  useEffect(() => {
    if (wsId == null) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lê o último local usado nesta biblioteca
    setLocationId(Number(localStorage.getItem(`el.location.${wsId}`)) || null);
  }, [wsId]);
  function chooseLocation(id: number | null) {
    setLocationId(id);
    if (wsId == null) return;
    if (id == null) localStorage.removeItem(locKey);
    else localStorage.setItem(locKey, String(id));
  }

  const selectedLoc = flat.find((l) => l.id === locationId);
  const patchJob = (id: number, patch: Partial<Job>) => setJobs((js) => js.map((j) => (j.id === id ? { ...j, ...patch } : j)));
  const dropJob = (id: number) =>
    setJobs((js) => {
      const j = js.find((x) => x.id === id);
      if (j) URL.revokeObjectURL(j.preview);
      return js.filter((x) => x.id !== id);
    });
  const addResults = (rs: MatchResult[]) => setPending((p) => [...rs.map(toPending), ...p]);

  // Processa a fila: uma foto por vez; se o Gemini estiver ocupado, espera e tenta de novo sozinho.
  useEffect(() => {
    if (working.current) return;
    const t = Date.now();
    const next = jobs.find((j) => j.status === "fila" || (j.status === "esperando" && (j.retryAt ?? 0) <= t));
    if (!next) {
      const waiting = jobs.filter((j) => j.status === "esperando");
      if (!waiting.length) return;
      const wake = Math.max(200, Math.min(...waiting.map((j) => j.retryAt ?? t)) - t);
      const timer = setTimeout(() => setNow(Date.now()), wake);
      return () => clearTimeout(timer);
    }
    working.current = true;
    (async () => {
      await Promise.resolve();
      patchJob(next.id, { status: "lendo", message: undefined });
      try {
        const fd = new FormData();
        fd.append("image", next.blob, "livro.jpg");
        const res = await fetch("/api/scan", { method: "POST", body: fd });
        if (res.status === 401) {
          window.location.href = "/login";
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          const results = (data.results ?? []) as MatchResult[];
          if (!results.length) patchJob(next.id, { status: "erro", message: "Não achei livro nessa foto. Tente com mais luz, com a capa ou o código de barras inteiro." });
          else {
            addResults(results);
            dropJob(next.id);
          }
        } else if ([429, 502, 503, 504].includes(res.status) || data.busy) {
          const attempts = next.attempts + 1;
          if (attempts > RETRY_DELAYS.length) patchJob(next.id, { status: "erro", attempts, message: "O Gemini continua ocupado. Toque em tentar de novo daqui a pouco." });
          else patchJob(next.id, { status: "esperando", attempts, retryAt: Date.now() + RETRY_DELAYS[attempts - 1], message: "Gemini ocupado, tentando de novo…" });
        } else {
          patchJob(next.id, { status: "erro", message: data.error ?? `Erro ${res.status}` });
        }
      } catch {
        const attempts = next.attempts + 1;
        patchJob(next.id, { status: "esperando", attempts, retryAt: Date.now() + RETRY_DELAYS[Math.min(attempts, RETRY_DELAYS.length) - 1], message: "Sem conexão, tentando de novo…" });
      } finally {
        working.current = false;
        setNow(Date.now());
      }
    })();
  }, [jobs, now]);

  useEffect(() => {
    if (!jobs.some((j) => j.status === "esperando")) return;
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, [jobs]);

  async function lookupIsbn(isbn: string) {
    const d = await api<{ result: MatchResult }>(`/api/lookup?isbn=${isbn}`);
    addResults([d.result]);
  }

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const detector = barcodeDetector();
    for (const file of Array.from(files)) {
      try {
        // 1) Código de barras de ISBN na foto? Busca direto, sem Gemini.
        if (detector) {
          const bmp = await createImageBitmap(file);
          const codes = await detector.detect(bmp).catch(() => []);
          bmp.close();
          const isbns = [...new Set(codes.map((c) => c.rawValue).filter((v) => /^97[89]\d{10}$/.test(v)))];
          if (isbns.length) {
            for (const isbn of isbns) await lookupIsbn(isbn);
            continue;
          }
        }
        // 2) Capa, lombadas ou ficha: vai pra fila do Gemini
        const blob = await resizeImage(file, 2400);
        setJobs((js) => [...js, { id: ++seq, blob, preview: URL.createObjectURL(blob), status: "fila", attempts: 0 }]);
      } catch (e) {
        setError((e as Error).message);
      }
    }
  }

  const update = (key: string, patch: Partial<Pending>) => setPending((p) => p.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const ready = pending.filter((p) => (p.mode === "found" && p.book) || (p.mode === "manual" && p.draft.title.trim()));

  async function save() {
    const items = ready.map((p) => ({
      book: p.mode === "manual"
        ? { id: `man:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, title: p.draft.title, authors: p.draft.authors, publisher: p.draft.publisher, isbn13: p.draft.isbn, source: "manual" }
        : p.book,
      quantity: p.quantity,
      status: p.status,
      location_id: flat.some((l) => l.id === locationId) ? locationId : null,
      slot: slot.trim() || null,
    }));
    try {
      await api("/api/collection", { method: "POST", json: items });
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    const total = items.reduce((s, i) => s + i.quantity, 0);
    const saved = new Set(ready.map((p) => p.key));
    setPending((p) => p.filter((x) => !saved.has(x.key)));
    setToast(`📚 ${total} livro${total > 1 ? "s" : ""} guardado${total > 1 ? "s" : ""}${selectedLoc ? " em " + selectedLoc.name : ""}${me && !me.current.mine ? ` (biblioteca de ${me.current.owner_name})` : ""}`);
  }

  const totalReady = ready.reduce((s, p) => s + p.quantity, 0);

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-[30px] leading-tight">Escanear</h1>
        <p className="text-sm text-mist mt-1">Fotografe a capa, o código de barras do verso ou uma prateleira inteira de lombadas.</p>
      </header>

      <section className="panel p-4 space-y-2.5">
        <label className="text-xs text-mist">Guardando em</label>
        <LocationSelect flat={flat} value={flat.some((l) => l.id === locationId) ? locationId : null} onChange={chooseLocation} noneLabel="Sem local (separar depois)" />
        {selectedLoc && (selectedLoc.has_slots || slot) && (
          <input className="input" placeholder={`Posição (ex.: ${selectedLoc.slot_hint || "prateleira 3"}), opcional`} value={slot} onChange={(e) => setSlot(e.target.value)} />
        )}
        {flat.length === 0 && (
          <a href="/locais" className="block text-xs text-gold underline underline-offset-4">Você ainda não tem estantes nesta biblioteca. Montar agora</a>
        )}
      </section>

      <div className="grid grid-cols-2 gap-2">
        <button className="btn-primary py-5 text-base rounded-[18px]" onClick={() => camRef.current?.click()}><Camera className="w-5 h-5" /> Tirar foto</button>
        <button className="btn-ghost py-5 text-base rounded-[18px]" onClick={() => galRef.current?.click()}><Images className="w-5 h-5" /> Galeria</button>
        <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }} />
        <input ref={galRef} type="file" accept="image/*" multiple hidden onChange={(e) => { handleFiles(e.target.files); e.target.value = ""; }} />
      </div>

      <SearchBox onResult={(r) => addResults([r])} />

      {error && <div className="rounded-xl bg-red-500/10 border border-red-500/30 text-danger text-sm p-3">{error}</div>}

      {jobs.length > 0 && (
        <div className="space-y-2">
          <AnimatePresence initial={false}>
            {jobs.map((j) => (
              <motion.div layout key={j.id} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40 }}
                className={`flex items-center gap-3 rounded-2xl border p-2.5 text-sm ${j.status === "erro" ? "border-danger/40 bg-danger/10" : "border-gold/30 bg-gold/[.07]"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={j.preview} alt="" className="w-10 h-14 object-cover rounded" />
                <p className={`flex-1 min-w-0 ${j.status === "erro" ? "text-danger" : "text-gold"}`}>
                  {j.status === "fila" && "Na fila…"}
                  {j.status === "lendo" && <ShinyText text="Lendo os livros…" color="var(--accent)" shineColor="#ffffff" speed={1.6} />}
                  {j.status === "esperando" && `${j.message ?? "Tentando de novo"} (${Math.max(0, Math.ceil(((j.retryAt ?? now) - now) / 1000))}s)`}
                  {j.status === "erro" && j.message}
                </p>
                {(j.status === "erro" || j.status === "esperando") && (
                  <button className="chip" onClick={() => patchJob(j.id, { status: "fila", attempts: j.status === "erro" ? 0 : j.attempts, retryAt: undefined })}><RotateCw className="w-3.5 h-3.5" /> Tentar agora</button>
                )}
                {j.status !== "lendo" && <button className="text-mist p-1" onClick={() => dropJob(j.id)} aria-label="Descartar foto"><XIcon className="w-4 h-4" /></button>}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      <div className="space-y-3">
        <AnimatePresence initial={false}>
          {pending.map((p) => (
            <motion.div key={p.key} layout initial={{ opacity: 0, scale: 0.97, y: -10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, x: -60, transition: { duration: 0.2 } }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}>
              <PendingBook p={p} onChange={(patch) => update(p.key, patch)} onRemove={() => setPending((x) => x.filter((y) => y.key !== p.key))} />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {pending.length === 0 && jobs.length === 0 && (
        <ul className="text-sm text-mist space-y-2 pt-1">
          <li className="flex gap-2.5"><Barcode className="w-4 h-4 mt-0.5 shrink-0 text-gilt" /> O código de barras do verso acha a edição exata.</li>
          <li className="flex gap-2.5"><Camera className="w-4 h-4 mt-0.5 shrink-0 text-gilt" /> Uma foto da prateleira lê várias lombadas de uma vez.</li>
          <li className="flex gap-2.5"><RotateCw className="w-4 h-4 mt-0.5 shrink-0 text-gilt" /> Pode tirar uma foto atrás da outra: elas entram numa fila.</li>
        </ul>
      )}

      {totalReady > 0 && <div className="h-20" aria-hidden />}
      {totalReady > 0 && (
        <div className="fixed bottom-16 inset-x-0 z-20 px-4 pb-[env(safe-area-inset-bottom)]">
          <div className="max-w-2xl mx-auto">
            <ClickSpark sparkColor="#f1e7d6" sparkCount={10} sparkRadius={26} duration={500}>
              <button className="btn-primary w-full py-4 text-base rounded-[18px] shadow-[0_18px_40px_-16px_var(--accent)]" onClick={save}>
                Guardar {totalReady} livro{totalReady > 1 ? "s" : ""} {selectedLoc ? `em ${selectedLoc.name}` : "sem local"}
              </button>
            </ClickSpark>
          </div>
        </div>
      )}
      <Toast msg={toast} onDone={() => setToast(null)} />
    </div>
  );
}

const SEEN: Record<string, string> = { capa: "lido da capa", lombada: "lido da lombada", verso: "lido do verso", ficha: "lido da ficha" };

function PendingBook({ p, onChange, onRemove }: { p: Pending; onChange: (patch: Partial<Pending>) => void; onRemove: () => void }) {
  const b = p.book;

  if (p.mode === "choose") {
    return (
      <article className="panel p-3.5 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs text-mist">{SEEN[p.seen] ?? "Encontrei algumas opções"}</p>
            <h3 className="font-display text-lg leading-tight">Qual destes é o seu{p.draft.title ? ` “${p.draft.title}”` : ""}?</h3>
          </div>
          <button className="text-mist/80 text-xl leading-none px-1" onClick={onRemove} aria-label="Remover">×</button>
        </div>
        <div className="divide-y divide-white/5">
          {p.candidates.map((c) => (
            <button key={c.id} className="w-full flex items-center gap-3 py-2 text-left" onClick={() => onChange({ mode: "found", book: c, candidates: p.candidates.filter((x) => x.id !== c.id) })}>
              <Cover src={c.cover_url} title={c.title} className="w-11 shrink-0" size="sm" />
              <span className="min-w-0">
                <span className="block text-sm font-medium leading-snug line-clamp-2">{c.title}</span>
                <span className="block text-xs text-mist truncate">{[authorsText(c.authors), c.publisher, year(c.published)].filter(Boolean).join(" · ")}</span>
              </span>
            </button>
          ))}
        </div>
        <button className="text-sm text-mist flex items-center gap-1.5" onClick={() => onChange({ mode: "manual" })}><PenLine className="w-4 h-4" /> Nenhum desses: cadastrar à mão</button>
      </article>
    );
  }

  if (p.mode === "manual") {
    const set = (k: keyof Pending["draft"]) => (e: React.ChangeEvent<HTMLInputElement>) => onChange({ draft: { ...p.draft, [k]: e.target.value } });
    return (
      <article className="panel p-3.5 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-lg leading-tight">Cadastrar à mão</h3>
            <p className="text-xs text-mist">Não achei esse livro nas bases. Confira o que foi lido.</p>
          </div>
          <button className="text-mist/80 text-xl leading-none px-1" onClick={onRemove} aria-label="Remover">×</button>
        </div>
        <input className="input" placeholder="Título" value={p.draft.title} onChange={set("title")} />
        <input className="input" placeholder="Autor(es)" value={p.draft.authors} onChange={set("authors")} />
        <div className="grid grid-cols-2 gap-2">
          <input className="input" placeholder="Editora" value={p.draft.publisher} onChange={set("publisher")} />
          <input className="input font-mono" inputMode="numeric" placeholder="ISBN (opcional)" value={p.draft.isbn} onChange={set("isbn")} />
        </div>
        <Footer p={p} onChange={onChange} />
      </article>
    );
  }

  return (
    <article className="panel p-3.5">
      <div className="flex gap-3">
        <Cover src={b?.cover_url} title={b?.title ?? ""} authors={b?.authors} className="w-[76px] shrink-0 self-start" size="sm" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-display text-[17px] font-semibold leading-snug line-clamp-2">{b?.title}</h3>
              {b?.subtitle && <p className="text-xs text-foreground/70 line-clamp-1">{b.subtitle}</p>}
              <p className="text-sm text-foreground/85 truncate">{authorsText(b?.authors) || "Autor desconhecido"}</p>
              <p className="text-xs text-mist truncate">{[b?.publisher, year(b?.published), b?.isbn13].filter(Boolean).join(" · ")}</p>
            </div>
            <button className="text-mist/80 text-xl leading-none px-1" onClick={onRemove} aria-label="Remover">×</button>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px] pt-0.5">
            {SEEN[p.seen] && <span className="chip py-1">{SEEN[p.seen]}</span>}
            {p.owned.length > 0 && (
              <span className="chip py-1 border-gilt/50 text-gilt">você já tem{p.owned[0].location_name ? ` em ${p.owned[0].location_name}` : ""}</span>
            )}
          </div>
        </div>
      </div>
      {p.candidates.length > 0 && (
        <div className="mt-3">
          <p className="text-[11px] text-mist mb-1">Outra edição? Toque na certa</p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {p.candidates.map((c) => (
              <button key={c.id} className="shrink-0 w-14 opacity-75" onClick={() => onChange({ book: c, candidates: [...p.candidates.filter((x) => x.id !== c.id), ...(b ? [b] : [])] })}>
                <Cover src={c.cover_url} title={c.title} size="sm" className="w-full" />
                <span className="block text-[9px] mt-0.5 truncate">{[c.publisher, year(c.published)].filter(Boolean).join(" ") || "edição"}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <Footer p={p} onChange={onChange} />
    </article>
  );
}

/** Quantidade e status de leitura, iguais nos modos "achado" e "à mão". */
function Footer({ p, onChange }: { p: Pending; onChange: (patch: Partial<Pending>) => void }) {
  return (
    <div className="flex items-center justify-between gap-2 pt-3">
      <div className="flex gap-1 overflow-x-auto">
        {(["quero", "lendo", "lido"] as Status[]).map((s) => (
          <button key={s} className={`${p.status === s ? "chip-on" : "chip"} py-1.5 px-2.5`} onClick={() => onChange({ status: p.status === s ? null : s })}>{STATUS_LABEL[s]}</button>
        ))}
      </div>
      <Stepper value={p.quantity} onChange={(n) => onChange({ quantity: n })} />
    </div>
  );
}

function SearchBox({ onResult }: { onResult: (r: MatchResult) => void }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const d = await api<{ result: MatchResult }>(`/api/lookup?q=${encodeURIComponent(q.trim())}`);
      onResult(d.result);
      setQ("");
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-1.5">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-mist" />
          <input className="input pl-10" placeholder="ISBN ou título do livro" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
        </div>
        <button className="btn-ghost px-4" disabled={busy || !q.trim()}>{busy ? "…" : "Buscar"}</button>
      </div>
      {msg && <p className="text-xs text-danger">{msg}</p>}
    </form>
  );
}
