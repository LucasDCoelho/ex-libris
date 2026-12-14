"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";

const HoloCard = dynamic(() => import("./reactbits/HoloCard"), { ssr: false });

/**
 * Capa em tela cheia: arraste o dedo pra inclinar e ver o brilho de capa plastificada.
 * Fecha tocando fora, no X ou com a tecla Esc.
 */
export function CoverViewer({ open, onClose, image, alt }: { open: boolean; onClose: () => void; image: string; alt: string }) {
  const [width, setWidth] = useState(300);

  useEffect(() => {
    if (!open) return;
    // Cabe na tela: até 84% da largura e 70% da altura (capa ~2:3)
    const fit = () => setWidth(Math.round(Math.min(window.innerWidth * 0.84, (window.innerHeight * 0.7 * 2) / 3, 440)));
    fit();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("resize", fit);
    window.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("resize", fit);
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div role="dialog" aria-modal="true" aria-label={alt}
          className="fixed inset-0 z-[60] flex flex-col items-center justify-center bg-[#0b0806]/93 backdrop-blur-md touch-none"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <button className="absolute top-[max(1rem,env(safe-area-inset-top))] right-4 p-2.5 rounded-full bg-white/10 text-foreground" onClick={onClose} aria-label="Fechar">
            <X className="w-5 h-5" />
          </button>
          <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.8, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }} onClick={(e) => e.stopPropagation()}>
            <HoloCard image={image} width={width} radius={Math.round(width * 0.02)} preset="sheen" intensity={0.45} edgeSparkle={0}
              tiltMax={26} hoverScale={1} shadow idle />
          </motion.div>
          <p className="mt-6 text-sm text-mist">Arraste o dedo sobre a capa pra inclinar</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
