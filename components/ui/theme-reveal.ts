// theme-reveal — the app-wide "reveal" theme transition. A circular clip-path
// wipe originating from the control that triggered it, powered by the View
// Transitions API. Graceful fallbacks: when the API is unsupported OR the viewer
// prefers reduced motion, the theme is applied instantly with no animation. Rapid
// or interrupted switches are safe — a new switch simply starts a fresh transition
// and the marker attribute is always cleared in a finally.
//
// The caller owns the actual theme flip (`apply`); this only choreographs the
// visual reveal around it, so persistence/provider wiring stays in one place.

type VTDocument = Document & {
  startViewTransition?: (cb: () => void | Promise<void>) => {
    ready: Promise<void>;
    finished: Promise<void>;
  };
};

const REVEAL_MS = 460;
const REVEAL_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

export function revealTheme(trigger: HTMLElement | null | undefined, apply: () => void): void {
  if (typeof window === "undefined") { apply(); return; }

  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const doc = document as VTDocument;

  // Unsupported browser or reduced motion → apply instantly (no flash, no spin).
  if (reduced || typeof doc.startViewTransition !== "function") { apply(); return; }

  const rect = trigger?.getBoundingClientRect();
  const cx = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const cy = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
  const end = Math.hypot(Math.max(cx, window.innerWidth - cx), Math.max(cy, window.innerHeight - cy));

  const rootEl = document.documentElement;
  rootEl.setAttribute("data-theme-reveal", ""); // scopes the ::view-transition overrides

  let transition: ReturnType<NonNullable<VTDocument["startViewTransition"]>>;
  try {
    transition = doc.startViewTransition!(() => { apply(); });
  } catch {
    rootEl.removeAttribute("data-theme-reveal");
    apply();
    return;
  }

  transition.ready
    .then(() => {
      rootEl.animate(
        { clipPath: [`circle(0px at ${cx}px ${cy}px)`, `circle(${end}px at ${cx}px ${cy}px)`] },
        { duration: REVEAL_MS, easing: REVEAL_EASE, pseudoElement: "::view-transition-new(root)" },
      );
    })
    .catch(() => {});

  transition.finished.finally(() => rootEl.removeAttribute("data-theme-reveal"));
}
