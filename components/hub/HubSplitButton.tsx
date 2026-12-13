"use client";

// Hub split-button — a label button joined to a RowActionMenu caret. Now a thin
// preset over the canonical components/ui/SplitButton (supplied-caret mode): the
// shared control renders the joined wrapper + primary button, and the hub's own
// RowActionMenu is passed in as the caret, so the dropdown, its animations,
// interactions and `accent` propagation are UNCHANGED. Appearance is byte-equivalent
// to the previous hand-joined markup (ghost/primary/accent, flat coral, flexShrink).

import type { ReactNode, CSSProperties } from "react";
import { RowActionMenu, type RowMenuItem } from "@/components/hub/RowActionMenu";
import { SplitButton } from "@/components/ui/SplitButton";

/** Coral token override — keeps the primary split-button on brand (flat coral). */
const CORAL_TOKENS = { ["--foreground" as string]: "#FF6B4A", ["--background" as string]: "#ffffff" } as CSSProperties;

export function HubSplitButton({
  label,
  onClick,
  items,
  disabled = false,
  variant = "ghost",
  className,
  buttonStyle,
  accent,
}: {
  label: ReactNode;
  onClick: () => void;
  items: RowMenuItem[];
  disabled?: boolean;
  /** "ghost" = agent-btn-ghost-bordered (default), "primary" = agent-btn-primary. */
  variant?: "ghost" | "primary";
  /** Extra class on the inline-flex wrapper (e.g. the row's "hub-r-actions"). */
  className?: string;
  /** Extra style merged after the base (e.g. a tone `color`). */
  buttonStyle?: CSSProperties;
  /**
   * Solid accent fill (a colour or CSS var, e.g. "var(--agent-success)"). When set,
   * BOTH halves — the label button and the joined caret — render as one solid
   * accent-filled control with white text, instead of the default transparent
   * outline. Use for the primary confirm action on a glass surface, where an
   * outline button reads as see-through.
   */
  accent?: string;
}) {
  // A solid accent wins over the coral-primary / outline default on both halves.
  const accentTokens = accent
    ? ({ ["--foreground" as string]: accent, ["--background" as string]: "#ffffff" } as CSSProperties)
    : null;
  const solid = accent != null || variant === "primary";
  return (
    <SplitButton
      as="div"
      className={className}
      wrapperStyle={{ flexShrink: 0 }}
      dim={false}
      variant={solid ? "primary" : "outline"}
      label={label}
      onClick={onClick}
      disabled={disabled}
      buttonStyle={{ ...(variant === "primary" ? CORAL_TOKENS : null), ...accentTokens, ...buttonStyle }}
      caret={<RowActionMenu joined disabled={disabled} items={items} accent={accent} />}
    />
  );
}
