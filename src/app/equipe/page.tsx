"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import { ROLE_LABEL, switchWorkspace, useMe, type Role } from "@/components/Me";
import { Sheet } from "@/components/Sheet";
import { Toast } from "@/components/Toast";
import { ArrowRightLeft, Boxes, DoorOpen, Hand, Mail, Medal, Plus, Share2, Copy, Trash2, type LucideIcon } from "lucide-react";

type Member = { id: number; name: string; email: string; role: Role; joined_at: string; added: number };
type Invite = { code: string; role: Role; max_uses: number | null; uses: number; expires_at: string | null };
type Activity = { id: number; action: string; summary: string; created_at: string; user_name: string | null };
type Team = { me: number; role: Role; ws: { id: number; name: string; owner_name: string }; members: Member[]; invites: Invite[]; activity: Activity[] };

const ICON: Record<string, LucideIcon> = { add: Plus, move: ArrowRightLeft, delete: Trash2, join: Hand, leave: DoorOpen, invite: Mail, role: Medal, location: Boxes };

function ago(iso: string) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "agora";
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

const inviteUrl = (code: string) => `${window.location.origin}/convite/${code}`;

export default function TeamPage() {
  const { me } = useMe();
  const [team, setTeam] = useState<Team | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [newInvite, setNewInvite] = useState(false);
  const [created, setCreated] = useState<string | null>(null);
  const [form, setForm] = useState({ role: "helper" as Role, days: 7, max_uses: "" });
  const [editing, setEditing] = useState<Member | null>(null);

  const load = useCallback(() => api<Team>("/api/team").then(setTeam).catch(() => {}), []);
  useEffect(() => {
    load();
    const i = setInterval(load, 15000); // atualiza a atividade da equipe
    return () => clearInterval(i);
  }, [load]);

  const owner = team?.role === "owner";

  async function createInvite() {
    const d = await api<{ code: string }>("/api/team/invites", {
      method: "POST",
      json: { role: form.role, days: form.days, max_uses: form.max_uses ? Number(form.max_uses) : null },
    });
    setCreated(d.code);
    load();
  }

  async function share(code: string) {
    const url = inviteUrl(code);
    const text = `Me ajuda a catalogar meus livros no Ex Libris? Entra por aqui: ${url}`;
    try {
      if (navigator.share) await navigator.share({ title: "Convite Log Pose", text, url });
      else {
        await navigator.clipboard.writeText(url);
        setToast("Link copiado ✅");
      }
    } catch {
      /* usuário cancelou o compartilhamento */
    }
  }
  async function copy(code: string) {
    await navigator.clipboard.writeText(inviteUrl(code)).catch(() => {});
    setToast("Link copiado ✅");
  }
  async function revoke(code: string) {
    if (!confirm("Cancelar este convite? O link para de funcionar.")) return;
    await api(`/api/team/invites/${code}`, { method: "DELETE" });
    load();
  }
  async function setRole(m: Member, role: Role) {
    await api(`/api/team/members/${m.id}`, { method: "PATCH", json: { role } });
    setEditing(null);
    setToast(`${m.name} agora é ${ROLE_LABEL[role]}`);
    load();
  }
  async function remove(m: Member) {
    if (!confirm(`Tirar ${m.name} da equipe? Os livros que ${m.name} adicionou continuam na sua biblioteca.`)) return;
    await api(`/api/team/members/${m.id}`, { method: "DELETE" });
    setEditing(null);
    load();
  }
  async function leave() {
    if (!team || !confirm(`Sair da equipe de ${team.ws.owner_name}? Os livros que você adicionou continuam lá.`)) return;
    await api(`/api/team/members/${team.me}`, { method: "DELETE" });
    const mine = me?.workspaces.find((w) => w.mine);
    if (mine) switchWorkspace(mine.id);
  }

  if (!team) return <p className="text-mist/80 text-sm py-10 text-center animate-pulse">Carregando equipe…</p>;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-[28px] leading-tight">Equipe</h1>
        <p className="text-xs text-mist">
          {owner ? "Quem pode ajudar a catalogar a sua biblioteca." : `Você está ajudando ${team.ws.owner_name} como ${ROLE_LABEL[team.role]}.`}
        </p>
      </header>

      {owner && (
        <section className="panel border-gold/30 bg-gold/[.05] p-4 space-y-2">
          <p className="text-sm font-medium">Convidar alguém pra ajudar</p>
          <p className="text-xs text-mist">A pessoa cria a conta dela pelo link e passa a poder adicionar livros na <b>sua</b> biblioteca. Ela também ganha a biblioteca dela.</p>
          <button className="btn-primary w-full" onClick={() => { setCreated(null); setNewInvite(true); }}><Mail className="w-4 h-4" /> Criar link de convite</button>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-sm text-mist">Membros ({team.members.length})</h2>
        {team.members.map((m) => (
          <div key={m.id} className="flex items-center gap-3 rounded-xl border border-rope bg-white/[.03] px-3 py-2.5">
            <div className="w-9 h-9 rounded-full bg-white/10 grid place-items-center font-bold">{m.name.slice(0, 1).toUpperCase()}</div>
            <div className="flex-1 min-w-0">
              <p className="truncate font-medium">{m.name}{m.id === team.me ? " (você)" : ""}</p>
              <p className="text-[11px] text-mist">
                {ROLE_LABEL[m.role]} · <Link className="underline" href={`/livros?added_by=${m.id}`}>{m.added} livro{m.added !== 1 ? "s" : ""} adicionado{m.added !== 1 ? "s" : ""}</Link>
              </p>
            </div>
            {owner && m.role !== "owner" && <button className="chip" onClick={() => setEditing(m)}>Gerenciar</button>}
          </div>
        ))}
        {!owner && <button className="text-sm text-danger underline underline-offset-4" onClick={leave}>Sair desta equipe</button>}
      </section>

      {owner && team.invites.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm text-mist">Convites ativos</h2>
          {team.invites.map((i) => (
            <div key={i.code} className="rounded-xl border border-rope bg-white/[.03] px-3 py-2.5 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="font-mono">{i.code}</span>
                <span className="text-mist text-xs">
                  {ROLE_LABEL[i.role]} · {i.uses}{i.max_uses ? `/${i.max_uses}` : ""} uso{i.uses !== 1 ? "s" : ""}
                  {i.expires_at ? ` · até ${new Date(i.expires_at).toLocaleDateString("pt-BR")}` : ""}
                </span>
              </div>
              <div className="flex gap-2">
                <button className="btn-ghost flex-1 py-2 text-xs" onClick={() => share(i.code)}><Share2 className="w-3.5 h-3.5" /> Compartilhar</button>
                <button className="btn-ghost flex-1 py-2 text-xs" onClick={() => copy(i.code)}><Copy className="w-3.5 h-3.5" /> Copiar link</button>
                <button className="btn-ghost py-2 text-xs text-danger" onClick={() => revoke(i.code)}>Cancelar</button>
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="space-y-1">
        <h2 className="text-sm text-mist">Atividade</h2>
        {team.activity.length === 0 && <p className="text-xs text-mist/80">Nada ainda.</p>}
        <ul className="divide-y divide-white/5">
          {team.activity.map((a) => (
            <li key={a.id} className="py-2 text-sm flex gap-2">
              {(() => { const I = ICON[a.action] ?? Plus; return <I className="w-4 h-4 mt-0.5 text-gold shrink-0" />; })()}
              <span className="flex-1"><b>{a.user_name ?? "Alguém"}</b> {a.summary}</span>
              <span className="text-[11px] text-mist/80 shrink-0">{ago(a.created_at)}</span>
            </li>
          ))}
        </ul>
      </section>

      <Sheet open={newInvite} onClose={() => setNewInvite(false)} title="Novo convite">
        {!created ? (
          <div className="space-y-3">
            <div>
              <p className="text-xs text-mist mb-1">O que a pessoa vai poder fazer</p>
              <div className="grid grid-cols-2 gap-2">
                {(["helper", "editor"] as Role[]).map((r) => (
                  <button key={r} onClick={() => setForm({ ...form, role: r })} className={`rounded-xl border p-3 text-left ${form.role === r ? "border-gold/70 bg-gold/10" : "border-rope"}`}>
                    <p className="font-medium text-sm">{ROLE_LABEL[r]}</p>
                    <p className="text-[11px] text-mist">{r === "helper" ? "Adiciona livros; só mexe nos que ele adicionou" : "Adiciona, move, edita e apaga livros e estantes"}</p>
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-mist">Vale por
                <select className="input mt-1" value={form.days} onChange={(e) => setForm({ ...form, days: Number(e.target.value) })}>
                  <option value={1}>1 dia</option><option value={7}>7 dias</option><option value={30}>30 dias</option>
                </select>
              </label>
              <label className="text-xs text-mist">Quantas pessoas
                <select className="input mt-1" value={form.max_uses} onChange={(e) => setForm({ ...form, max_uses: e.target.value })}>
                  <option value="1">1 pessoa</option><option value="5">até 5</option><option value="">sem limite</option>
                </select>
              </label>
            </div>
            <button className="btn-primary w-full" onClick={createInvite}>Criar link</button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm">Pronto! Mande esse link pra pessoa:</p>
            <p className="font-mono text-xs break-all rounded-xl bg-white/5 border border-rope p-3">{inviteUrl(created)}</p>
            <div className="flex gap-2">
              <button className="btn-primary flex-1" onClick={() => share(created)}>Compartilhar</button>
              <button className="btn-ghost flex-1" onClick={() => copy(created)}>Copiar</button>
            </div>
          </div>
        )}
      </Sheet>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing ? `Gerenciar ${editing.name}` : ""}>
        {editing && (
          <div className="space-y-2">
            {(["helper", "editor"] as Role[]).map((r) => (
              <button key={r} onClick={() => setRole(editing, r)} className={`w-full rounded-xl border p-3 text-left ${editing.role === r ? "border-gold/70 bg-gold/10" : "border-rope"}`}>
                <p className="font-medium text-sm">{ROLE_LABEL[r]}{editing.role === r ? " (atual)" : ""}</p>
              </button>
            ))}
            <button className="btn-ghost w-full text-danger" onClick={() => remove(editing)}>Tirar da equipe</button>
          </div>
        )}
      </Sheet>
      <Toast msg={toast} onDone={() => setToast(null)} />
    </div>
  );
}
