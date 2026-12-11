"use client";

// AnimatedNumber — the canonical animated numeric value. Wraps the documented
// useCountUp hook (lib/hooks/useCountUp) into a reusable, token-aligned component for
// Hub / Analytics / any data-driven surface.
//
// Behaviour (per the Interaction & Accessibility + Typography disciplines):
//   • Snaps to the value on first mount unless the caller opts into a count-up.
//   • Animates changes in value, easing from the previous value
//     (ease-out cubic, ~600ms) — retargets smoothly if interrupted.
//   • Reduced motion (prefers-reduced-motion OR the data-rm contract): snaps, no anim.
//   • Tabular numerals; `format` owns currency / percent / integer presentation, so no
//     misleading intermediate formatting is invented by the component.
//   • Accessible: the live formatted value is the text; aria-label carries the final
//     value so assistive tech never reads intermediate frames.

import { useEffect, useRef, useState } from "react";
import { useCountUp } from "@/lib/hooks/useCountUp";

export function AnimatedNumber({
  value,
  format = (n) => String(Math.round(n)),
  duration = 600,
  className,
  animateOnMount = false,
  "aria-label": ariaLabel,
}: {
  value: number;
  format?: (n: number) => string;
  duration?: number;
  className?: string;
  animateOnMount?: boolean;
  "aria-label"?: string;
}) {
  // Respect prefers-reduced-motion as well as the global data-rm contract.
  const [reduced, setReduced] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches || document.documentElement.dataset.rm === "1");
    on();
    mq.addEventListener?.("change", on);
    mounted.current = true;
    return () => mq.removeEventListener?.("change", on);
  }, []);

  const display = useCountUp(value, { duration: reduced ? 0 : duration, initialSnap: !animateOnMount });
  const shown = reduced ? value : display;
  const text = format(shown);

  return (
    <span className={className} style={{ fontVariantNumeric: "tabular-nums" }} aria-label={ariaLabel ?? format(value)}>
      {text}
    </span>
  );
}
