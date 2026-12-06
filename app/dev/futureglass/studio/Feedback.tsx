"use client";

// Feedback.tsx — the feedback families. Production already has a solid custom
// toaster (components/agent/AgentToaster), bordered InlineAlert and Skeleton;
// the register recommends RETAINING them. These demos establish the PLACEMENT
// rules: where a confirmation belongs (button vs toast vs top bar), and show
// concurrent toasts, inline validation, skeletons, progress and undo.

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Warning, Info, ArrowCounterClockwise, X } from "@phosphor-icons/react";
import { SxButton } from "./primitives";
import { DUR, SPRING } from "./motion";

function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: "var(--sp-group)" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: "var(--sp-related)", flexWrap: "wrap" }}>
        <span className="sx-card-t" style={{ fontSize: 14 }}>{title}</span>{note && <span className="sx-use">{note}</span>}
      </div>
      {children}
    </div>
  );
}

type Toast = { id: number; kind: "success" | "error" | "info"; title: string; desc?: string; undo?: boolean };

export function FeedbackSection() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const idRef = useRef(0);

  const push = (t: Omit<Toast, "id">) => {
    const id = ++idRef.current;
    setToasts((s) => [...s, { ...t, id }].slice(-4)); // cap at 4, newest kept
    setTimeout(() => setToasts((s) => s.filter((x) => x.id !== id)), t.undo ? 6000 : 3800);
  };

  return (
    <div>
      <Group title="Where feedback belongs" note="The same confirmation should not appear in a button, a toast and the top bar at once. Local actions confirm in place; page-level results use a toast; application-wide activity lives in the top bar.">
        <div className="sx-surface" style={{ padding: "var(--sp-card)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "var(--sp-group)" }}>
          {[
            ["Local — in the control", "A button morphs to a tick; a field shows its own error. No toast needed."],
            ["Page — a toast", "The result of an action you've moved on from — \"Update sent\", with an Undo if reversible."],
            ["Application — the top bar", "Background sync, a long export, unread counts. Ambient, never interrupts."],
            ["Persistent — requires attention", "A failed send that needs a decision stays until you act, not a toast that fades."],
          ].map(([t, d]) => (
            <div key={t}><div className="sx-body" style={{ fontWeight: 540 }}>{t}</div><p className="sx-use" style={{ marginTop: 3 }}>{d}</p></div>
          ))}
        </div>
      </Group>

      <Group title="Toasts (concurrent, capped)" note="Newest at the bottom; the stack caps at four and older ones retire. Each enters with a spring and reflows its neighbours by layout, never by jump.">
        <div className="sx-surface" style={{ padding: "var(--sp-card)" }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <SxButton size="sm" variant="secondary" onRun={async () => { push({ kind: "success", title: "Update sent", desc: "Sarah Mitchell · just now" }); return true; }}>Success</SxButton>
            <SxButton size="sm" variant="secondary" onRun={async () => { push({ kind: "error", title: "Couldn't send", desc: "We'll keep it in drafts" }); return true; }}>Error</SxButton>
            <SxButton size="sm" variant="secondary" onRun={async () => { push({ kind: "info", title: "Searches received", desc: "8 Harbour View" }); return true; }}>Info</SxButton>
            <SxButton size="sm" variant="secondary" onRun={async () => { push({ kind: "success", title: "Reminder snoozed", desc: "Until tomorrow", undo: true }); return true; }}>With undo</SxButton>
          </div>
        </div>
      </Group>

      <Group title="Inline validation & alerts" note="Bordered, not washed — a hairline, a glyph and coloured text on the surface, so a form with several alerts doesn't turn into blocks of colour.">
        <div className="sx-surface" style={{ padding: "var(--sp-card)", display: "flex", flexDirection: "column", gap: 10 }}>
          <Alert kind="success">Completion funds confirmed with the lender.</Alert>
          <Alert kind="warning">Replies to enquiries are overdue from the seller's solicitor.</Alert>
          <Alert kind="error">This email bounced. Check the address and try again.</Alert>
          <Alert kind="info">This sale is on hold until the new year, so chasing is paused.</Alert>
        </div>
      </Group>

      <Group title="Loading & continuity" note="Skeletons mirror the shape of what they replace; a background refresh keeps the existing content visible with a quiet indicator rather than blanking it.">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 14 }}>
          <div className="sx-surface" style={{ padding: "var(--sp-card)" }}>
            <div className="sx-meta" style={{ marginBottom: 10 }}>Card skeleton</div>
            <div className="sx-sk" style={{ height: 15, width: "60%" }} />
            <div className="sx-sk" style={{ height: 12, width: "40%", marginTop: 8 }} />
            <div style={{ display: "flex", gap: 24, marginTop: 16 }}>{[0, 1, 2].map((i) => <div key={i}><div className="sx-sk" style={{ height: 20, width: 54 }} /><div className="sx-sk" style={{ height: 10, width: 40, marginTop: 6 }} /></div>)}</div>
          </div>
          <RefreshDemo />
          <ProgressDemo />
        </div>
      </Group>

      {/* toast stack */}
      <div style={{ position: "fixed", right: 20, bottom: 20, zIndex: 180, display: "flex", flexDirection: "column", gap: 10, pointerEvents: "none" }}>
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div key={t.id} layout initial={{ opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.97 }} transition={SPRING.surface}
              className="sx-soft"
              style={{ pointerEvents: "auto", display: "flex", gap: 10, alignItems: "flex-start", padding: "11px 13px", minWidth: 268, maxWidth: 340, background: "var(--sx-surface)" }}>
              <span style={{ color: t.kind === "success" ? "var(--sx-ok)" : t.kind === "error" ? "var(--sx-err)" : "var(--sx-info)", marginTop: 1 }}>
                {t.kind === "success" ? <Check size={16} weight="bold" /> : t.kind === "error" ? <Warning size={16} weight="fill" /> : <Info size={16} />}
              </span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="sx-body" style={{ fontWeight: 540 }}>{t.title}</div>
                {t.desc && <div className="sx-meta" style={{ marginTop: 1 }}>{t.desc}</div>}
              </div>
              {t.undo && <button className="sx-btn sx-btn-text" style={{ height: "auto" }} onClick={() => setToasts((s) => s.filter((x) => x.id !== t.id))}><ArrowCounterClockwise size={13} /> Undo</button>}
              <button className="sx-btn sx-btn-ter sx-focusable" data-icon="only" data-size="sm" aria-label="Dismiss" onClick={() => setToasts((s) => s.filter((x) => x.id !== t.id))}><X size={13} /></button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

function Alert({ kind, children }: { kind: "success" | "warning" | "error" | "info"; children: React.ReactNode }) {
  const c = kind === "success" ? "var(--sx-ok)" : kind === "warning" ? "var(--sx-warn)" : kind === "error" ? "var(--sx-err)" : "var(--sx-info)";
  const bd = kind === "success" ? "var(--sx-ok-bd)" : kind === "warning" ? "var(--sx-warn-bd)" : kind === "error" ? "var(--sx-err-bd)" : "var(--sx-info-bd)";
  const Icon = kind === "success" ? Check : kind === "info" ? Info : Warning;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 9, padding: "9px 12px", borderRadius: 10, border: `1px solid ${bd}`, background: "var(--sx-surface)" }}>
      <span style={{ color: c, display: "inline-flex" }}><Icon size={15} weight={kind === "info" ? "regular" : "fill"} /></span>
      <span className="sx-secondary" style={{ color: "var(--sx-text)" }}>{children}</span>
    </div>
  );
}

function RefreshDemo() {
  const [busy, setBusy] = useState(false);
  const [n, setN] = useState(7);
  return (
    <div className="sx-surface" style={{ padding: "var(--sp-card)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <div className="sx-meta">Background refresh</div>
        <AnimatePresence>{busy && <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ color: "var(--sx-text-3)" }}><span className="sx-sk" style={{ display: "inline-block", width: 12, height: 12, borderRadius: 999 }} /></motion.span>}</AnimatePresence>
      </div>
      <div className="sx-num sx-tnum">{n}</div>
      <div className="sx-secondary" style={{ marginTop: 3 }}>Sales need you</div>
      <button className="sx-btn sx-btn-sec" data-size="sm" style={{ marginTop: 12 }} onClick={async () => { if (busy) return; setBusy(true); await new Promise((r) => setTimeout(r, 1200)); setN((v) => (v === 7 ? 6 : 7)); setBusy(false); }}>Refresh</button>
      <p className="sx-use" style={{ marginTop: 8 }}>The figure stays readable while it updates — no blank flash.</p>
    </div>
  );
}

function ProgressDemo() {
  const [p, setP] = useState(0);
  const run = async () => { for (let i = 0; i <= 100; i += 4) { setP(i); await new Promise((r) => setTimeout(r, 40)); } setTimeout(() => setP(0), 900); };
  return (
    <div className="sx-surface" style={{ padding: "var(--sp-card)" }}>
      <div className="sx-meta" style={{ marginBottom: 12 }}>Determinate progress</div>
      <div style={{ height: 6, borderRadius: 999, background: "var(--sx-sunken)", overflow: "hidden" }}>
        <motion.div animate={{ width: `${p}%` }} transition={{ duration: 0.1 }} style={{ height: "100%", background: "var(--sx-primary-bg)", borderRadius: 999 }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
        <span className="sx-meta sx-tnum">{p}% · exporting 142 files</span>
        <button className="sx-btn sx-btn-sec" data-size="sm" onClick={run}>Export</button>
      </div>
    </div>
  );
}
