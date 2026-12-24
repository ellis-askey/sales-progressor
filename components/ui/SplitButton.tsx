"use client";

// THE canonical split-button — a joined [primary action | caret] on the canonical
// arc Button. One authoritative control; the per-surface split buttons are presets
// over it, not competing families:
//   • reminders ChaseSplitButton → menu-owning coral preset;
//   • enquiries action cluster   → controlled-caret preset (shared external menu);
//   • hub HubSplitButton         → supplied-caret preset (its own RowActionMenu).
//
// Caret modes (pick one):
//   • menu       — `menu={(close) => …}` renders the caret + an internal canonical
//                  Popover (portal + flip/shift + locked glass).
//   • controlled — `caretExpanded` + `onCaretClick`: a bare caret toggling a menu
//                  the caller owns (e.g. a shared AnchoredPanel).
//   • caret      — supply a ready-made caret+menu node (e.g. <RowActionMenu joined/>);
//                  SplitButton just joins it after the primary and adds no divider
//                  of its own (the supplied node owns its caret styling).
//   • solo       — primary only.
//
// Appearance knobs: `tone` (coral/success/neutral slab) OR `variant` ("primary"
// slab / "outline" ghost) + `buttonStyle`; `as` + `wrapperStyle` + `dim` reproduce
// a caller's exact wrapper. Defaults match the original hand-rolled controls so no
// existing surface changes.

import type { CSSProperties, ReactNode } from "react";
import { CaretDown } from "@phosphor-icons/react";
import { Popover } from "@/components/ui/Popover";
import { buttonClasses } from "@/components/arc/button/button";
import "./SplitButton.css";

export type SplitButtonTone = "coral" | "success" | "neutral";

// Flat slab via the arc Button's ink/slab token override (same pattern as every
// other coral CTA in the catalogue — the Button itself is untouched).
const TONE_TOKENS: Record<SplitButtonTone, CSSProperties> = {
  coral: { ["--foreground" as string]: "var(--agent-coral-deep)", ["--background" as string]: "#fff" },
  success: { ["--foreground" as string]: "var(--agent-success)", ["--background" as string]: "#fff" },
  neutral: {},
};

const DIVIDER = "1px solid rgba(255,255,255,0.32)";

type BaseProps = {
  label: ReactNode;
  icon?: ReactNode;
  onClick: () => void;
  /** Slab tone. When set it forces the arc "primary" variant with the tone fill. */
  tone?: SplitButtonTone;
  /** Explicit arc variant when no `tone` is given (e.g. the hub ghost = "outline"). */
  variant?: "primary" | "outline";
  /** Extra style merged onto the primary button, last (e.g. a caller's tokens). */
  buttonStyle?: CSSProperties;
  size?: "sm" | "md";
  disabled?: boolean;
  /** Render just the primary button, no caret/menu. */
  solo?: boolean;
  caretLabel?: string;
  /** Extra class on the wrapper (e.g. the caller's responsive-layout hook). */
  className?: string;
  /** Wrapper element — some callers rely on a div with their class/CSS. */
  as?: "span" | "div";
  /** Extra style merged onto the wrapper (e.g. flexShrink). */
  wrapperStyle?: CSSProperties;
  /** Dim the whole control to 0.5 when disabled. Default true; hub passes false. */
  dim?: boolean;
};

type MenuMode = { menu: (close: () => void) => ReactNode; caretExpanded?: never; onCaretClick?: never; caret?: never };
type ControlledMode = { onCaretClick: () => void; caretExpanded: boolean; menu?: never; caret?: never };
type SuppliedMode = { caret: ReactNode; menu?: never; onCaretClick?: never; caretExpanded?: never };
type SoloMode = { menu?: never; onCaretClick?: never; caretExpanded?: never; caret?: never };

export function SplitButton(props: BaseProps & (MenuMode | ControlledMode | SuppliedMode | SoloMode)) {
  const {
    label, icon, onClick, tone, variant, buttonStyle, size = "sm",
    disabled = false, solo = false, caretLabel = "More actions", className,
    as: Wrapper = "span", wrapperStyle, dim = true,
  } = props;

  const slab = tone != null ? TONE_TOKENS[tone] : undefined;
  const arcVariant = slab ? "primary" : (variant ?? "primary");
  const base = buttonClasses({ variant: arcVariant, size });

  const supplied = "caret" in props && props.caret != null;
  const menu = "menu" in props ? props.menu : undefined;
  const controlled = "onCaretClick" in props && typeof props.onCaretClick === "function";

  const primary = (
    <button
      type="button"
      className={`${base} split-btn-primary`}
      style={{ gap: 5, ...(solo ? {} : { borderTopRightRadius: 0, borderBottomRightRadius: 0 }), ...(slab ?? {}), ...buttonStyle }}
      onClick={onClick}
      disabled={disabled}
    >
      {icon}{icon ? " " : null}{label}
    </button>
  );

  const caretBtn = (
    <button
      type="button"
      className={`${base} split-btn-caret`}
      style={{ ...(slab ?? {}), ...buttonStyle, borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderLeft: DIVIDER, padding: "0 7px" }}
      disabled={disabled}
      aria-label={caretLabel}
      aria-expanded={controlled ? (props as ControlledMode).caretExpanded : undefined}
      onClick={controlled ? (props as ControlledMode).onCaretClick : undefined}
    >
      <CaretDown size={13} weight="bold" />
    </button>
  );

  return (
    <Wrapper
      className={`split-btn${className ? ` ${className}` : ""}`}
      style={{ display: "inline-flex", ...(dim ? { opacity: disabled ? 0.5 : 1 } : null), ...wrapperStyle }}
    >
      {primary}
      {!solo && (
        supplied ? (props as SuppliedMode).caret
          : menu
            // A disabled caret must not open — render it bare (the Popover anchor
            // would otherwise still toggle on click).
            ? (disabled ? caretBtn : <Popover preset="menu" placement="bottom-end" trigger={caretBtn}>{(close) => menu(close)}</Popover>)
            : caretBtn
      )}
    </Wrapper>
  );
}
