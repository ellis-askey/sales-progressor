"use client";

import { AnimatePresence, motion } from "motion/react";
import { BlurCount } from "@/components/ui/BlurCount";
import { useReducedMotion } from "@/lib/motion/use-reduced-motion";

export function ShellCount({ value = 0, overlay, bell }: { value?: number; overlay?: boolean; bell?: boolean }) {
  const reduced = useReducedMotion();
  const badge = bell ? "fgsh-bell-count" : overlay ? "fgsh-badge fgsh-badge-rail" : "fgsh-badge";
  return <AnimatePresence initial={false}>
    {value > 0 && <motion.span className={badge} aria-hidden
      initial={{ opacity: 0, scale: .72 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: .72 }}
      transition={{ duration: reduced ? 0 : .16 }}>
      {value > 99 && (overlay || bell) ? "99+" : <BlurCount value={value} />}
    </motion.span>}
  </AnimatePresence>;
}
