"use client";

import { useEffect, useRef } from "react";
import { AnimatedNumber } from "./AnimatedNumber";
import { AnimatePresence, motion } from "motion/react";
import { motionTokens } from "@/components/arc/lib/motion-tokens";
import { useReducedMotion } from "@/lib/motion/use-reduced-motion";
import "./blur-count.css";

export function BlurCount({ value, countThrough = false }: { value: number; countThrough?: boolean }) {
  const reducedMotion = useReducedMotion();
  const digits = useRef<HTMLSpanElement>(null);
  const last = useRef(value);
  useEffect(() => {
    const changed = last.current !== value;
    last.current = value;
    if (!changed || !countThrough || reducedMotion) return;
    const pulse = digits.current?.animate?.(
      [{ filter: "blur(0)" }, { filter: "blur(0.65px)", offset: 0.3 }, { filter: "blur(0)" }],
      { duration: motionTokens.duration.standard * 1000, easing: "ease-out" },
    );
    return () => pulse?.cancel();
  }, [countThrough, reducedMotion, value]);
  return (
    <span className="blur-count">
      <span className="blur-count-value">{value}</span>
      <span className="blur-count-motion" aria-hidden="true">
        {countThrough ? <span ref={digits} className="blur-count-digit"><AnimatedNumber value={value} duration={motionTokens.duration.considered * 1000} /></span> : <AnimatePresence initial={false}>
          <motion.span key={value} className="blur-count-digit"
            initial={reducedMotion ? false : { opacity: 0, y: "0.25em", filter: `blur(${motionTokens.blur.subtle}px)` }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: "-0.25em", filter: `blur(${motionTokens.blur.subtle}px)` }}
            transition={{ duration: reducedMotion ? 0 : motionTokens.duration.fast, ease: [...motionTokens.ease.standard] }}>
            {value}
          </motion.span>
        </AnimatePresence>}
      </span>
    </span>
  );
}
