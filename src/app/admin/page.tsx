"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import { useMe } from "@/components/Me";
import { Sheet } from "@/components/Sheet";
import { Toast } from "@/components/Toast";

type U = { id: number; name: string; email: string; is_admin: boolean; created_at: string; helping: number; last_login: string | null };

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }) : "nunca");

export default function AdminPage() {
  const { me } = useMe();
  const [users, setUsers] = useState<U[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [link, setLink] = useState<{ url: string; name: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(() => api<{ users: U[] }>("/api/admin/users").then((d) => setUsers(d.users)).catch((e) => setErr(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  async function reset(u: U) {
    if (!confirm(`Gerar um link pra ${u.name} criar uma senha nova? Links anteriores dessa pessoa param de valer.`)) return;
    const d = await api<{ path: string; name: string }>(`/api/admin/users/${u.id}/reset`, { method: "POST" });
    setLink({ url: window.location.origin + d.path, name: d.name });
  }
  async function share() {
    if (!link) return;
    const text = `Oi ${link.name}! Abre esse link pra criar uma senha nova no Log Pose (vale 1 hora): ${link.url}`;
    try {
      if (navigator.share) await navigator.share({ title: "Redefinir senha", text, url: link.url });
      else {
        await navigator.clipboard.writeText(link.url);
        setToast("Link copiado ✅");
      }
    } catch {
      /* cancelado */
    }
  }

  if (me && !me.user.is_admin) return <p className="text-center text-mist py-10">Só o administrador vê esta página.</p>;

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-[28px] leading-tight">Administração</h1>
        <p className="text-xs text-mist">Contas do Log Pose. Gere um link de senha nova pra quem esqueceu.</p>
      </header>
      {err && <p className="text-danger text-sm">{err}</p>}
      {!users && !err && <p className="text-mist/80 text-sm animate-pulse">Carregando…</p>}
      <div className="space-y-2">
        {users?.map((u) => (
          <div key={u.id} className="flex items-center gap-3 rounded-xl border border-rope bg-white/[.03] px-3 py-2.5">
            <div className="flex-1 min-w-0">
              <p className="truncate font-medium">{u.name}{u.is_admin ? " (admin)" : ""}</p>
              <p className="text-[11px] text-mist truncate">{u.email}</p>
              <p className="text-[11px] text-mist/80">desde {fmt(u.created_at)} · último login {fmt(u.last_login)}{u.helping ? ` · ajuda ${u.helping} coleç${u.helping > 1 ? "ões" : "ão"}` : ""}</p>
            </div>
            <button className="chip" onClick={() => reset(u)}>Senha nova</button>
          </div>
        ))}
      </div>

      <Sheet open={!!link} onClose={() => setLink(null)} title={link ? `Link de senha nova pra ${link.name}` : ""}>
        {link && (
          <div className="space-y-3">
            <p className="text-sm text-foreground/80">Mande pra pessoa. Vale <b>1 hora</b> e só funciona <b>uma vez</b>.</p>
            <p className="font-mono text-xs break-all rounded-xl bg-white/5 border border-rope p-3">{link.url}</p>
            <div className="flex gap-2">
              <button className="btn-primary flex-1" onClick={share}>Compartilhar</button>
              <button className="btn-ghost flex-1" onClick={() => navigator.clipboard.writeText(link.url).then(() => setToast("Link copiado ✅"))}>Copiar</button>
            </div>
          </div>
        )}
      </Sheet>
      <Toast msg={toast} onDone={() => setToast(null)} />
    </div>
  );
}
