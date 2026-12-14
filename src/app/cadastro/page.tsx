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

/** Aceita o código puro ou o link inteiro do convite colado. */
const extractCode = (s: string) => s.trim().split("/convite/").pop()!.split(/[?#]/)[0].trim();

function SignupPage() {
  const sp = useSearchParams();
  const [first, setFirst] = useState<boolean | null>(null);
  const [form, setForm] = useState({ name: "", email: "", password: "", invite: sp.get("convite") ?? "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/auth/register").then((r) => r.json()).then((d) => setFirst(!!d.first)).catch(() => setFirst(false));
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, invite: extractCode(form.invite) }),
    });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) window.location.href = "/";
    else setErr(d.error ?? "Não deu pra criar a conta");
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <AuthShell subtitle={first ? "Primeira conta: ela vira a administradora do app" : "Criar conta"}>
      <form onSubmit={submit} className="space-y-3">
        <input className="input text-base" placeholder="Seu nome" autoComplete="name" value={form.name} onChange={set("name")} autoFocus />
        <input className="input text-base" type="email" placeholder="E-mail" autoComplete="email" value={form.email} onChange={set("email")} />
        <input className="input text-base" type="password" placeholder="Senha (mínimo 6)" autoComplete="new-password" value={form.password} onChange={set("password")} />
        {first === false && (
          <input className="input text-base font-mono" placeholder="Código ou link do convite" value={form.invite} onChange={set("invite")} />
        )}
        {err && <p className="text-sm text-danger text-center">{err}</p>}
        <button className="btn-primary w-full py-3.5 text-base" disabled={busy || !form.name || !form.email || form.password.length < 6 || (first === false && !form.invite)}>
          {busy ? "Criando…" : "Criar conta"}
        </button>
      </form>
      <p className="text-center text-sm text-mist">
        Já tem conta? <Link href={form.invite ? `/login?next=${encodeURIComponent("/convite/" + extractCode(form.invite))}` : "/login"} className="text-gold underline underline-offset-4">Entrar</Link>
      </p>
    </AuthShell>
  );
}
