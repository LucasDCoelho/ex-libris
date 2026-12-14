"use client";
import { useState } from "react";
import { api, type LocType } from "@/lib/client";

const ICONS = ["📦", "🗃️", "📒", "🗂️", "📁", "🎴", "💎", "🗄️", "🧳", "🧰", "👜", "🏷️", "🃏", "⭐", "🔒", "📍"];

type Form = { id?: number; name: string; icon: string; has_slots: boolean; slot_hint: string; capacity: string };
const empty: Form = { name: "", icon: "📦", has_slots: false, slot_hint: "", capacity: "" };

/** Lista e edita os tipos de local (os do sistema são fixos; os seus você cria, muda e apaga). */
export function TypesManager({ types, canManage, onChanged }: { types: LocType[]; canManage: boolean; onChanged: () => void }) {
  const [form, setForm] = useState<Form | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    if (!form) return;
    setErr(null);
    const body = { name: form.name, icon: form.icon, has_slots: form.has_slots, slot_hint: form.slot_hint || null, capacity: form.capacity ? Number(form.capacity) : null };
    try {
      if (form.id) await api(`/api/location-types/${form.id}`, { method: "PATCH", json: body });
      else await api("/api/location-types", { method: "POST", json: body });
      setForm(null);
      onChanged();
    } catch (e) {
      setErr((e as Error).message);
    }
  }
  async function remove(t: LocType) {
    if (!confirm(`Apagar o tipo "${t.name}"? Os locais desse tipo viram "Outro".`)) return;
    await api(`/api/location-types/${t.id}`, { method: "DELETE" });
    onChanged();
  }

  if (form) {
    return (
      <div className="space-y-3">
        <input className="input" placeholder="Nome do tipo (ex.: Binder 9 bolsos, Lata, Estante)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
        <div>
          <p className="text-xs text-mist mb-1">Ícone</p>
          <div className="flex flex-wrap gap-1.5">
            {ICONS.map((i) => (
              <button key={i} onClick={() => setForm({ ...form, icon: i })} className={`w-10 h-10 rounded-xl text-xl ${form.icon === i ? "bg-gold/20 ring-2 ring-gold/70" : "bg-white/5"}`}>{i}</button>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.has_slots} onChange={(e) => setForm({ ...form, has_slots: e.target.checked })} className="w-5 h-5 accent-amber-400" />
          Tem posições (ex.: página e bolso)
        </label>
        {form.has_slots && (
          <input className="input" placeholder="Exemplo de posição (ex.: pág. 2, bolso 7)" value={form.slot_hint} onChange={(e) => setForm({ ...form, slot_hint: e.target.value })} />
        )}
        <input className="input" inputMode="numeric" placeholder="Quantos livros cabem (opcional)" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value.replace(/\D/g, "") })} />
        {err && <p className="text-sm text-danger">{err}</p>}
        <div className="flex gap-2">
          <button className="btn-primary flex-1" disabled={!form.name.trim()} onClick={save}>Salvar tipo</button>
          <button className="btn-ghost" onClick={() => setForm(null)}>Voltar</button>
        </div>
      </div>
    );
  }

  const mine = types.filter((t) => t.owner_id);
  const system = types.filter((t) => !t.owner_id);
  const row = (t: LocType, editable: boolean) => (
    <div key={t.id} className="flex items-center gap-3 rounded-xl border border-rope bg-white/[.03] px-3 py-2">
      <span className="text-xl">{t.icon}</span>
      <div className="flex-1 min-w-0">
        <p className="text-sm truncate">{t.name}</p>
        <p className="text-[11px] text-mist">
          {[t.has_slots ? `posições (${t.slot_hint ?? "pág./bolso"})` : null, t.capacity ? `cabem ${t.capacity}` : null].filter(Boolean).join(" · ") || "sem posições"}
        </p>
      </div>
      {editable && canManage && (
        <>
          <button className="chip" onClick={() => setForm({ id: t.id, name: t.name, icon: t.icon, has_slots: t.has_slots, slot_hint: t.slot_hint ?? "", capacity: t.capacity ? String(t.capacity) : "" })}>Editar</button>
          <button className="text-mist/80 px-1 text-lg" onClick={() => remove(t)} aria-label="Apagar">×</button>
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      {canManage && <button className="btn-primary w-full" onClick={() => setForm({ ...empty })}>+ Criar tipo de local</button>}
      <section className="space-y-2">
        <h3 className="text-xs text-mist">Seus tipos {mine.length ? "" : "(nenhum ainda)"}</h3>
        {mine.map((t) => row(t, true))}
      </section>
      <section className="space-y-2">
        <h3 className="text-xs text-mist">Tipos prontos</h3>
        {system.map((t) => row(t, false))}
      </section>
    </div>
  );
}
