"use client";

// THROWAWAY /dev preview for critique #292 (soft-edge fade sweep).
// Purpose: show the shared useVerticalEdgeFade() soft-edge treatment on example
// scroll surfaces (menu, long list, search results) in light + dark, before the
// app-wide rollout, so the founder can react to the rendered result.
// Delete trigger: once #292 is rolled out to the real surfaces and signed off.
//
// The real, reusable tool is lib/agent/use-edge-fade.ts → useVerticalEdgeFade();
// this page only demonstrates it.

import { useState } from "react";
import { useVerticalEdgeFade } from "@/lib/agent/use-edge-fade";

type Theme = "light" | "dark";

const T = {
  light: {
    page: "#f4f2ef", ink: "#1f2430", sub: "#6b7280",
    surface: "#ffffff", border: "rgba(0,0,0,0.08)", rowBorder: "rgba(0,0,0,0.05)",
    rowHover: "rgba(0,0,0,0.035)", chipBg: "rgba(0,0,0,0.04)", accent: "#FF6B4A",
  },
  dark: {
    page: "#0d0f12", ink: "#e8eaed", sub: "#9aa0a8",
    surface: "#191b1f", border: "rgba(255,255,255,0.10)", rowBorder: "rgba(255,255,255,0.06)",
    rowHover: "rgba(255,255,255,0.05)", chipBg: "rgba(255,255,255,0.06)", accent: "#FF6B4A",
  },
} as const;

const MENU_ROWS = Array.from({ length: 16 }, (_, i) => `Menu option ${i + 1}`);
const SEARCH_ROWS = Array.from({ length: 20 }, (_, i) => ({
  title: `Result ${i + 1}`,
  sub: `Secondary line for result ${i + 1}`,
}));

// A scroll surface: opaque card (provides the colour the fade dissolves TO) with
// an inner masked scroller. `fade=false` renders the current hard-edge look.
function FadeCard({
  theme, fade, height, children, label,
}: { theme: Theme; fade: boolean; height: number; children: React.ReactNode; label: string }) {
  const c = T[theme];
  const { ref, onScroll, mask } = useVerticalEdgeFade();
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.04em", textTransform: "uppercase", color: c.sub, marginBottom: 7 }}>{label}</div>
      <div style={{ background: c.surface, border: `1px solid ${c.border}`, borderRadius: 12, overflow: "hidden" }}>
        <div
          ref={fade ? ref : undefined}
          onScroll={fade ? onScroll : undefined}
          style={{
            height, overflowY: "auto", padding: 5,
            maskImage: fade ? mask : undefined,
            WebkitMaskImage: fade ? mask : undefined,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function MenuList({ theme }: { theme: Theme }) {
  const c = T[theme];
  return (
    <>
      {MENU_ROWS.map((r, i) => (
        <div key={r} style={{ padding: "9px 11px", borderRadius: 8, fontSize: 13.5, color: c.ink, borderBottom: i < MENU_ROWS.length - 1 ? `1px solid ${c.rowBorder}` : undefined }}>
          {r}
        </div>
      ))}
    </>
  );
}

function SearchList({ theme }: { theme: Theme }) {
  const c = T[theme];
  return (
    <>
      {SEARCH_ROWS.map((r, i) => (
        <div key={r.title} style={{ display: "flex", alignItems: "center", gap: 11, padding: "9px 11px", borderBottom: i < SEARCH_ROWS.length - 1 ? `1px solid ${c.rowBorder}` : undefined }}>
          <div style={{ width: 30, height: 30, borderRadius: "50%", background: c.chipBg, flexShrink: 0 }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: c.ink }}>{r.title}</div>
            <div style={{ fontSize: 11.5, color: c.sub }}>{r.sub}</div>
          </div>
        </div>
      ))}
    </>
  );
}

export default function ScrollFadeDemoPage() {
  const [theme, setTheme] = useState<Theme>("light");
  const c = T[theme];
  return (
    <div style={{ minHeight: "100dvh", background: c.page, color: c.ink, padding: "40px 28px", transition: "background 180ms ease, color 180ms ease" }}>
      <div style={{ maxWidth: 940, margin: "0 auto" }}>
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 6 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>Soft-edge fade</h1>
            <p style={{ margin: "6px 0 0", fontSize: 14, color: c.sub, maxWidth: 560, lineHeight: 1.5 }}>
              Critique #292 preview. A long list dissolves at its edges instead of ending on a hard line.
              The bottom fades when there is more below; scroll down and the top fades in too. It reaches a
              hard edge only once you are at the very end, and shows no fade when nothing overflows.
            </p>
          </div>
          <div style={{ display: "inline-flex", border: `1px solid ${c.border}`, borderRadius: 10, overflow: "hidden", flexShrink: 0 }}>
            {(["light", "dark"] as Theme[]).map((t) => (
              <button
                key={t}
                onClick={() => setTheme(t)}
                style={{
                  padding: "8px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer", border: "none",
                  background: theme === t ? c.accent : "transparent",
                  color: theme === t ? "#fff" : c.sub, textTransform: "capitalize",
                }}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <p style={{ fontSize: 12.5, color: c.sub, margin: "18px 0 10px" }}>Tip: scroll each list down to see the top edge fade in.</p>

        {/* Dropdown menu — before vs after */}
        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 12px" }}>Dropdown menu</h2>
          <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
            <FadeCard theme={theme} fade={false} height={240} label="Before — hard edge"><MenuList theme={theme} /></FadeCard>
            <FadeCard theme={theme} fade height={240} label="After — soft fade"><MenuList theme={theme} /></FadeCard>
          </div>
        </section>

        {/* Search results — before vs after */}
        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 12px" }}>Search results</h2>
          <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
            <FadeCard theme={theme} fade={false} height={300} label="Before — hard edge"><SearchList theme={theme} /></FadeCard>
            <FadeCard theme={theme} fade height={300} label="After — soft fade"><SearchList theme={theme} /></FadeCard>
          </div>
        </section>

        {/* No-overflow case — proves the fade stays off when there's nothing to scroll */}
        <section>
          <h2 style={{ fontSize: 15, fontWeight: 700, margin: "0 0 12px" }}>Short list (no overflow → no fade)</h2>
          <div style={{ maxWidth: 440 }}>
            <FadeCard theme={theme} fade height={240} label="After — nothing to fade">
              <>
                {MENU_ROWS.slice(0, 4).map((r) => (
                  <div key={r} style={{ padding: "9px 11px", fontSize: 13.5, color: c.ink }}>{r}</div>
                ))}
              </>
            </FadeCard>
          </div>
        </section>
      </div>
    </div>
  );
}
