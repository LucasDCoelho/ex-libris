"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { BookOpen, LibraryBig, ScanLine, Users } from "lucide-react";
import { isPublic } from "./Me";

const TABS = [
  { href: "/", label: "Escanear", Icon: ScanLine },
  { href: "/livros", label: "Livros", Icon: BookOpen },
  { href: "/locais", label: "Estantes", Icon: LibraryBig },
  { href: "/equipe", label: "Equipe", Icon: Users },
];

export function BottomNav() {
  const path = usePathname();
  if (isPublic(path)) return null;
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-rope bg-hull/90 backdrop-blur-xl pb-[env(safe-area-inset-bottom)]">
      <div className="max-w-2xl mx-auto grid grid-cols-4 px-2 py-1.5">
        {TABS.map(({ href, label, Icon }) => {
          const on = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <Link key={href} href={href} className={`relative flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-medium ${on ? "text-gold" : "text-mist"}`}>
              {on && (
                <motion.span layoutId="nav-pill" className="absolute inset-x-3 inset-y-0 rounded-2xl bg-gold/12" transition={{ type: "spring", stiffness: 500, damping: 38 }} />
              )}
              <Icon className="relative w-[22px] h-[22px]" strokeWidth={on ? 2.2 : 1.8} />
              <span className="relative">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
