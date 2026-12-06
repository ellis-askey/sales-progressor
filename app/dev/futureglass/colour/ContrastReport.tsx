"use client";

// ContrastReport.tsx — section 14. Measures the ACTUAL rendered colours (not the
// source hexes) by probing resolved token values from the DOM, compositing any
// translucent tint over its surface, and grading against WCAG 2.2 AA. Recomputes
// whenever the philosophy, theme or playground multipliers change (via `sig`).

import { useEffect, useRef, useState } from "react";
import { parseRGB, over, contrast, grade } from "./colour-data";

// token → probe; we read each token's resolved colour once, then pair in JS.
const PROBE = [
  "--cc-text", "--cc-text-2", "--cc-text-3", "--cc-meta", "--cc-primary-fg", "--cc-link",
  "--cc-ok", "--cc-warn", "--cc-err", "--cc-info", "--cc-attn", "--cc-focus",
  "--cc-surface", "--cc-primary-bg", "--cc-ok-bg", "--cc-warn-bg", "--cc-err-bg", "--cc-info-bg", "--cc-attn-bg",
];

type Pair = { label: string; fg: string; bg: string; onTint?: string; large?: boolean };
const PAIRS: Pair[] = [
  { label: "Primary text", fg: "--cc-text", bg: "--cc-surface" },
  { label: "Secondary text", fg: "--cc-text-2", bg: "--cc-surface" },
  { label: "Tertiary text", fg: "--cc-text-3", bg: "--cc-surface" },
  { label: "Metadata", fg: "--cc-meta", bg: "--cc-surface" },
  { label: "Link", fg: "--cc-link", bg: "--cc-surface" },
  { label: "Primary action label", fg: "--cc-primary-fg", bg: "--cc-primary-bg" },
  { label: "Focus ring (non-text)", fg: "--cc-focus", bg: "--cc-surface", large: true },
  { label: "Success text", fg: "--cc-ok", bg: "--cc-surface" },
  { label: "Warning text", fg: "--cc-warn", bg: "--cc-surface" },
  { label: "Error text", fg: "--cc-err", bg: "--cc-surface" },
  { label: "Information text", fg: "--cc-info", bg: "--cc-surface" },
  { label: "Attention text", fg: "--cc-attn", bg: "--cc-surface" },
  { label: "Success on its tint", fg: "--cc-ok", bg: "--cc-surface", onTint: "--cc-ok-bg" },
  { label: "Warning on its tint", fg: "--cc-warn", bg: "--cc-surface", onTint: "--cc-warn-bg" },
  { label: "Error on its tint", fg: "--cc-err", bg: "--cc-surface", onTint: "--cc-err-bg" },
];

function rgbStr(c: [number, number, number]) { return `rgb(${c[0]},${c[1]},${c[2]})`; }

export function ContrastReport({ sig }: { sig: string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [rows, setRows] = useState<{ label: string; ratio: number; g: string; large?: boolean }[]>([]);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    // Normalise whatever getComputedStyle returns (rgb / oklch / color(srgb …),
    // depending on how the engine serialises a resolved color-mix) through a
    // canvas, which always serialises to #hex or rgba() that parseRGB handles.
    const cv = document.createElement("canvas").getContext("2d");
    const norm = (s: string) => { if (!cv) return s; cv.fillStyle = "#000"; cv.fillStyle = s; return cv.fillStyle; };
    const read: Record<string, string> = {};
    PROBE.forEach((t) => {
      const el = root.querySelector<HTMLElement>(`[data-tok="${t}"]`);
      if (el) read[t] = norm(getComputedStyle(el).color);
    });
    const surfaceRGB = (() => { const c = parseRGB(read["--cc-surface"] || "rgb(255,255,255)"); return [c[0], c[1], c[2]] as [number, number, number]; })();
    const next = PAIRS.map((p) => {
      let bgStr = read[p.bg] || rgbStr(surfaceRGB);
      if (p.onTint) {
        const tint = parseRGB(read[p.onTint] || "rgba(0,0,0,0)");
        const base = parseRGB(read[p.bg] || rgbStr(surfaceRGB));
        bgStr = rgbStr(over(tint, [base[0], base[1], base[2], 1]));
      }
      const ratio = contrast(read[p.fg] || "rgb(0,0,0)", bgStr);
      return { label: p.label, ratio, g: grade(ratio, p.large), large: p.large };
    });
    setRows(next);
  }, [sig]);

  const fails = rows.filter((r) => r.g === "fail").length;

  return (
    <div>
      {/* hidden probes — resolve each token to an rgb() we can measure */}
      <div ref={ref} aria-hidden style={{ position: "absolute", width: 0, height: 0, overflow: "hidden", opacity: 0, pointerEvents: "none" }}>
        {PROBE.map((t) => <span key={t} data-tok={t} style={{ color: `var(${t})` }}>.</span>)}
      </div>

      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginBottom: "var(--sp-related)", flexWrap: "wrap" }}>
        <p className="cc-tok-use" style={{ maxWidth: 560 }}>
          Measured on the rendered colours, translucent tints composited over their surface. AA needs 4.5:1 for normal text, 3:1 for large text and non-text controls. Compliance is the floor, not the target — faint-but-passing is still a defect.
        </p>
        <span className="cc-status" style={{ color: fails ? "var(--cc-err)" : "var(--cc-ok)", fontWeight: 600 }}>
          {fails ? `${fails} below AA` : "All pairs clear AA"}
        </span>
      </div>

      <div className="cc-surface" style={{ padding: "var(--sp-card)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: "4px var(--sp-gutter)" }}>
        {rows.map((r) => {
          const cls = r.g === "pass" ? "cc-ratio-pass" : r.g === "aa" ? "cc-ratio-aa" : "cc-ratio-fail";
          const tag = r.g === "pass" ? "AAA" : r.g === "aa" ? "AA" : "Fail";
          return (
            <div key={r.label} style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, padding: "5px 0", borderBottom: "1px solid var(--cc-hair)" }}>
              <span className="cc-secondary" style={{ color: "var(--cc-text)" }}>{r.label}</span>
              <span style={{ display: "inline-flex", gap: 8, alignItems: "baseline" }}>
                <span className="cc-tnum cc-meta">{r.ratio.toFixed(1)}:1</span>
                <span className={cls} style={{ fontSize: 11, minWidth: 30, textAlign: "right" }}>{tag}</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
