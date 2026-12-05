"use client";

// Tile — the framed, captioned surface every component on /dev/futureglass sits
// in. Pulled out of page.tsx into its own standalone component (it is NOT a
// catalogued card-lab surface; it is bespoke to this showroom). Skinned with the
// app's --agent-* tokens so it follows our own light/dark mode (data-theme),
// not the OS media query.

import type { ReactNode } from "react";

export type TileProps = {
  /** Sequence number shown in the caption (omit to hide). */
  n?: number;
  name: string;
  /** The one-word verb the kit's docs give each component (press, merge, ...). */
  verb: string;
  blurb: string;
  children: ReactNode;
  /** Extra classes for the demo area (e.g. a taller min-height). */
  className?: string;
};

export function Tile({ n, name, verb, blurb, children, className = "" }: TileProps) {
  return (
    <section
      className="flex flex-col overflow-hidden rounded-[22px] border backdrop-blur-sm"
      style={{
        background: "var(--agent-surface-glass, rgba(255,255,255,0.55))",
        borderColor: "var(--agent-border-subtle, rgba(0,0,0,0.07))",
        boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
      }}
    >
      <div className={`relative grid min-h-[220px] flex-1 place-items-center p-7 ${className}`}>{children}</div>
      <footer className="px-5 py-3.5" style={{ borderTop: "1px solid var(--agent-border-subtle, rgba(0,0,0,0.06))" }}>
        <div className="flex items-baseline gap-2">
          {n !== undefined && (
            <span className="text-[11px] font-semibold tabular-nums" style={{ color: "var(--agent-text-muted)" }}>
              {String(n).padStart(2, "0")}
            </span>
          )}
          <h3 className="text-[15px] font-semibold" style={{ color: "var(--agent-text-primary)" }}>
            {name}
          </h3>
          <span className="text-[11px] font-medium uppercase tracking-wide text-[#3291FF]">{verb}</span>
        </div>
        <p className="mt-0.5 text-[13px] leading-snug" style={{ color: "var(--agent-text-secondary)" }}>
          {blurb}
        </p>
      </footer>
    </section>
  );
}

export default Tile;
