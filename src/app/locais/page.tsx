"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, type LocNode, type LocType } from "@/lib/client";
import { LocationSelect } from "@/components/LocationSelect";
import { Sheet } from "@/components/Sheet";
import { StoragePicker } from "@/components/StoragePicker";
import { Toast } from "@/components/Toast";
import { TypesManager } from "@/components/TypesManager";
import { useLocations } from "@/components/useLocations";
import { useMe } from "@/components/Me";
import { Layers, Star, Tags, Plus } from "lucide-react";

type Form = { id?: number; name: string; type_id: number | null; parent_id: number | null; notes: string; capacity: string };

export default function LocationsPage() {
  const { roots, flat, loaded, reload } = useLocations();
  const { me } = useMe();
  const canManage = !!me?.permissions.manage_locations;
  const [types, setTypes] = useState<LocType[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const [sheet, setSheet] = useState<null | "apply" | "types" | "preset">(null);
  const [presetName, setPresetName] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [startEmpty, setStartEmpty] = useState(false);

  const loadTypes = useCallback(() => api<{ types: LocType[] }>("/api/location-types").then((d) => setTypes(d.types)).catch(() => {}), []);
  useEffect(() => {
    loadTypes();
  }, [loadTypes]);

  const typeById = (id: number | null) => types.find((t) => t.id === id);
  const defaultType = (parent?: LocNode) => {
    const key = parent ? (parent.kind === "estante" ? "prateleira" : "outro") : "estante";
    return types.find((t) => t.key === key)?.id ?? types[0]?.id ?? null;
  };

  async function save() {
    if (!form?.name.trim()) return;
    const body = { name: form.name, type_id: form.type_id, parent_id: form.parent_id, notes: form.notes || null, capacity: form.capacity ? Number(form.capacity) : null };
    try {
      if (form.id) await api(`/api/locations/${form.id}`, { method: "PATCH", json: body });
      else await api("/api/locations", { method: "POST", json: body });
      if (form.parent_id) setOpen((o) => ({ ...o, [form.parent_id!]: true }));
      setForm(null);
      reload();
    } catch (e) {
      alert((e as Error).message);
    }
  }
  async function remove(id: number) {
    if (!confirm("Apagar este local? Os livros e sublocais dele vão para o local de cima.")) return;
    await api(`/api/locations/${id}`, { method: "DELETE" });
    setForm(null);
    reload();
  }
  async function savePreset() {
    try {
      const r = await api<{ size: number }>("/api/storage/presets", { method: "POST", json: { name: presetName } });
      setSheet(null);
      setPresetName("");
      setToast(`⭐ Preset salvo (${r.size} locais). Use em outra biblioteca pela opção "Aplicar preset ou modelo".`);
    } catch (e) {
      alert((e as Error).message);
    }
  }
  const applied = (msg: string) => {
    setSheet(null);
    setToast(msg);
    reload();
    loadTypes();
  };

  const Node = ({ n }: { n: LocNode }) => {
    const isOpen = open[n.id] ?? n.depth === 0;
    const pct = n.capacity ? Math.min(100, (n.direct_count / n.capacity) * 100) : 0;
    return (
      <li>
        <div className="flex items-center gap-2 rounded-2xl border border-rope bg-white/[.025] px-3 py-2.5" style={{ marginLeft: n.depth * 16 }}>
          <button className="w-5 text-mist" onClick={() => setOpen({ ...open, [n.id]: !isOpen })} disabled={!n.children.length}>
            {n.children.length ? (isOpen ? "▾" : "▸") : ""}
          </button>
          <Link href={`/livros?location=${n.id}`} className="flex-1 min-w-0">
            <p className="truncate font-medium">{n.icon} {n.name}</p>
            <p className="text-[11px] text-mist truncate">
              {n.type_name ?? "Outro"} · {n.total} livro{n.total !== 1 ? "s" : ""}
              {n.capacity ? ` · ${n.direct_count}/${n.capacity}` : ""}
              {n.children.length ? ` · ${n.direct_count} soltas aqui` : ""}
              {n.notes ? ` · ${n.notes}` : ""}
            </p>
            {n.capacity ? (
              <div className="h-1 mt-1 rounded bg-white/10 overflow-hidden">
                <div className={`h-full ${pct >= 100 ? "bg-red-400" : pct >= 85 ? "bg-amber-400" : "bg-gold"}`} style={{ width: `${pct}%` }} />
              </div>
            ) : null}
          </Link>
          <button className="chip" onClick={() => setForm({ name: "", type_id: defaultType(n), parent_id: n.id, notes: "", capacity: "" })}>+ dentro</button>
          {canManage && (
            <button className="text-mist px-1" onClick={() => setForm({ id: n.id, name: n.name, type_id: n.type_id, parent_id: n.parent_id, notes: n.notes ?? "", capacity: n.own_capacity ? String(n.own_capacity) : "" })}>✎</button>
          )}
        </div>
        {isOpen && n.children.length > 0 && <ul className="mt-2 space-y-2">{n.children.map((c) => <Node key={c.id} n={c} />)}</ul>}
      </li>
    );
  };

  const empty = loaded && flat.length === 0;
  const selType = form ? typeById(form.type_id) : undefined;
  const newRoot = () => setForm({ name: "", type_id: defaultType(), parent_id: null, notes: "", capacity: "" });

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-[28px] leading-tight">Estantes</h1>
        {(!empty || startEmpty) && <button className="btn-primary px-3 py-2 text-xs" onClick={newRoot}><Plus className="w-4 h-4" /> Novo local</button>}
      </header>

      {empty && !startEmpty ? (
        <section className="space-y-3">
          <div className="panel border-gold/30 bg-gold/[.05] p-4">
            <p className="font-display text-lg">Vamos montar as suas estantes</p>
            <p className="text-sm text-foreground/80 mt-1">Onde ficam os livros desta biblioteca? Escolha um ponto de partida. Depois dá pra renomear, mudar e criar o que quiser.</p>
          </div>
          {canManage ? (
            <StoragePicker onApplied={applied} onEmpty={() => setStartEmpty(true)} />
          ) : (
            <p className="text-sm text-mist">O dono desta biblioteca ainda não montou as estantes. Você pode criar um local: <button className="underline" onClick={newRoot}>+ Novo local</button></p>
          )}
        </section>
      ) : (
        <>
          <p className="text-xs text-mist">Toque num local pra ver os livros dele. Locais podem ficar um dentro do outro (ex.: Estante › Prateleira 2).</p>
          {empty && <p className="text-sm text-mist">Nenhum local ainda. Toque em <b>+ Novo local</b>.</p>}
          <ul className="space-y-2">{roots.map((r) => <Node key={r.id} n={r} />)}</ul>
          <Link href="/livros?location=none" className="block text-sm text-mist underline underline-offset-4">Ver livros sem local</Link>
        </>
      )}

      <section className="grid grid-cols-1 gap-2 pt-2 border-t border-white/5">
        <button className="btn-ghost justify-start" onClick={() => setSheet("types")}><Tags className="w-4 h-4" /> Tipos de local</button>
        {canManage && !empty && <button className="btn-ghost justify-start" onClick={() => setSheet("preset")}><Star className="w-4 h-4" /> Salvar esta estrutura como preset</button>}
        {canManage && !empty && <button className="btn-ghost justify-start" onClick={() => setSheet("apply")}><Layers className="w-4 h-4" /> Aplicar preset ou modelo</button>}
      </section>

      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.id ? "Editar local" : "Novo local"}>
        {form && (
          <div className="space-y-3">
            <input className="input" placeholder="Nome (ex.: Caixinha 1, Pasta azul, Deck do Luffy)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
            <div>
              <p className="text-xs text-mist mb-1">Tipo</p>
              <div className="flex flex-wrap gap-1.5">
                {types.map((t) => (
                  <button key={t.id} className={form.type_id === t.id ? "chip-on" : "chip"} onClick={() => setForm({ ...form, type_id: t.id })}>{t.icon} {t.name}</button>
                ))}
                {canManage && <button className="chip border-dashed" onClick={() => { setForm(null); setSheet("types"); }}>+ novo tipo</button>}
              </div>
            </div>
            <div>
              <label className="text-xs text-mist">Fica dentro de</label>
              <LocationSelect flat={flat.filter((l) => l.id !== form.id)} value={form.parent_id} onChange={(id) => setForm({ ...form, parent_id: id })} noneLabel="Nenhum (local principal)" />
            </div>
            <input className="input" inputMode="numeric" placeholder={`Capacidade (opcional${selType?.capacity ? `, padrão do tipo: ${selType.capacity}` : ""})`}
              value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value.replace(/\D/g, "") })} />
            <input className="input" placeholder="Notas (ex.: só ficção, livros da faculdade…)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            <div className="flex gap-2">
              <button className="btn-primary flex-1" onClick={save}>Salvar</button>
              {form.id && <button className="btn-ghost text-danger" onClick={() => remove(form.id!)}>Apagar</button>}
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={sheet === "types"} onClose={() => setSheet(null)} title="Tipos de local">
        <TypesManager types={types} canManage={canManage} onChanged={() => { loadTypes(); reload(); }} />
      </Sheet>

      <Sheet open={sheet === "apply"} onClose={() => setSheet(null)} title="Aplicar preset ou modelo">
        <p className="text-xs text-mist mb-3">Os locais novos entram junto com os que você já tem.</p>
        {sheet === "apply" && <StoragePicker onApplied={applied} />}
      </Sheet>

      <Sheet open={sheet === "preset"} onClose={() => setSheet(null)} title="Salvar como preset">
        <div className="space-y-3">
          <p className="text-sm text-foreground/80">Guarda só a estrutura (estantes, prateleiras e tipos), sem os livros. Depois você aplica em outra biblioteca sem cadastrar tudo de novo.</p>
          <input className="input" placeholder="Nome do preset (ex.: Meu jeito de guardar)" value={presetName} onChange={(e) => setPresetName(e.target.value)} autoFocus />
          <button className="btn-primary w-full" disabled={!presetName.trim()} onClick={savePreset}>Salvar preset</button>
        </div>
      </Sheet>
      <Toast msg={toast} onDone={() => setToast(null)} />
    </div>
  );
}
