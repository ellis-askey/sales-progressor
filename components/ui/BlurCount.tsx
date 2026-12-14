"use client";

import { AnimatePresence, motion } from "motion/react";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { useReducedMotion } from "@/lib/motion/use-reduced-motion";
import "./blur-count.css";

export function BlurCount({ value }: { value: number }) {
  const reducedMotion = useReducedMotion();
  return (
    <span className="blur-count">
      <span className="blur-count-value">{value}</span>
      <span className="blur-count-motion" aria-hidden="true">
        <AnimatePresence initial={false}>
          <motion.span key={value} className="blur-count-digit"
            initial={reducedMotion ? false : { opacity: 0, y: "0.25em", filter: `blur(${motionTokens.blur.subtle}px)` }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: "-0.25em", filter: `blur(${motionTokens.blur.subtle}px)` }}
            transition={{ duration: reducedMotion ? 0 : motionTokens.duration.fast, ease: [...motionTokens.ease.standard] }}>
            {value}
          </motion.span>
        </AnimatePresence>
      </span>
    </span>
  );
}
