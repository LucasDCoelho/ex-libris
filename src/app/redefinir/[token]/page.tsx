"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { AuthShell } from "@/components/AuthShell";

export default function ResetPage({ params }: PageProps<"/redefinir/[token]">) {
  const { token } = use(params);
  const [who, setWho] = useState<{ name: string; email: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/api/auth/reset/${token}`).then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (r.ok) setWho(d);
      else setErr(d.error ?? "Link inválido");
    });
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw !== pw2) return setErr("As duas senhas não são iguais.");
    setBusy(true);
    setErr(null);
    const r = await fetch(`/api/auth/reset/${token}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) window.location.href = "/";
    else setErr(d.error ?? "Não deu pra trocar a senha");
  }

  return (
    <AuthShell subtitle="Criar uma senha nova">
      {!who && !err && <p className="text-center text-mist animate-pulse">Conferindo o link…</p>}
      {who && (
        <form onSubmit={submit} className="space-y-3">
          <p className="text-center text-sm text-foreground/80">Conta de <b>{who.name}</b> ({who.email})</p>
          <input className="input text-base" type="password" autoComplete="new-password" placeholder="Senha nova (mínimo 6)" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
          <input className="input text-base" type="password" autoComplete="new-password" placeholder="Repita a senha nova" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          {err && <p className="text-sm text-danger text-center">{err}</p>}
          <button className="btn-primary w-full py-3.5 text-base" disabled={busy || pw.length < 6 || !pw2}>{busy ? "Salvando…" : "Salvar e entrar"}</button>
          <p className="text-xs text-mist/80 text-center">Isso desconecta a sua conta dos outros aparelhos.</p>
        </form>
      )}
      {!who && err && (
        <>
          <p className="text-center text-danger">{err}</p>
          <Link href="/login" className="btn-ghost w-full py-3">Ir pro login</Link>
        </>
      )}
    </AuthShell>
  );
}
