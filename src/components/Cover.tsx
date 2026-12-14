"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";

/** Capas passam pelo proxy do app (mesmo domínio + cache); o brilho da capa precisa disso. */
export const coverSrc = (src: string | null | undefined) =>
  src && /^https:\/\//.test(src) ? `/api/img?u=${encodeURIComponent(src)}` : src ?? null;

// Cores de encadernação pra capa "de pano" quando o livro não tem imagem
const CLOTH = ["#5b2a2a", "#29433a", "#2b3550", "#5a4523", "#3f2d4a", "#24474b", "#4b3a2a", "#553041"];
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/**
 * Capa de livro em proporção 2:3. Sem imagem, desenha uma capa de tecido com o título em
 * letras douradas — assim a estante continua bonita mesmo com livros sem foto.
 */
export function Cover({ src, title, authors, className = "", size = "md" }: { src: string | null | undefined; title: string; authors?: string | null; className?: string; size?: "sm" | "md" | "lg" }) {
  const [failed, setFailed] = useState(false);
  const url = coverSrc(src);
  if (!url || failed) {
    const bg = CLOTH[hash(title) % CLOTH.length];
    const t = size === "sm" ? "text-[9px]" : size === "lg" ? "text-xl" : "text-[13px]";
    const a = size === "sm" ? "hidden" : size === "lg" ? "text-sm" : "text-[10px]";
    return (
      <div className={`aspect-[2/3] rounded-[3px_8px_8px_3px] relative overflow-hidden flex flex-col justify-between p-[9%] shadow-[inset_6px_0_10px_-6px_rgba(0,0,0,.6)] ${className}`}
        style={{ background: `linear-gradient(155deg, ${bg}, color-mix(in srgb, ${bg} 70%, black))` }} aria-label={title}>
        <span className="absolute inset-[5%] border border-[var(--gilt)]/35 rounded-[2px]" aria-hidden />
        <p className={`relative font-display font-semibold leading-[1.1] text-[var(--gilt)] line-clamp-5 ${t}`}>{title}</p>
        {authors && <p className={`relative text-[var(--gilt)]/75 line-clamp-2 ${a}`}>{authors}</p>}
      </div>
    );
  }
  return (
    <img src={url} alt={title} loading="lazy" decoding="async" onError={() => setFailed(true)}
      className={`aspect-[2/3] rounded-[3px_8px_8px_3px] object-cover bg-white/5 shadow-[inset_4px_0_8px_-4px_rgba(0,0,0,.5)] ${className}`} />
  );
}
