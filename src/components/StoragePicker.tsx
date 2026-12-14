"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

type Node = { name: string; type: { icon: string; name: string }; children?: Node[] };
type Options = {
  templates: { id: string; name: string; description: string; structure: Node[] }[];
  presets: { id: number; name: string; size: number; structure: Node[] }[];
  collections: { id: number; name: string; locations: number }[];
};

/** Mostra a árvore em uma linha curta: "📦 Caixa 1 (3) · 📒 Pasta" */
const preview = (nodes: Node[]) =>
  nodes.map((x) => `${x.type.icon} ${x.name}${x.children?.length ? ` (+${x.children.length})` : ""}`).join(" · ");

/**
 * Escolher de onde montar as estantes: outra biblioteca sua, um preset salvo ou um modelo pronto.
 * Usado no assistente (biblioteca vazia) e no botão "Aplicar preset/modelo".
 */
export function StoragePicker({ onApplied, onEmpty }: { onApplied: (msg: string) => void; onEmpty?: () => void }) {
  const [opts, setOpts] = useState<Options | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = () => api<Options>("/api/storage/presets").then(setOpts).catch((e) => setErr(e.message));
  useEffect(() => {
    load();
  }, []);

  async function apply(body: Record<string, unknown>) {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ created: number }>("/api/storage/apply", { method: "POST", json: body });
      onApplied(`✅ ${r.created} locais criados`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function removePreset(id: number, name: string) {
    if (!confirm(`Apagar o preset "${name}"? Os locais que você já criou com ele continuam.`)) return;
    await api(`/api/storage/presets/${id}`, { method: "DELETE" });
    load();
  }

  if (!opts) return <p className="text-sm text-mist/80 animate-pulse">{err ?? "Carregando opções…"}</p>;

  const Option = ({ title, subtitle, onClick, extra }: { title: string; subtitle: string; onClick: () => void; extra?: React.ReactNode }) => (
    <div className="flex items-center gap-2 rounded-xl border border-rope bg-white/[.03] p-3">
      <button disabled={busy} onClick={onClick} className="flex-1 min-w-0 text-left">
        <p className="font-medium text-sm">{title}</p>
        <p className="text-[11px] text-mist truncate">{subtitle}</p>
      </button>
      {extra}
    </div>
  );

  return (
    <div className="space-y-4">
      {err && <p className="text-sm text-danger">{err}</p>}

      {opts.collections.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-xs text-mist">Copiar a estrutura de outra biblioteca sua (só os locais, sem os livros)</h3>
          {opts.collections.map((c) => (
            <Option key={c.id} title={`📚 ${c.name}`} subtitle={`${c.locations} locais`} onClick={() => apply({ workspace_id: c.id })} />
          ))}
        </section>
      )}

      {opts.presets.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-xs text-mist">Seus presets</h3>
          {opts.presets.map((p) => (
            <Option key={p.id} title={`⭐ ${p.name}`} subtitle={`${p.size} locais · ${preview(p.structure)}`} onClick={() => apply({ preset_id: p.id })}
              extra={<button className="text-mist/80 px-2 text-lg" onClick={() => removePreset(p.id, p.name)} aria-label="Apagar preset">×</button>} />
          ))}
        </section>
      )}

      <section className="space-y-2">
        <h3 className="text-xs text-mist">Modelos prontos (dá pra renomear e mudar tudo depois)</h3>
        {opts.templates.map((t) => (
          <Option key={t.id} title={t.name} subtitle={preview(t.structure)} onClick={() => apply({ template: t.id })} />
        ))}
      </section>

      {onEmpty && (
        <button className="btn-ghost w-full" onClick={onEmpty}>Começar do zero (eu crio cada local)</button>
      )}
    </div>
  );
}
