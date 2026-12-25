"use client";

import { useState, useEffect } from "react";

import { hasAlerts, enableAlerts, pushSupported } from "@/components/agent/installation";

export function AnalyticsNotifCta() {
  const [status, setStatus] = useState<"hidden" | "idle" | "asking" | "done" | "denied" | "error">("hidden");

  useEffect(() => {
    if (!pushSupported() || !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) return;
    let live = true;
    void hasAlerts({id:"staff"}).then(on => { if (live && !on) setStatus("idle"); }).catch(()=>{});
    return () => { live=false; };
  }, []);

  async function subscribe() {
    setStatus("asking");
    try {
      const ok = await enableAlerts({id:"staff"},process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "");
      setStatus(ok ? "done" : "denied");
    } catch {
      setStatus("error");
    }
  }

  if (status === "hidden" || status === "denied") return null;

  if (status === "done") {
    return (
      <span style={{
        fontSize: 11, fontWeight: 600, padding: "5px 10px", borderRadius: 99,
        background: "var(--agent-success-bg)", color: "var(--agent-success)",
        flexShrink: 0,
      }}>
        ✓ Alerts on
      </span>
    );
  }

  return (
    <button
      onClick={subscribe}
      disabled={status === "asking"}
      style={{
        fontSize: 11, fontWeight: 600,
        padding: "5px 10px", borderRadius: 99,
        background: "rgba(255,138,101,0.12)",
        color: "var(--agent-coral-deep)",
        border: "1px solid rgba(255,138,101,0.25)",
        cursor: "pointer",
        flexShrink: 0,
        whiteSpace: "nowrap",
        opacity: status === "asking" ? 0.6 : 1,
      }}
    >
      {status === "asking" ? "Setting up…" : status === "error" ? "Retry alerts" : "🔔 Enable alerts"}
    </button>
  );
}
