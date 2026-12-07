"use client";

// GlassFilterCheck — a filter option rendered with the AUTHENTIC Future Glass
// checkbox (the real WebGL material engine, app/dev/futureglass/liquid-glass/
// controls/Checkbox), used only by the experimental "Future Glass" appearance of
// the Updates feed. It is dynamically imported (ssr:false) by CommsActivityFeed
// and only ever rendered in FG mode, so the glass engine + @ui-sdk ship in a
// separate chunk that no other user or page ever downloads.
//
// Responsible integration:
//  - The engine is a SINGLE shared WebGL2 context (controls/glass/runtime.ts) with
//    an IntersectionObserver that culls offscreen/collapsed controls and an rAF
//    loop that stops completely at rest — so many checkboxes cost one context and
//    no idle work.
//  - Theme syncs automatically (the runtime reads the nearest data-theme).
//  - Intentional fallback: when WebGL2 is unavailable OR reduced transparency is
//    requested, we render the canonical production FilterCheckbox instead (the
//    glass canvas would otherwise be blank). The label is drawn by us with
//    --agent-* tokens (the kit's own label uses Tailwind `dark:` which keys off
//    class="dark", not the agent app's data-theme, so it would not theme-sync).

import { useEffect, useState } from "react";
import { FilterCheckbox } from "@/components/ui/FilterCheckbox";
import { Checkbox as GlassCheckbox } from "@/app/dev/futureglass/liquid-glass/controls/Checkbox";

let webgl2: boolean | null = null;
function hasWebGL2(): boolean {
  if (webgl2 !== null) return webgl2;
  try {
    webgl2 = !!document.createElement("canvas").getContext("webgl2");
  } catch {
    webgl2 = false;
  }
  return webgl2;
}

export default function GlassFilterCheck({
  option,
  checked,
  onToggle,
}: {
  option: { key: string; label: string };
  checked: boolean;
  onToggle: () => void;
}) {
  // Decide on the client (WebGL2 + reduced-transparency are only knowable there).
  const [glass, setGlass] = useState<boolean | null>(null);
  const [coral, setCoral] = useState("#FF6B4A");

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-transparency: reduce)").matches;
    setGlass(hasWebGL2() && !reduce);
    const c = getComputedStyle(document.documentElement).getPropertyValue("--agent-coral").trim();
    if (c) setCoral(c);
  }, []);

  // Until we've decided (and in the fallback case), the production checkbox — never
  // a blank box. Keeps information + interaction parity regardless of WebGL.
  if (glass !== true) {
    return <FilterCheckbox checked={checked} label={option.label} onChange={onToggle} />;
  }

  return (
    <div className="cf-fg-check agent-hover-row" style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 8px", borderRadius: 8 }}>
      {/* The real glass box. Its own label is omitted (Tailwind dark: wouldn't
          theme-sync here); we render the label ourselves below. */}
      <GlassCheckbox checked={checked} onChange={() => onToggle()} label="" color={coral} size="sm" />
      <span
        onClick={onToggle}
        style={{ flex: 1, minWidth: 0, cursor: "pointer", userSelect: "none", fontSize: 13, fontWeight: 500, color: "var(--agent-text-primary)", lineHeight: 1.3 }}
      >
        {option.label}
      </span>
    </div>
  );
}
