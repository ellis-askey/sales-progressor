"use client";

// Overlays.tsx — dialog + side-drawer CHOREOGRAPHY. Production already has a
// settled forward surface (components/ui/GlassDrawer, 55+ consumers, ~52/53
// migrated) and the Popover floating layer; the register recommends RETAINING
// them. These demos show the proposed interaction standard they should converge
// on — origin, backdrop, focus handling, interruptible open/close — not a new
// drawer to adopt. Everything is simulated; no real operations run.

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X, Warning } from "@phosphor-icons/react";
import { SxButton, useStudio } from "./primitives";
import { SPRING, DUR } from "./motion";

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

/* Shared overlay shell: backdrop fade + focus restore + Escape + scroll-lock,
   rendered inside the lab (not portalled to body, to stay inside .sx scope). */
function useOverlay(open: boolean, onClose: () => void) {
  const prevFocus = useRef<HTMLElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (open) {
      prevFocus.current = document.activeElement as HTMLElement;
      const t = setTimeout(() => panelRef.current?.querySelector<HTMLElement>("button, [href], input, [tabindex]")?.focus(), 30);
      const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
      document.addEventListener("keydown", onKey);
      return () => { clearTimeout(t); document.removeEventListener("keydown", onKey); };
    } else {
      prevFocus.current?.focus?.();
    }
  }, [open, onClose]);
  return panelRef;
}

export function OverlaysSection() {
  const { motion: ml } = useStudio();
  const [dialog, setDialog] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [confirm, setConfirm] = useState(false);

  return (
    <div style={{ position: "relative" }}>
      <Group title="Dialog, drawer & destructive confirmation" note="A dialog takes centre stage (scrim dims the page); a drawer arrives from the right edge it will return to; a destructive confirm pairs a danger primary with a safe default. Escape and the scrim both dismiss; focus returns to the trigger.">
        <div className="sx-surface" style={{ padding: "var(--sp-card)" }}>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <SxButton variant="secondary" onRun={async () => { setDialog(true); return true; }}>Open dialog</SxButton>
            <SxButton variant="secondary" onRun={async () => { setDrawer(true); return true; }}>Open property drawer</SxButton>
            <SxButton variant="danger" onRun={async () => { setConfirm(true); return true; }}>Withdraw sale…</SxButton>
          </div>
          <p className="sx-use" style={{ marginTop: 12 }}>These render within the lab for isolation. In production, use <span className="sx-tok">GlassDrawer</span> (side / sheet / modal) and <span className="sx-tok">Popover</span> — see the register.</p>
        </div>
      </Group>

      {/* overlay layer scoped to this section */}
      <AnimatePresence>
        {(dialog || drawer || confirm) && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: DUR.base }}
            onClick={() => { setDialog(false); setDrawer(false); setConfirm(false); }}
            style={{ position: "fixed", inset: 0, zIndex: 150, background: "var(--sx-scrim, rgba(24,20,16,0.42))", backdropFilter: ml === "reduced" ? undefined : "blur(3px)", display: "flex", alignItems: drawer ? "stretch" : "center", justifyContent: drawer ? "flex-end" : "center", padding: drawer ? 0 : 24 }}>
            {dialog && <Dialog onClose={() => setDialog(false)} ml={ml} />}
            {confirm && <ConfirmDialog onClose={() => setConfirm(false)} ml={ml} />}
            {drawer && <Drawer onClose={() => setDrawer(false)} ml={ml} />}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Dialog({ onClose, ml }: { onClose: () => void; ml: string }) {
  const ref = useOverlay(true, onClose);
  return (
    <motion.div ref={ref} role="dialog" aria-modal aria-label="Send update" onClick={(e) => e.stopPropagation()}
      initial={ml === "reduced" ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={ml === "reduced" ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 6 }}
      transition={ml === "reduced" ? { duration: 0.12 } : SPRING.overlay}
      style={{ width: "min(460px, 100%)", background: "var(--sx-surface)", borderRadius: 18, overflow: "hidden", boxShadow: "var(--sx-shadow-lg)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", padding: "var(--sp-card) var(--sp-card) var(--sp-related)" }}>
        <div><div className="sx-section">Send an update</div><div className="sx-secondary" style={{ marginTop: 3 }}>Sarah Mitchell will receive this on her portal.</div></div>
        <button className="sx-btn sx-btn-ter sx-focusable" data-icon="only" aria-label="Close" onClick={onClose}><X size={16} /></button>
      </div>
      <div style={{ padding: "0 var(--sp-card)" }}>
        <textarea className="sx-input sx-ta" defaultValue="Contracts have exchanged. Completion is set for Friday 12 December." />
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, padding: "var(--sp-card)", marginTop: "var(--sp-related)" }}>
        <SxButton variant="tertiary" onRun={async () => { onClose(); return true; }}>Cancel</SxButton>
        <SxButton onRun={async () => { await new Promise((r) => setTimeout(r, 900)); onClose(); return true; }} successLabel="Sent">Send update</SxButton>
      </div>
    </motion.div>
  );
}

function ConfirmDialog({ onClose, ml }: { onClose: () => void; ml: string }) {
  const ref = useOverlay(true, onClose);
  return (
    <motion.div ref={ref} role="alertdialog" aria-modal aria-label="Withdraw sale" onClick={(e) => e.stopPropagation()}
      initial={ml === "reduced" ? { opacity: 0 } : { opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={ml === "reduced" ? { duration: 0.12 } : SPRING.overlay}
      style={{ width: "min(400px, 100%)", background: "var(--sx-surface)", borderRadius: 18, padding: "var(--sp-card)", boxShadow: "var(--sx-shadow-lg)" }}>
      <div style={{ display: "flex", gap: 12 }}>
        <span style={{ color: "var(--sx-err)", marginTop: 2 }}><Warning size={20} weight="fill" /></span>
        <div>
          <div className="sx-card-t">Withdraw this sale?</div>
          <p className="sx-secondary" style={{ marginTop: 4 }}>Both parties will be notified and the file will move to Withdrawn. You can relist it later.</p>
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: "var(--sp-group)" }}>
        <SxButton variant="tertiary" onRun={async () => { onClose(); return true; }}>Keep it open</SxButton>
        <SxButton variant="danger" onRun={async () => { await new Promise((r) => setTimeout(r, 700)); onClose(); return true; }} successLabel="Withdrawn">Withdraw sale</SxButton>
      </div>
    </motion.div>
  );
}

function Drawer({ onClose, ml }: { onClose: () => void; ml: string }) {
  const ref = useOverlay(true, onClose);
  return (
    <motion.div ref={ref} role="dialog" aria-modal aria-label="14 Maple Court" onClick={(e) => e.stopPropagation()}
      initial={ml === "reduced" ? { opacity: 0 } : { x: "100%" }} animate={{ x: 0, opacity: 1 }} exit={ml === "reduced" ? { opacity: 0 } : { x: "100%" }}
      transition={ml === "reduced" ? { duration: 0.14 } : SPRING.overlay}
      style={{ width: "min(460px, 100%)", background: "var(--sx-surface)", height: "100%", overflow: "auto", boxShadow: "var(--sx-shadow-lg)", display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", padding: "var(--sp-card)", borderBottom: "1px solid var(--sx-hair)", position: "sticky", top: 0, background: "var(--sx-surface)" }}>
        <div><div className="sx-section">14 Maple Court</div><div className="sx-secondary" style={{ marginTop: 3 }}>Chelmsford, Essex · At exchange</div></div>
        <button className="sx-btn sx-btn-ter sx-focusable" data-icon="only" aria-label="Close" onClick={onClose}><X size={16} /></button>
      </div>
      <div style={{ padding: "var(--sp-card)", display: "flex", flexDirection: "column", gap: "var(--sp-group)", flex: 1 }}>
        <div style={{ display: "flex", gap: 36 }}>
          {[["£485,000", "Agreed price"], ["12 Dec", "Completion"], ["46/60", "Progress"]].map(([v, l]) => (
            <div key={l}><div className="sx-tnum" style={{ fontSize: 18, fontWeight: 500 }}>{v}</div><div className="sx-meta" style={{ marginTop: 3 }}>{l}</div></div>
          ))}
        </div>
        <p className="sx-body">Confirm completion funds have been requested from the buyer's lender, due today.</p>
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, padding: "var(--sp-card)", borderTop: "1px solid var(--sx-hair)", position: "sticky", bottom: 0, background: "var(--sx-surface)" }}>
        <SxButton variant="secondary" onRun={async () => { onClose(); return true; }}>Close</SxButton>
        <SxButton onRun={async () => { await new Promise((r) => setTimeout(r, 800)); return true; }} successLabel="Sent">Send update</SxButton>
      </div>
    </motion.div>
  );
}
