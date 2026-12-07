"use client";

// The discreet Current / Future Glass appearance switch. Rendered by a page ONLY
// when the server has already confirmed the viewer is the authorised account
// (getExperimentalAppearanceState().authorized) — this component is presentation
// only and is NOT the security boundary. Toggling calls the server action (which
// re-checks authorisation and writes the per-account preference), then refreshes
// so the server re-renders the page in the chosen appearance. An immediate,
// reliable way back to the current appearance is always one click away.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sparkle } from "@phosphor-icons/react";
import { setExperimentalAppearanceAction } from "@/app/actions/experimental-appearance";

export function ExperimentalAppearanceSwitch({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [optimistic, setOptimistic] = useState(enabled);

  function choose(next: boolean) {
    if (next === optimistic || pending) return;
    setOptimistic(next);
    startTransition(async () => {
      const res = await setExperimentalAppearanceAction(next);
      if (!res.ok) setOptimistic(enabled); // revert on denial
      router.refresh();
    });
  }

  return (
    <div
      role="group"
      aria-label="Appearance"
      title="Experimental appearance (visible only to you)"
      style={{
        display: "inline-flex", alignItems: "center", gap: 2, padding: 3,
        borderRadius: "var(--agent-radius-pill, 999px)",
        border: "0.5px solid var(--agent-border-subtle)",
        background: "var(--agent-surface-glass, rgba(255,255,255,0.5))",
        backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)",
        opacity: pending ? 0.75 : 1, transition: "opacity 120ms ease",
      }}
    >
      <Seg on={!optimistic} onClick={() => choose(false)}>Current</Seg>
      <Seg on={optimistic} onClick={() => choose(true)}>
        <Sparkle size={12} weight={optimistic ? "fill" : "regular"} style={{ marginRight: 5, verticalAlign: "-1px" }} />
        Future Glass
      </Seg>
    </div>
  );
}

function Seg({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className="agent-focusable"
      style={{
        height: 26, padding: "0 12px", borderRadius: "var(--agent-radius-pill, 999px)",
        border: 0, cursor: "pointer", whiteSpace: "nowrap",
        fontSize: "var(--agent-text-caption, 12px)", fontWeight: 600,
        letterSpacing: "-0.005em",
        color: on ? "var(--agent-text-primary)" : "var(--agent-text-muted)",
        background: on ? "var(--agent-surface-elevated, #fff)" : "transparent",
        boxShadow: on ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
        transition: "color 120ms ease, background 120ms ease",
      }}
    >
      {children}
    </button>
  );
}
