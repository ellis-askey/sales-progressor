"use client";

// ThemeSwitch — the canonical light/dark control. Adapted from the uiarc
// theme-switch reference into an app-safe, typed component on our motion tokens
// (@/lib/motion-tokens) and Phosphor icon set. Both icons turn the same way so the
// swap reads as one rotation rather than two fades; rotation + scale ride the
// spring while opacity + blur tween so the blur never overshoots below zero. A
// hydration-settle guard means a page that loads already in dark mode never spins
// its switches on first paint.
//
// The caller owns the theme flip + persistence via onThemeChange; the third arg is
// the trigger element so a "reveal" variant can originate its page-wide transition
// there (see components/ui/theme-reveal.ts). Expanded (label) and collapsed
// (icon-only) modes are both supported; `bare` lets a host (e.g. the Future Glass
// rail) supply the button chrome while this still owns the animated icon.

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Sun, Moon } from "@phosphor-icons/react";
import { motionTokens } from "@/lib/motion-tokens";
import styles from "./theme-switch.module.css";

export type ThemeSwitchVariant = "reveal" | "eclipse" | "split" | "rise";
export type Theme = "light" | "dark";

export interface ThemeSwitchProps {
  theme: Theme;
  variant?: ThemeSwitchVariant;
  onThemeChange: (next: Theme, variant: ThemeSwitchVariant, trigger: HTMLElement) => void;
  /** Visible label (expanded mode). Defaults to the action, e.g. "Dark mode". */
  label?: string;
  /** Icon-only (collapsed) mode — hides the label. */
  iconOnly?: boolean;
  /** Skip the default button shell; the host supplies chrome via className. */
  bare?: boolean;
  className?: string;
  title?: string;
}

const iconSpring = {
  ...motionTokens.spring.snappy,
  opacity: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.enter] },
  filter: { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.enter] },
} as const;
const iconExit = { duration: motionTokens.duration.fast, ease: [...motionTokens.ease.standard] } as const;
const blur = `blur(${motionTokens.blur.subtle}px)`;

/** A stored preference usually reaches `theme` just after hydration; that first
 *  correction swaps the icon in place, and only later changes animate. */
function useSettled() {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => { second = requestAnimationFrame(() => setSettled(true)); });
    return () => { cancelAnimationFrame(first); cancelAnimationFrame(second); };
  }, []);
  return settled;
}

function ThemeIcon({ theme, reduced, settled }: { theme: Theme; reduced: boolean; settled: boolean }) {
  const Icon = theme === "light" ? Sun : Moon;
  const angle = theme === "light" ? 30 : -30;
  return (
    <AnimatePresence initial={false} mode="popLayout">
      <motion.span
        key={theme}
        className={styles.icon}
        initial={!settled ? false : reduced ? { opacity: 0 } : { opacity: 0, scale: 0.7, rotate: angle, filter: blur }}
        animate={{ opacity: 1, scale: 1, rotate: 0, filter: "blur(0px)" }}
        exit={!settled ? { opacity: 0, transition: { duration: 0 } } : reduced ? { opacity: 0, transition: { duration: motionTokens.duration.instant } } : { opacity: 0, scale: 0.7, rotate: angle, filter: blur, transition: iconExit }}
        transition={reduced ? { duration: motionTokens.duration.instant } : iconSpring}
        aria-hidden="true"
      >
        <Icon size={18} weight="regular" />
      </motion.span>
    </AnimatePresence>
  );
}

export function ThemeSwitch({ theme, variant = "reveal", onThemeChange, label, iconOnly = false, bare = false, className, title }: ThemeSwitchProps) {
  const reduced = useReducedMotion() ?? false;
  const settled = useSettled();
  const next: Theme = theme === "light" ? "dark" : "light";
  const classes = [
    bare ? "" : styles.themeSwitch,
    bare ? "" : (iconOnly ? styles.iconOnly : ""),
    styles[variant],
    settled ? styles.settled : "",
    className ?? "",
  ].filter(Boolean).join(" ");

  return (
    <button
      type="button"
      className={classes}
      data-theme={theme}
      aria-label={label ?? `Switch to ${next} mode`}
      aria-pressed={theme === "dark"}
      title={title}
      onClick={(event) => onThemeChange(next, variant, event.currentTarget)}
    >
      <span className={styles.iconWrap} data-ts-icon><ThemeIcon theme={theme} reduced={reduced} settled={settled} /></span>
      {!iconOnly && <span className={styles.label} data-ts-label>{label ?? (theme === "dark" ? "Light mode" : "Dark mode")}</span>}
    </button>
  );
}

export default ThemeSwitch;
