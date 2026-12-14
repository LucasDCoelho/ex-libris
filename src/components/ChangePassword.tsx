"use client";
import { useState } from "react";

export function ChangePassword({ onDone }: { onDone: (msg: string) => void }) {
  const [current, setCurrent] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const r = await fetch("/api/auth/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ current, password: pw }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) onDone("Senha trocada ✅ Os outros aparelhos foram desconectados.");
    else setErr(d.error ?? "Não deu pra trocar a senha");
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <input className="input" type="password" autoComplete="current-password" placeholder="Senha atual" value={current} onChange={(e) => setCurrent(e.target.value)} />
      <input className="input" type="password" autoComplete="new-password" placeholder="Senha nova (mínimo 6)" value={pw} onChange={(e) => setPw(e.target.value)} />
      {err && <p className="text-xs text-danger">{err}</p>}
      <button className="btn-primary w-full" disabled={busy || !current || pw.length < 6}>{busy ? "Salvando…" : "Trocar senha"}</button>
    </form>
  );
}
