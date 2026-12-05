"use client";

// One compare pane, rendered standalone so it can be embedded in an <iframe>.
// ?id=<registry id>&side=current|proposed&state=<stateId>&theme=light|dark
// `current`  -> the real existing component (from the /dev/sheets registry).
// `proposed` -> the real intended GlassDrawer implementation (from _proposed).
// Both use the SAME safe fixture for the given state, so the comparison is
// byte-for-byte on identical data. Every handler is a no-op: nothing mutates.

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { REGISTRY } from "@/app/dev/sheets/_registry";
import { PROPOSED } from "../_proposed/registry";

export default function CompareFrame() {
  const sp = useSearchParams();
  const id = sp.get("id") ?? "";
  const side = sp.get("side") === "proposed" ? "proposed" : "current";
  const dark = sp.get("theme") === "dark";

  const entry = REGISTRY.find((e) => e.id === id);
  const proposed = PROPOSED[id];
  const stateId = sp.get("state") || entry?.states[0]?.id || "default";

  // usePortalTheme (used by GlassDrawer + the canonical primitives) reads
  // data-theme on <html> for dark mode and on .agent-shell-root for the hue.
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "sunset";
    return () => { document.documentElement.removeAttribute("data-theme"); };
  }, [dark]);

  const noop = () => {};

  let content: React.ReactNode = null;
  let error: string | null = null;
  if (side === "current") {
    if (!entry) error = `No registry entry for "${id}"`;
    else { try { content = entry.render({ open: true, stateId, onClose: noop }); } catch (e) { error = `current render threw: ${(e as Error).message}`; } }
  } else {
    if (!proposed) error = `No proposed implementation for "${id}" yet`;
    else { try { content = proposed.render({ open: true, stateId, onClose: noop }); } catch (e) { error = `proposed render threw: ${(e as Error).message}`; } }
  }

  return (
    <div
      className="agent-shell-root"
      data-theme="sunset"
      style={{ position: "fixed", inset: 0, overflow: "hidden", background: dark ? "#0b0e14" : "#e9edf3" }}
    >
      {/* Aurora so glass surfaces have something real to refract (mirrors the app). */}
      <div aria-hidden style={{ position: "absolute", inset: "-20%", pointerEvents: "none", filter: "blur(22px)", opacity: dark ? 0.5 : 0.9, background:
        "radial-gradient(42% 42% at 22% 26%, rgba(255,138,101,0.5), transparent 70%), radial-gradient(40% 40% at 82% 20%, rgba(124,131,255,0.4), transparent 72%), radial-gradient(48% 48% at 74% 86%, rgba(97,186,255,0.38), transparent 72%)" }} />
      {error ? (
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", padding: 24, textAlign: "center", color: dark ? "#9aa4b2" : "#64748b", fontFamily: "ui-sans-serif,system-ui,sans-serif", fontSize: 13 }}>
          {error}
        </div>
      ) : content}
    </div>
  );
}
