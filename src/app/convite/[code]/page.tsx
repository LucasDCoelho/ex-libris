"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { AuthShell } from "@/components/AuthShell";

type Info = { owner_name: string; ws_name: string; role: string; role_label: string; logged_in: boolean; already: boolean };

export default function InvitePage({ params }: PageProps<"/convite/[code]">) {
  const { code } = use(params);
  const [info, setInfo] = useState<Info | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/api/invites/${code}`).then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (r.ok) setInfo(d);
      else setErr(d.error ?? "Convite inválido");
    });
  }, [code]);

  async function accept() {
    setBusy(true);
    const r = await fetch(`/api/invites/${code}`, { method: "POST" });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) window.location.href = "/";
    else setErr(d.error ?? "Não deu pra entrar na equipe");
  }

  return (
    <AuthShell subtitle="Convite pra ajudar numa biblioteca">
      {err && <p className="text-center text-danger">{err}</p>}
      {!info && !err && <p className="text-center text-mist animate-pulse">Carregando convite…</p>}
      {info && (
        <div className="rounded-2xl border border-sky-400/30 bg-sky-500/10 p-4 text-center space-y-1">
          <p className="text-lg">🤝 <b>{info.owner_name}</b> te convidou</p>
          <p className="text-sm text-foreground/80">pra ajudar a catalogar a <b>biblioteca</b> dele(a) como <b>{info.role_label}</b>.</p>
          <p className="text-xs text-mist pt-2">
            {info.role === "editor" ? "Editor pode adicionar, mover, editar e apagar livros e estantes." : "Ajudante adiciona livros e só mexe nos que ele mesmo adicionou."} Você também ganha a sua própria biblioteca.
          </p>
        </div>
      )}
      {info && info.logged_in && (
        info.already
          ? <Link href="/" className="btn-primary w-full py-3.5 text-base">Você já está nessa equipe · abrir</Link>
          : <button className="btn-primary w-full py-3.5 text-base" disabled={busy} onClick={accept}>{busy ? "Entrando…" : "Entrar na equipe"}</button>
      )}
      {info && !info.logged_in && (
        <div className="space-y-2">
          <Link href={`/cadastro?convite=${code}`} className="btn-primary w-full py-3.5 text-base">Criar minha conta</Link>
          <Link href={`/login?next=${encodeURIComponent(`/convite/${code}`)}`} className="btn-ghost w-full py-3.5 text-base">Já tenho conta</Link>
        </div>
      )}
    </AuthShell>
  );
}
