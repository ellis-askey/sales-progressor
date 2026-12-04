"use client";

// Canonical info affordance: a quiet circled-i button that reveals a short tip
// popover. Muted grey at rest, warming to a faint primary (coral) on hover via
// the App Colour token so it follows a custom brand colour. The tip itself is
// the canonical AnchoredPanel popover. Pass the tip body as children.
//
// Use this anywhere a small inline explainer is needed, rather than rolling a
// new "(i)". First consumer: the dictation mic's spoken-punctuation cheatsheet.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnchoredPanel } from "@/components/ui/Popover";
import type { Placement } from "@/lib/agent/use-anchored-position";

const INFOTIP_CSS = `
.ui-infotip-btn{border:0;background:transparent;cursor:pointer;padding:5px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;color:var(--agent-text-muted,#9a8a7f);opacity:.6;transition:background .15s ease,opacity .15s ease,color .15s ease;}
.ui-infotip-btn:hover{opacity:1;color:var(--agent-coral-deep,#FF6B4A);background:color-mix(in srgb, currentColor 12%, transparent);}
.ui-infotip-body{padding:11px 13px;}
`;

function useInfoTipCss() {
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (document.getElementById("ui-infotip-css")) return;
    const el = document.createElement("style");
    el.id = "ui-infotip-css";
    el.textContent = INFOTIP_CSS;
    document.head.appendChild(el);
  }, []);
}

function InfoGlyph({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 8h.01" />
    </svg>
  );
}

export function InfoTip({
  children,
  label = "More info",
  size = 15,
  placement = "top-end",
  width = 244,
}: {
  children: ReactNode;
  /** Accessible name / tooltip for the button. */
  label?: string;
  size?: number;
  placement?: Placement;
  width?: number;
}) {
  useInfoTipCss();
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <span ref={ref} style={{ display: "inline-flex" }}>
      <button type="button" className="ui-infotip-btn" aria-label={label} title={label}
        onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((v) => !v)}>
        <InfoGlyph size={size} />
      </button>
      <AnchoredPanel anchorRef={ref} open={open} onClose={() => setOpen(false)} placement={placement} width={width} bare zIndex={2200}>
        <div className="ui-infotip-body">{children}</div>
      </AnchoredPanel>
    </span>
  );
}
