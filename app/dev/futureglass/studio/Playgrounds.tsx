"use client";

// Playgrounds.tsx — components working TOGETHER in a realistic sequence, so the
// system can be experienced, not just inspected. A property file where you can
// complete a milestone (progress updates + confirmation), send an update
// (loading → success toast), and edit the completion date with validation.
// Everything is simulated — no real operation, email, sale change or billing.

import { useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, PaperPlaneTilt, X } from "@phosphor-icons/react";
import { SxButton, SxCheckbox, SxField, SxInput, SxToast } from "./primitives";
import { SPRING, DUR } from "./motion";

const STEPS = [
  { title: "Searches returned", done: true },
  { title: "Initial enquiries raised", done: true },
  { title: "All enquiries satisfied", done: true },
  { title: "Solicitor confirms ready to exchange", done: false },
  { title: "Contracts exchanged", done: false },
];

export function Playgrounds() {
  const [steps, setSteps] = useState(STEPS);
  const [date, setDate] = useState("12 December");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(date);
  const [toast, setToast] = useState<{ kind: "success" | "error" | "info"; title: string; desc?: string } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const done = steps.filter((s) => s.done).length;
  const show = (t: NonNullable<typeof toast>) => { setToast(t); if (toastTimer.current) clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(null), 3400); };

  const dateErr = editing && !/\d/.test(draft) ? "Enter a date" : null;

  return (
    <div style={{ position: "relative" }}>
      <div className="sx-use" style={{ marginBottom: "var(--sp-related)", maxWidth: 620 }}>
        Complete the ready-to-exchange step, send the client an update, or edit the completion date. The controls coordinate — progress moves, feedback lands in the right place, validation holds the layout.
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>

        {/* milestones */}
        <div className="sx-soft" style={{ padding: "var(--sp-card)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span className="sx-card-t">Milestones</span>
            <motion.span key={done} initial={{ scale: 1.15 }} animate={{ scale: 1 }} transition={SPRING.snappy} className="sx-meta sx-tnum">{done}/{steps.length} complete</motion.span>
          </div>
          <div style={{ height: 5, borderRadius: 999, background: "var(--sx-sunken)", overflow: "hidden", margin: "10px 0 14px" }}>
            <motion.div animate={{ width: `${(done / steps.length) * 100}%` }} transition={SPRING.layout} style={{ height: "100%", background: "var(--sx-ok)", borderRadius: 999 }} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
            {steps.map((s, i) => (
              <div key={s.title} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <SxCheckbox checked={s.done} onChange={(v) => { setSteps((st) => st.map((x, j) => j === i ? { ...x, done: v } : x)); if (v && !s.done) show({ kind: "success", title: "Step completed", desc: s.title }); }} label={<span className="sx-secondary" style={{ color: s.done ? "var(--sx-text-3)" : "var(--sx-text)", textDecoration: s.done ? "line-through" : "none" }}>{s.title}</span>} />
              </div>
            ))}
          </div>
        </div>

        {/* send update + date edit */}
        <div className="sx-soft" style={{ padding: "var(--sp-card)" }}>
          <span className="sx-card-t">14 Maple Court</span>
          <p className="sx-secondary" style={{ marginTop: 3 }}>Chelmsford, Essex · At exchange</p>

          <div style={{ marginTop: "var(--sp-group)" }}>
            <div className="sx-meta" style={{ marginBottom: 5 }}>Completion date</div>
            {!editing ? (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span className="sx-body" style={{ fontWeight: 500 }}>{date}</span>
                <SxButton variant="text" onRun={async () => { setDraft(date); setEditing(true); return true; }}>Edit</SxButton>
              </div>
            ) : (
              <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
                <div style={{ flex: 1 }}><SxField error={dateErr}><SxInput value={draft} onChange={setDraft} invalid={!!dateErr} /></SxField></div>
                <SxButton size="sm" onRun={async () => { if (dateErr) return false; await new Promise((r) => setTimeout(r, 500)); setDate(draft); setEditing(false); show({ kind: "success", title: "Completion date updated" }); return true; }}>Save</SxButton>
                <SxButton size="sm" variant="tertiary" onRun={async () => { setEditing(false); return true; }}>Cancel</SxButton>
              </div>
            )}
          </div>

          <div style={{ marginTop: "var(--sp-group)", display: "flex", gap: 10 }}>
            <SxButton icon={<PaperPlaneTilt size={15} weight="fill" />} successLabel="Sent"
              onRun={async () => { await new Promise((r) => setTimeout(r, 1000)); show({ kind: "success", title: "Update sent", desc: "Sarah Mitchell · just now" }); return true; }}>Send update</SxButton>
            <SxButton variant="secondary"
              onRun={async () => { await new Promise((r) => setTimeout(r, 900)); show({ kind: "error", title: "Couldn't reach the lender", desc: "Saved to retry" }); return false; }} errorLabel="Retry">Request funds</SxButton>
          </div>
        </div>
      </div>

      {/* playground-local toast */}
      <div style={{ position: "fixed", right: 20, bottom: 20, zIndex: 180 }}>
        <AnimatePresence>
          {toast && (
            <motion.div layout initial={{ opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.97 }} transition={SPRING.surface}
              className="sx-soft" style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "11px 13px", minWidth: 268, maxWidth: 340, background: "var(--sx-surface)" }}>
              <span style={{ color: toast.kind === "success" ? "var(--sx-ok)" : toast.kind === "error" ? "var(--sx-err)" : "var(--sx-info)", marginTop: 1 }}>
                {toast.kind === "success" ? <Check size={16} weight="bold" /> : <X size={16} weight="bold" />}
              </span>
              <div style={{ minWidth: 0, flex: 1 }}><div className="sx-body" style={{ fontWeight: 540 }}>{toast.title}</div>{toast.desc && <div className="sx-meta" style={{ marginTop: 1 }}>{toast.desc}</div>}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
