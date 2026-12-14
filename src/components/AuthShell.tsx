"use client";
import BlurText from "./reactbits/BlurText";

/** Moldura das telas de entrada (login, cadastro, convite, senha). */
export function AuthShell({ subtitle, children }: { subtitle: string; children: React.ReactNode }) {
  return (
    <>
      {/* Lombadas ao fundo, como uma estante no escuro */}
      <div className="fixed inset-x-0 bottom-0 h-[38vh] -z-10 flex items-end justify-center gap-[3px] opacity-[.22] [mask-image:linear-gradient(to_top,black,transparent)]" aria-hidden>
        {[62, 80, 70, 92, 56, 76, 88, 66, 84, 60, 74, 90, 58, 78, 68, 86, 64, 82].map((h, i) => (
          <span key={i} className="w-[22px] rounded-t-[3px] border-t-2 border-[var(--gilt)]/60"
            style={{ height: `${h}%`, background: ["#5b2a2a", "#29433a", "#2b3550", "#5a4523", "#3f2d4a"][i % 5] }} />
        ))}
      </div>
      <div className="min-h-[78vh] flex flex-col justify-center gap-6">
        <div className="text-center space-y-2">
          <svg viewBox="0 0 64 64" className="w-14 h-14 mx-auto" aria-hidden>
            <path d="M32 14c-6-5-14-6-22-5v38c8-1 16 0 22 5 6-5 14-6 22-5V9c-8-1-16 0-22 5Z" fill="none" stroke="var(--gilt)" strokeWidth="3" strokeLinejoin="round" />
            <path d="M32 14v38" stroke="var(--gilt)" strokeWidth="3" />
            <path d="M40 9v16l4-3 4 3V9" fill="var(--accent)" />
          </svg>
          <BlurText text="Ex Libris" animateBy="letters" delay={60} direction="top" className="justify-center font-display text-4xl font-semibold" />
          <p className="text-sm text-mist">{subtitle}</p>
        </div>
        {children}
      </div>
    </>
  );
}
