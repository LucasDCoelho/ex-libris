"use client";
import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";

export function Toast({ msg, onDone }: { msg: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(onDone, 2800);
    return () => clearTimeout(t);
  }, [msg, onDone]);
  return (
    <AnimatePresence>
      {msg && (
        <motion.div role="status" initial={{ y: 16, opacity: 0, x: "-50%" }} animate={{ y: 0, opacity: 1, x: "-50%" }} exit={{ y: 16, opacity: 0, x: "-50%" }}
          className="fixed left-1/2 bottom-24 z-50 max-w-[90vw] rounded-2xl bg-foreground text-background px-4 py-3 text-sm font-medium shadow-2xl">
          {msg}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
