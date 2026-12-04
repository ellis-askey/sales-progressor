// Canonical motion presets for app components (durations, eases, springs, blur).
// Interface motion stays under ~300ms; exits are quicker than entries. Mirrors
// the values the arc prototype library uses so promoted components keep their
// exact feel, but lives here so canonical components (components/ui/*) don't
// depend on the /dev-only arc namespace.

export const motionTokens = {
  duration: { instant: 0.1, fast: 0.15, exit: 0.14, standard: 0.2, considered: 0.36 },
  ease: {
    enter: [0.16, 1, 0.3, 1],
    exit: [0.7, 0, 0.84, 0],
    standard: [0.22, 1, 0.36, 1],
    /** For elements that move while already on screen. */
    inOut: [0.65, 0, 0.35, 1],
  },
  spring: {
    responsive: { type: "spring", stiffness: 520, damping: 44 },
    gentle: { type: "spring", stiffness: 340, damping: 34 },
    /** Presses, toggles, thumbs, small indicators. Settles fast, never overshoots. */
    snappy: { type: "spring", visualDuration: 0.2, bounce: 0 },
    /** Panels, height changes, layout shifts. Critically damped, never overshoots. */
    smooth: { type: "spring", visualDuration: 0.3, bounce: 0 },
    /** Shape morphs, shared-layout highlights, width changes that follow content. */
    morph: { type: "spring", visualDuration: 0.3, bounce: 0 },
  },
  stagger: { char: 0.016, word: 0.04, line: 0.08, item: 0.035 },
  blur: { subtle: 2, soft: 4, text: 8 },
} as const;
