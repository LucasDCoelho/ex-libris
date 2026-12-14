"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthShell } from "@/components/AuthShell";

export default function ForgotPage() {
  const [admin, setAdmin] = useState<string | null>(null);
  useEffect(() => {
    fetch("/api/auth/register").then((r) => r.json()).then((d) => setAdmin(d.admin_name ?? null)).catch(() => {});
  }, []);
  return (
    <AuthShell subtitle="Esqueci minha senha">
      <div className="rounded-2xl border border-rope bg-white/[.03] p-4 space-y-2 text-sm">
        <p>O Log Pose não manda e-mail. Pra trocar a senha:</p>
        <ol className="list-decimal pl-5 space-y-1 text-white/80">
          <li>Peça pro administrador{admin ? <> (<b>{admin}</b>)</> : ""} um <b>link de redefinição</b>.</li>
          <li>Abra o link no celular. Ele vale por 1 hora e só funciona uma vez.</li>
          <li>Crie a senha nova e pronto: você já entra.</li>
        </ol>
      </div>
      <Link href="/login" className="btn-ghost w-full py-3">Voltar pro login</Link>
    </AuthShell>
  );
}
