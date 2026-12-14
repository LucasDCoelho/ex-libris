"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";

export default function Page() {
  return (
    <Suspense>
      <LoginPage />
    </Suspense>
  );
}

function LoginPage() {
  const next = useSearchParams().get("next") || "/";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (res.ok) window.location.href = next.startsWith("/") ? next : "/";
    else setErr(d.error ?? "Não deu pra entrar");
  }

  return (
    <AuthShell subtitle="Seus livros, cada um no seu lugar">
      <form onSubmit={submit} className="space-y-3">
        <input className="input text-base" type="email" autoComplete="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        <input className="input text-base" type="password" autoComplete="current-password" placeholder="Senha" value={password} onChange={(e) => setPassword(e.target.value)} />
        {err && <p className="text-sm text-danger text-center">{err}</p>}
        <button className="btn-primary w-full py-3.5 text-base" disabled={busy || !email || !password}>{busy ? "Entrando…" : "Entrar"}</button>
        <Link href="/esqueci" className="block text-center text-sm text-mist underline underline-offset-4">Esqueci minha senha</Link>
      </form>
      <p className="text-center text-sm text-mist">
        Não tem conta? <Link href="/cadastro" className="text-gold underline underline-offset-4">Criar conta</Link>
        <br /><span className="text-xs">(precisa de um link de convite de alguém)</span>
      </p>
    </AuthShell>
  );
}
