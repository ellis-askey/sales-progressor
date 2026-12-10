"use client";

import { useState, useRef, useEffect, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { calculateRiskScore, RISK_CONFIG, type RiskLevel } from "@/lib/services/risk";
import type { HealthRaw } from "@/components/transactions/TransactionTable";
import { Tooltip } from "@/components/ui/Popover";
import { AnimatedTick } from "@/components/ui/AnimatedTick";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import { TrendUp, Eye, Warning, CircleDashed, Handshake, Check, X } from "@phosphor-icons/react";

// Icon + text colour per risk level, matching the "On hold" status marker style
// (RowMarker in TransactionRowView) — no pill. The popover is unchanged.
const RISK_MARK: Record<RiskLevel, { icon: typeof Eye; color: string }> = {
  low:       { icon: TrendUp,      color: "var(--agent-success)" },
  medium:    { icon: Eye,          color: "var(--agent-warning)" },
  high:      { icon: Warning,      color: "var(--agent-danger)" },
  no_data:   { icon: CircleDashed, color: "var(--agent-text-muted)" },
  exchanged: { icon: Handshake,    color: "var(--agent-success)" },
};

function buildInput(raw: HealthRaw) {
  return {
    onTrack: raw.onTrack ?? "unknown",
    escalatedTaskCount: raw.escalatedTasks,
    overdueTaskCount: raw.pendingOverdueTasks,
    daysSinceLastActivity: raw.lastActivityAt
      ? Math.floor((Date.now() - new Date(raw.lastActivityAt).getTime()) / 86400000)
      : null,
    daysStuckOnMilestone: raw.daysStuckOnMilestone,
    awaitingDeposit: raw.awaitingDeposit, // critique #15
    inChain: raw.inChain,
    exchanged: raw.exchanged, // critique 2026-10-02 — exchanged → "Exchanged" pill
  } as const;
}

export function RiskBadgeWithPopover({ raw, futureGlass = false }: { raw: HealthRaw; futureGlass?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const triggerRectRef = useRef<DOMRect | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { theme } = usePortalTheme();

  const SAFE = 12;

  function scheduleClose() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), 100);
  }
  function cancelClose() {
    if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; }
  }
  // Clamp left so the popover stays in-viewport when the trigger sits in the
  // rightmost column. The popover is 230–270px wide; if anchoring to r.left
  // would push it off the right edge, right-anchor it instead.
  function clampLeft(r: DOMRect): number {
    const POPOVER_MAX_W = 270;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1024;
    let left = r.left;
    if (left + POPOVER_MAX_W + SAFE > vw) left = Math.max(SAFE, r.right - POPOVER_MAX_W);
    return left;
  }
  function openPopover() {
    cancelClose();
    if (!open && ref.current) {
      const r = ref.current.getBoundingClientRect();
      triggerRectRef.current = r;
      // Provisional position (below the trigger). The layout effect measures
      // the rendered popover and flips it above / clamps it so it can never
      // spill off the bottom or top — matters on the last row and on short
      // mobile / tablet viewports.
      setPos({ top: r.bottom + 4, left: clampLeft(r) });
    }
    setOpen(true);
  }

  // Vertical placement, measured not guessed: prefer below, flip above when
  // below would overflow the bottom, and clamp into view if neither fits
  // (very short viewport). Runs before paint, so there's no visible jump.
  useLayoutEffect(() => {
    if (!open || !popoverRef.current || !triggerRectRef.current) return;
    const h = popoverRef.current.offsetHeight;
    const r = triggerRectRef.current;
    const vh = typeof window !== "undefined" ? window.innerHeight : 768;
    const below = r.bottom + 4;
    const above = r.top - 4 - h;
    let top: number;
    if (below + h + SAFE <= vh) top = below;        // fits below
    else if (above >= SAFE) top = above;            // fits above
    else top = Math.max(SAFE, vh - h - SAFE);       // clamp into view
    setPos((p) => (p && Math.abs(p.top - top) > 0.5 ? { ...p, top } : p));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (futureGlass) return;
    function handle(e: MouseEvent) {
      const t = e.target as Node;
      if (ref.current?.contains(t)) return;
      if (popoverRef.current?.contains(t)) return;
      setOpen(false);
    }
    function handleScroll() { setOpen(false); }
    document.addEventListener("mousedown", handle);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("mousedown", handle);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [futureGlass]);

  const risk = calculateRiskScore(buildInput(raw));
  const cfg = RISK_CONFIG[risk.level];
  const mk = RISK_MARK[risk.level];
  const MkIcon = mk.icon;
  const triggered = risk.factors.filter((f) => f.triggered);

  if (futureGlass) return <Tooltip neutral placement="bottom-start" triggerLabel={cfg.label + " risk details"} content={
    <div className="fg-files-inspect" role="region" aria-label="Risk details">
      <strong>{cfg.label}</strong>
      {risk.level === "exchanged" ? <small>Contracts exchanged</small> : risk.level === "no_data" ? <small>Not enough information to assess risk.</small> : <>
        <small>Risk score {risk.score} of 100</small>
        <ol>{[...triggered, ...risk.factors.filter((factor) => !factor.triggered)].map((factor, index) => (
          <li key={factor.label} data-triggered={factor.triggered || undefined} style={{ animationDelay: `${index * 18}ms` }}>
            {factor.triggered ? <Warning size={13} /> : <AnimatedTick size={13} delayMs={index * 18} />}
            <span><strong>{factor.label === "No recent activity" && !factor.triggered ? "Activity" : factor.label === "No recent step completed" && !factor.triggered ? "Milestone progress" : factor.label}</strong><small>{factor.detail}</small></span>
          </li>
        ))}</ol>
      </>}
    </div>
  }>
    <span className="fg-files-risk-trigger" style={{ color: mk.color }}><MkIcon size={13} weight="fill" />{cfg.label}</span>
  </Tooltip>;

  return (
    <div
      ref={ref}
      className="relative inline-block"
      onMouseEnter={openPopover}
      onMouseLeave={scheduleClose}
    >
      <button
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); openPopover(); }}
        className="inline-flex items-center"
        style={{ cursor: "default", background: "none", border: "none", padding: 0, color: mk.color }}
      >
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 600, color: mk.color }}>
          <MkIcon size={13} weight="fill" /> {cfg.label}
        </span>
      </button>

      {open && pos && typeof document !== "undefined" && createPortal(
        <div
          ref={popoverRef}
          data-theme={theme}
          className="agent-dropdown-in"
          onClick={(e) => e.stopPropagation()}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          style={{
            position: "fixed",
            top: pos.top, left: pos.left,
            zIndex: 9999,
            background: "rgba(255,255,255,0.72)",
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
            borderRadius: 12,
            padding: 12,
            boxShadow: "0 8px 40px rgba(0,0,0,0.14)",
            border: "0.5px solid rgba(255,255,255,0.60)",
            minWidth: 230, maxWidth: 270,
            // Last-resort cap so a tall popover on a very short viewport scrolls
            // inside itself rather than spilling off-screen.
            maxHeight: "calc(100vh - 24px)",
            overflowY: "auto",
          }}
        >
          {/* Score header */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <span className={cfg.color} style={{ fontSize: 12, fontWeight: 600 }}>{cfg.label}</span>
            {risk.level !== "exchanged" && (
              <span style={{ fontSize: 11, color: "var(--agent-text-muted)" }}>{risk.score}/100</span>
            )}
          </div>

          {risk.level === "exchanged" ? (
            <p style={{ margin: 0, fontSize: 12, color: "var(--agent-success)", display: "flex", alignItems: "flex-start", gap: 6, lineHeight: 1.4 }}>
              <Check size={13} weight="bold" aria-hidden style={{ marginTop: 1, flexShrink: 0 }} />
              Contracts exchanged. This sale is legally committed.
            </p>
          ) : triggered.length === 0 ? (
            <p style={{ margin: 0, fontSize: 12, color: "var(--agent-success)", display: "flex", alignItems: "center", gap: 6 }}>
              <Check size={13} weight="bold" aria-hidden />
              No flags. All checks healthy.
            </p>
          ) : (
            <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 6 }}>
              {risk.factors.map((f) => (
                <li key={f.label} style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                  <span aria-hidden style={{
                    marginTop: 2, flexShrink: 0,
                    display: "inline-flex",
                    color: f.triggered ? "var(--agent-danger)" : "var(--agent-success)",
                  }}>
                    {f.triggered ? <X size={11} weight="bold" /> : <Check size={11} weight="bold" />}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <p style={{
                      margin: 0, fontSize: 11, fontWeight: 500, lineHeight: 1.35,
                      color: f.triggered ? "var(--agent-text-primary)" : "var(--agent-text-muted)",
                    }}>
                      {f.label}
                    </p>
                    <p style={{
                      margin: "2px 0 0", fontSize: 10, lineHeight: 1.35,
                      color: f.triggered ? "var(--agent-text-secondary)" : "var(--agent-text-muted)",
                    }}>
                      {f.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>,
        document.body
      )}
    </div>
  );
}
