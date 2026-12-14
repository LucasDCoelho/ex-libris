"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Expand, Handshake, MapPin, Star, Trash2, Undo2, UserRound } from "lucide-react";
import { api, langName, STATUS_LABEL, STATUSES, year, type Status } from "@/lib/client";
import { Cover, coverSrc } from "@/components/Cover";
import { CoverViewer } from "@/components/CoverViewer";
import { LocationSelect } from "@/components/LocationSelect";
import { Stepper } from "@/components/Stepper";
import { Toast } from "@/components/Toast";
import { useLocations } from "@/components/useLocations";
import ClickSpark from "@/components/reactbits/ClickSpark";

const HoloCard = dynamic(() => import("@/components/reactbits/HoloCard"), { ssr: false });

type Detail = {
  item: {
    id: number; book_id: string; quantity: number; location_id: number | null; slot: string | null; condition: string | null; notes: string | null;
    status: Status | null; rating: number | null; started_at: string | null; finished_at: string | null; lent_to: string | null; lent_at: string | null;
    created_at: string; added_by: number | null; added_by_name: string | null; location_name: string | null; has_slots: boolean | null; slot_hint: string | null;
    title: string; subtitle: string | null; authors: string | null; publisher: string | null; published: string | null; pages: number | null;
    language: string | null; categories: string | null; description: string | null; cover_url: string | null; isbn13: string | null; isbn10: string | null;
  };
  elsewhere: { id: number; quantity: number; slot: string | null; location_name: string | null; icon: string }[];
  can_edit: boolean;
};
const FIELDS = ["quantity", "location_id", "slot", "condition", "notes", "status", "rating", "started_at", "finished_at"] as const;
type Form = Pick<Detail["item"], (typeof FIELDS)[number]>;

const today = () => new Date().toISOString().slice(0, 10);
const br = (d: string | null) => (d ? d.split("-").reverse().join("/") : "");

export default function BookPage({ params }: PageProps<"/livros/[id]">) {
  const { id } = use(params);
  const router = useRouter();
  const { flat } = useLocations();
  const [data, setData] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [viewer, setViewer] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [lendTo, setLendTo] = useState("");
  const [moreText, setMoreText] = useState(false);

  const load = useCallback(
    () =>
      api<Detail>(`/api/collection/${id}`)
        .then((d) => {
          setData(d);
          const it = d.item;
          setForm(Object.fromEntries(FIELDS.map((k) => [k, it[k]])) as Form);
        })
        .catch((e) => setErr(e.message)),
    [id],
  );
  useEffect(() => {
    load();
  }, [load]);

  const it = data?.item;
  const dirty = !!it && !!form && FIELDS.some((k) => (form[k] ?? null) !== (it[k] ?? null));
  const back = () => (window.history.length > 1 ? router.back() : router.push("/livros"));

  if (err) return <div className="py-16 text-center space-y-4"><p className="text-danger">{err}</p><Link className="btn-ghost" href="/livros">Voltar pros livros</Link></div>;
  if (!data || !it || !form) return <p className="py-16 text-center text-mist animate-pulse">Abrindo o livro…</p>;

  const image = coverSrc(it.cover_url);
  const selectedLoc = flat.find((l) => l.id === form.location_id);
  const set = (patch: Partial<Form>) => setForm({ ...form, ...patch });
  const authors = (it.authors ?? "").split(",").map((a) => a.trim()).filter(Boolean);

  function setStatus(s: Status) {
    const next = form!.status === s ? null : s;
    set({
      status: next,
      started_at: next === "lendo" && !form!.started_at ? today() : form!.started_at,
      finished_at: next === "lido" && !form!.finished_at ? today() : form!.finished_at,
    });
  }

  async function save() {
    setSaving(true);
    try {
      const r = await api<{ deleted?: boolean }>(`/api/collection/${id}`, { method: "PATCH", json: form });
      if (r.deleted) return router.replace("/livros");
      setToast("Alterações salvas");
      await load();
    } catch (e) {
      setToast((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  async function lend(to: string | null) {
    try {
      await api(`/api/collection/${id}`, { method: "PATCH", json: { lent_to: to, lent_at: to ? today() : null } });
      setToast(to ? `Emprestado para ${to}` : "Marcado como devolvido");
      setLendTo("");
      await load();
    } catch (e) {
      setToast((e as Error).message);
    }
  }
  async function remove() {
    if (!confirm(`Remover “${it!.title}” da biblioteca?`)) return;
    await api(`/api/collection/${id}`, { method: "DELETE" });
    router.replace("/livros");
  }

  const facts: [string, string | number | null][] = [
    ["Editora", it.publisher],
    ["Publicado", it.published ? (it.published.length > 4 ? br(it.published.slice(0, 10)) : it.published) : null],
    ["Páginas", it.pages],
    ["Idioma", it.language ? langName(it.language) : null],
    ["ISBN", it.isbn13],
  ];
  const shownFacts = facts.filter(([, v]) => v != null && v !== "");

  return (
    <div className="space-y-6 pb-24">
      <header className="flex items-center gap-2 -mt-1">
        <button onClick={back} className="p-2 -ml-2 rounded-full text-foreground/85" aria-label="Voltar"><ArrowLeft className="w-5 h-5" /></button>
        <p className="text-sm text-mist truncate">{it.location_name ? `${it.location_name}${it.slot ? ` · ${it.slot}` : ""}` : "Sem local"}</p>
      </header>

      {/* Capa grande: toque pra ver em tela cheia */}
      <section className="flex flex-col items-center gap-4">
        {image ? (
          <button className="relative" onClick={() => setViewer(true)} aria-label="Ver a capa em tela cheia">
            <HoloCard key={it.cover_url} image={image} width={196} radius={5} preset="sheen" intensity={0.4} edgeSparkle={0} tiltMax={12} shadow />
            <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-black/60 backdrop-blur px-2.5 py-1 text-[11px] text-white/90"><Expand className="w-3 h-3" /> Ampliar</span>
          </button>
        ) : (
          <Cover src={null} title={it.title} authors={it.authors} size="lg" className="w-[196px] shadow-[0_24px_40px_-18px_rgba(0,0,0,.8)]" />
        )}
        <div className="text-center space-y-1 max-w-md">
          <h1 className="text-[26px] leading-[1.15] font-semibold">{it.title}</h1>
          {it.subtitle && <p className="text-sm text-foreground/75">{it.subtitle}</p>}
          <p className="text-[15px] text-gilt pt-0.5">
            {authors.length ? authors.map((a, i) => (
              <span key={a}>{i > 0 && (i === authors.length - 1 ? " e " : ", ")}<Link href={`/livros?author=${encodeURIComponent(a)}`} className="underline-offset-4 hover:underline">{a}</Link></span>
            )) : <span className="text-mist">Autor desconhecido</span>}
          </p>
        </div>
      </section>

      {/* Leitura */}
      <section className="panel p-4 space-y-3.5">
        <h2 className="text-lg">Leitura</h2>
        <div className="grid grid-cols-4 gap-1.5">
          {STATUSES.map((s) => (
            <button key={s} disabled={!data.can_edit} onClick={() => setStatus(s)}
              className={`rounded-xl border px-1 py-2.5 text-[12.5px] font-medium ${form.status === s ? "border-gold/70 bg-gold/15 text-gold" : "border-rope bg-white/[.03] text-foreground/80"}`}>
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm text-mist">Sua nota</span>
          <div className="flex gap-0.5" role="radiogroup" aria-label="Nota">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} disabled={!data.can_edit} role="radio" aria-checked={form.rating === n} aria-label={`${n} estrela${n > 1 ? "s" : ""}`}
                className="p-1" onClick={() => set({ rating: form.rating === n ? null : n })}>
                <Star className={`w-6 h-6 ${form.rating && n <= form.rating ? "text-gilt fill-current" : "text-rope"}`} />
              </button>
            ))}
          </div>
        </div>
        {(form.status === "lendo" || form.status === "lido" || form.started_at || form.finished_at) && (
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-mist space-y-1">Comecei em
              <input type="date" className="input" value={form.started_at ?? ""} disabled={!data.can_edit} onChange={(e) => set({ started_at: e.target.value || null })} />
            </label>
            <label className="text-xs text-mist space-y-1">Terminei em
              <input type="date" className="input" value={form.finished_at ?? ""} disabled={!data.can_edit} onChange={(e) => set({ finished_at: e.target.value || null })} />
            </label>
          </div>
        )}
      </section>

      {/* Onde está */}
      <section className="panel p-4 space-y-3.5">
        <h2 className="text-lg">Na sua estante</h2>
        <div className="flex items-center justify-between">
          <span className="text-sm text-mist">Exemplares</span>
          <Stepper value={form.quantity} min={0} onChange={(n) => set({ quantity: n })} />
        </div>
        {form.quantity === 0 && <p className="text-xs text-danger -mt-2">Ao salvar, o livro sai da biblioteca.</p>}
        <label className="block space-y-1.5">
          <span className="text-sm text-mist flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" /> Local</span>
          <LocationSelect flat={flat} value={form.location_id} onChange={(v) => set({ location_id: v })} />
        </label>
        {(selectedLoc?.has_slots || form.slot) && (
          <input className="input" placeholder={`Posição (ex.: ${selectedLoc?.slot_hint || "prateleira 3"})`} value={form.slot ?? ""} onChange={(e) => set({ slot: e.target.value || null })} />
        )}
        <input className="input" placeholder="Estado (ex.: novo, capa amassada, autografado)" value={form.condition ?? ""} onChange={(e) => set({ condition: e.target.value || null })} />
        <textarea className="input min-h-20 resize-y" placeholder="Notas" value={form.notes ?? ""} onChange={(e) => set({ notes: e.target.value || null })} />
        {it.added_by_name && (
          <p className="text-xs text-mist flex items-center gap-1.5"><UserRound className="w-3.5 h-3.5" /> Adicionado por {it.added_by_name} em {new Date(it.created_at).toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" })}</p>
        )}
        {!data.can_edit && <p className="text-xs text-amber-300">Como ajudante, você só pode mexer nos livros que você mesmo adicionou.</p>}
      </section>

      {/* Empréstimo */}
      <section className="panel p-4 space-y-3">
        <h2 className="text-lg flex items-center gap-2"><Handshake className="w-4 h-4 text-gold" /> Empréstimo</h2>
        {it.lent_to ? (
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm">Está com <b>{it.lent_to}</b>{it.lent_at ? ` desde ${br(it.lent_at)}` : ""}.</p>
            <button className="btn-ghost py-2 shrink-0" disabled={!data.can_edit} onClick={() => lend(null)}><Undo2 className="w-4 h-4" /> Devolvido</button>
          </div>
        ) : (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (lendTo.trim()) lend(lendTo.trim()); }}>
            <input className="input" placeholder="Emprestar para…" value={lendTo} disabled={!data.can_edit} onChange={(e) => setLendTo(e.target.value)} />
            <button className="btn-ghost shrink-0" disabled={!lendTo.trim() || !data.can_edit}>Emprestar</button>
          </form>
        )}
      </section>

      {data.elsewhere.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg">Você também tem em</h2>
          {data.elsewhere.map((e) => (
            <Link key={e.id} href={`/livros/${e.id}`} className="panel px-4 py-3 flex items-center gap-3 text-sm">
              <span>{e.icon}</span>
              <span className="flex-1 truncate">{e.location_name ?? "Sem local"}{e.slot ? ` · ${e.slot}` : ""}</span>
              <span className="font-semibold">×{e.quantity}</span>
            </Link>
          ))}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg">Sobre o livro</h2>
        {shownFacts.length > 0 && (
          <dl className="grid grid-cols-2 gap-2">
            {shownFacts.map(([k, v]) => (
              <div key={k} className={`panel px-3.5 py-2.5 ${k === "ISBN" || k === "Editora" ? "col-span-2" : ""}`}>
                <dt className="text-[11px] text-mist">{k}</dt>
                <dd className={`text-[15px] font-medium truncate ${k === "ISBN" ? "font-mono tracking-wide" : ""}`}>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {it.categories && <p className="text-sm text-mist">Assuntos: <span className="text-foreground/85">{it.categories}</span></p>}
        {it.description && (
          <div className="text-sm leading-relaxed text-foreground/85">
            <p className={moreText ? "" : "line-clamp-5"}>{it.description}</p>
            {it.description.length > 280 && (
              <button className="text-gold text-xs mt-1" onClick={() => setMoreText(!moreText)}>{moreText ? "Mostrar menos" : "Ler mais"}</button>
            )}
          </div>
        )}
        {!it.description && !shownFacts.length && <p className="text-sm text-mist">Sem mais informações nas bases de livros.</p>}
        <p className="text-[11px] text-mist/70">{[it.publisher, year(it.published)].filter(Boolean).join(" · ")} {it.isbn13 ? "" : "· sem ISBN"}</p>
      </section>

      {data.can_edit && (
        <button className="w-full flex items-center justify-center gap-2 text-danger text-sm py-3" onClick={remove}>
          <Trash2 className="w-4 h-4" /> Remover da biblioteca
        </button>
      )}

      {dirty && (
        <div className="fixed bottom-16 inset-x-0 z-20 px-4 pb-[env(safe-area-inset-bottom)]">
          <div className="max-w-2xl mx-auto">
            <ClickSpark sparkColor="#f1e7d6" sparkCount={10} sparkRadius={26} duration={500}>
              <button className="btn-primary w-full py-4 text-base rounded-[18px] shadow-[0_18px_40px_-16px_var(--accent)]" disabled={saving} onClick={save}>
                {saving ? "Salvando…" : "Salvar alterações"}
              </button>
            </ClickSpark>
          </div>
        </div>
      )}

      {image && <CoverViewer open={viewer} onClose={() => setViewer(false)} image={image} alt={it.title} />}
      <Toast msg={toast} onDone={() => setToast(null)} />
    </div>
  );
}
