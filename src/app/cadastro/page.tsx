"use client";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";

export default function Page() {
  return (
    <Suspense>
      <SignupPage />
    </Suspense>
  );
}

type InviteInfo = { owner_name: string; role_label: string };

/**
 * Qualquer pessoa cria a própria conta (e ganha a própria biblioteca).
 * Vindo de um link de convite (?convite=código), a conta nova também entra na biblioteca de quem convidou.
 */
function SignupPage() {
  const code = useSearchParams().get("convite")?.trim() || "";
  const [first, setFirst] = useState<boolean | null>(null);
  const [invite, setInvite] = useState<InviteInfo | null>(null);
  const [inviteErr, setInviteErr] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/auth/register").then((r) => r.json()).then((d) => setFirst(!!d.first)).catch(() => setFirst(false));
    if (code) {
      fetch(`/api/invites/${code}`).then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (r.ok) setInvite(d);
        else setInviteErr(d.error ?? "Esse convite não vale mais.");
      });
    }
  }, [code]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, invite: invite ? code : "" }),
    });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) window.location.href = "/";
    else setErr(d.error ?? "Não deu pra criar a conta");
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <AuthShell subtitle={first ? "Primeira conta: ela vira a administradora do app" : "Crie sua conta e monte a sua biblioteca"}>
      {invite && (
        <div className="rounded-2xl border border-sky-400/30 bg-sky-500/10 p-3.5 text-sm text-center">
          🤝 Você vai ter a sua biblioteca e também entrar na de <b>{invite.owner_name}</b> como <b>{invite.role_label}</b>.
        </div>
      )}
      {inviteErr && (
        <p className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 text-sm text-center text-amber-200">
          {inviteErr} Você ainda pode criar a sua conta normalmente.
        </p>
      )}
      <form onSubmit={submit} className="space-y-3">
        <input className="input text-base" placeholder="Seu nome" autoComplete="name" value={form.name} onChange={set("name")} autoFocus />
        <input className="input text-base" type="email" placeholder="E-mail" autoComplete="email" value={form.email} onChange={set("email")} />
        <input className="input text-base" type="password" placeholder="Senha (mínimo 6)" autoComplete="new-password" value={form.password} onChange={set("password")} />
        {err && <p className="text-sm text-danger text-center">{err}</p>}
        <button className="btn-primary w-full py-3.5 text-base" disabled={busy || !form.name || !form.email || form.password.length < 6}>
          {busy ? "Criando…" : invite ? "Criar conta e entrar na equipe" : "Criar conta"}
        </button>
      </form>
      <p className="text-center text-sm text-mist">
        Já tem conta? <Link href={invite ? `/login?next=${encodeURIComponent(`/convite/${code}`)}` : "/login"} className="text-gold underline underline-offset-4">Entrar</Link>
      </p>
    </AuthShell>
  );
}
