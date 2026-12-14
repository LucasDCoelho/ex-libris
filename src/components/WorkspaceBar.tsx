"use client";
import Link from "next/link";
import { useState } from "react";
import { ChangePassword } from "./ChangePassword";
import { Toast } from "./Toast";
import { usePathname } from "next/navigation";
import { isPublic, logout, ROLE_LABEL, switchWorkspace, useMe } from "./Me";
import { BookMarked, ChevronDown, Handshake, KeyRound, LogOut, ShieldCheck } from "lucide-react";
import { Sheet } from "./Sheet";

/** Barra do topo: em qual biblioteca você está trabalhando. Fica bem visível quando é a de outra pessoa. */
export function WorkspaceBar() {
  const path = usePathname();
  const { me } = useMe();
  const [open, setOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  if (isPublic(path) || !me || /^\/livros\/\d+/.test(path)) return null;
  const helping = !me.current.mine;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={`w-full mb-4 flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left text-sm border ${
          helping ? "bg-sky-400/12 border-sky-300/40 text-sky-100" : "bg-white/[.03] border-rope text-foreground/85"
        }`}
      >
        <span className="min-w-0">
          {helping ? (
            <>
              <span className="flex items-center gap-1.5 truncate"><Handshake className="w-4 h-4 shrink-0" /> Ajudando <b className="font-semibold">{me.current.owner_name}</b> <span className="text-sky-200/70">· {ROLE_LABEL[me.current.role]}</span></span>
              <span className="block text-[11px] text-sky-200/70 truncate mt-0.5">Os livros que você salvar vão pra biblioteca de {me.current.owner_name}</span>
            </>
          ) : (
            <span className="flex items-center gap-2 truncate"><BookMarked className="w-4 h-4 text-gilt shrink-0" /> <b className="font-semibold">Minha biblioteca</b> <span className="text-mist">{me.user.name}</span></span>
          )}
        </span>
        <span className="shrink-0 flex items-center gap-0.5 text-xs opacity-70">trocar <ChevronDown className="w-3.5 h-3.5" /></span>
      </button>

      <Sheet open={open} onClose={() => setOpen(false)} title="Em qual biblioteca você quer trabalhar?">
        <div className="space-y-2">
          {me.workspaces.map((w) => (
            <button
              key={w.id}
              onClick={() => (w.id === me.current.id ? setOpen(false) : switchWorkspace(w.id))}
              className={`w-full text-left rounded-2xl border p-3.5 flex items-center gap-3 ${w.id === me.current.id ? "border-gold/60 bg-gold/10" : "border-rope bg-white/[.03]"}`}
            >
              <BookMarked className={`w-5 h-5 shrink-0 ${w.id === me.current.id ? "text-gold" : "text-mist"}`} />
              <span className="min-w-0">
              <p className="font-medium flex items-center gap-1.5">{w.mine ? "Minha biblioteca" : `Biblioteca de ${w.owner_name}`}{w.mine ? null : <Handshake className="w-3.5 h-3.5 text-mist" />}</p>
              <p className="text-xs text-mist">{w.mine ? "Dono" : ROLE_LABEL[w.role]} · {w.copies} livro{w.copies === 1 ? "" : "s"}{w.id === me.current.id ? " · você está aqui" : ""}</p>
              </span>
            </button>
          ))}
          <p className="text-xs text-mist/80 pt-1">Pra ajudar alguém, peça um link de convite pra pessoa (aba Equipe).</p>
          <div className="pt-3 border-t border-rope space-y-2 text-sm">
            <p className="text-mist truncate">{me.user.name} · {me.user.email}</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn-ghost py-2" onClick={() => setPwOpen(!pwOpen)}><KeyRound className="w-4 h-4" /> Trocar senha</button>
              {me.user.is_admin && <Link href="/admin" className="btn-ghost py-2" onClick={() => setOpen(false)}><ShieldCheck className="w-4 h-4" /> Administração</Link>}
              <button className="btn-ghost text-danger py-2" onClick={() => logout()}><LogOut className="w-4 h-4" /> Sair</button>
            </div>
            {pwOpen && <ChangePassword onDone={(m) => { setPwOpen(false); setOpen(false); setToast(m); }} />}
          </div>
        </div>
      </Sheet>
      <Toast msg={toast} onDone={() => setToast(null)} />
    </>
  );
}
