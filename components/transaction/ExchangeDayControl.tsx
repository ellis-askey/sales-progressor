"use client";

// Exchange-day hero control (Phase 2). Subtle by design — we're aiming, not
// promising. Inactive: a quiet "Start exchange day" button that opens a confirm
// requiring the agreed completion date. Active: a muted "Exchange day" chip with
// a low-key "Not today" cancel. See docs/active/exchange-day-SPEC.md.

import { useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { CaretRight, Lock } from "@/components/icons/ph-ssr";
import { Modal } from "@/components/ui/Modal";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { SheetBandHeader, SHEET_BAND_STYLE } from "@/components/ui/SheetHeader";
import { useAgentToast } from "@/components/agent/AgentToaster";
import { startExchangeDayAction, cancelExchangeDayAction } from "@/app/actions/exchange-day";
import { DateField } from "@/components/ui/DateField";
import { isHolidayOrClosureKey } from "@/lib/dates/closed-days";

function toDateInput(iso: string | null): string {
  return iso ? new Date(iso).toISOString().slice(0, 10) : "";
}

// Filled primary for the modal footers. Raw inline styles (not the Button
// primitive) because agent-btn fills flatten under the modal's Tailwind
// cascade — this mirrors UndoMilestoneModal's proven pattern.
function ModalPrimaryButton({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        flex: 1, padding: "10px 16px", borderRadius: 12, background: "#f97316", color: "white",
        fontWeight: 600, fontSize: 14, border: "none", cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.5 : 1, transition: "background 150ms, opacity 150ms",
      }}
      onMouseEnter={(e) => { if (!disabled) e.currentTarget.style.background = "#ea580c"; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = "#f97316"; }}
    >
      {children}
    </button>
  );
}

type SideAuthority = "given" | "waiting" | null;

export function ExchangeDayControl({
  transactionId,
  active,
  completionDate,
  authority,
  locked = false,
  glass = false,
}: {
  transactionId: string;
  active: boolean;
  completionDate: string | null;
  authority?: { seller: SideAuthority; buyer: SideAuthority } | null;
  // Gate (2026-09-06): the control is visible but not usable until the file is
  // through enquiries — see resolveExchangeDayGate in lib/milestones/display-
  // stages.ts. Locked never shows while exchange day is already active.
  locked?: boolean;
  // Forward GlassDrawer surface (critique #271). Defaults off so production is
  // byte-for-byte unchanged; the drawers-compare workspace passes it true.
  glass?: boolean;
}) {
  const { toast } = useAgentToast();
  const pathname = usePathname();
  const [startOpen, setStartOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [lockNoteOpen, setLockNoteOpen] = useState(false);
  const [closedNoteOpen, setClosedNoteOpen] = useState(false);
  const [date, setDate] = useState(toDateInput(completionDate));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Local "today" (en-CA formats as YYYY-MM-DD) for the min attribute + guard.
  const todayStr = new Date().toLocaleDateString("en-CA");
  // Exchange day is a TODAY action: it asks both solicitors to exchange now. On
  // a weekend, bank holiday or over the Christmas close-down there's no one to
  // complete, so the control is shown but not usable — same treatment as locked.
  const closedToday = [0, 6].includes(new Date().getDay()) || isHolidayOrClosureKey(todayStr);

  async function doStart() {
    if (!date) { setError("Please set the agreed completion date."); return; }
    if (date < todayStr) { setError("The completion date can't be in the past."); return; }
    setLoading(true); setError(null);
    const r = await startExchangeDayAction({ transactionId, completionDate: date, pathname });
    setLoading(false);
    if (!r.ok) { setError(r.error); return; }
    setStartOpen(false);
    toast.success("Exchange day started");
    // Phase 4 (2026-09-18, PERF-03): no client refresh - the action
    // revalidates this pathname.
  }

  async function doCancel() {
    setLoading(true);
    const r = await cancelExchangeDayAction({ transactionId, pathname });
    setLoading(false);
    setCancelOpen(false);
    // Phase 4: no client refresh - the action revalidates this pathname.
    if (r.ok) { toast.success("Exchange day ended"); }
  }

  // Body + footer for each confirm, shared verbatim by the legacy Modal and the
  // forward GlassDrawer so the migration is a pure shell swap.
  const startBody = (
    // gap:18 lives here (was on Modal.Body) so the spacing holds under either shell.
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <p style={{ fontSize: 14, lineHeight: 1.5, color: "var(--agent-text-secondary)", margin: 0 }}>
          Here&apos;s what we&apos;ll send today:
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {[
            { label: "First thing", text: "Both solicitors are asked to exchange." },
            { label: "9am and 11am", text: "The buyer and seller are asked to give their solicitor authority to exchange and keep their phone nearby." },
            { label: "Lunchtime", text: "If you haven’t exchanged, we’ll follow up with both solicitors." },
            { label: "Late afternoon", text: "Still not exchanged? We’ll send one final follow-up." },
          ].map((item) => (
            <div key={item.label} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
              <span aria-hidden style={{ width: 7, height: 7, borderRadius: "50%", background: "#f97316", flexShrink: 0, marginTop: 6 }} />
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: "var(--agent-text-secondary)" }}>
                <strong style={{ color: "var(--agent-text-primary)" }}>{item.label}:</strong> {item.text}
              </p>
            </div>
          ))}
        </div>
        <p style={{ fontSize: 12.5, lineHeight: 1.5, color: "var(--agent-text-muted)", margin: 0 }}>
          Exchange day emails are only sent on weekdays. Your usual automated chasing pauses for the day, so nobody gets unnecessary emails while you&apos;re trying to exchange.
        </p>
      </div>
      <label style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--agent-text-primary)" }}>Agreed completion date</span>
        <DateField
          value={date}
          min={todayStr}
          onChange={(e) => setDate(e.target.value)}
          style={{
            padding: "13px 15px", borderRadius: 12, border: "1px solid var(--agent-border-default)",
            fontSize: 15, fontWeight: 500, background: "var(--agent-surface-elevated)",
            color: "var(--agent-text-primary)", colorScheme: "light", width: "100%",
            boxShadow: "0 1px 2px rgba(15,23,42,0.04)",
          }}
        />
        <span style={{ fontSize: 12, fontWeight: 400, color: "var(--agent-text-muted)" }}>
          Required. You&apos;ll need an agreed completion date before starting exchange day.
        </span>
      </label>
      {error && <p style={{ fontSize: 13, color: "var(--agent-danger)", margin: 0 }}>{error}</p>}
    </div>
  );

  const startFooter = (
    <>
      <button
        onClick={() => setStartOpen(false)}
        disabled={loading}
        style={{
          flex: 1, padding: "10px 16px", borderRadius: 12, background: "transparent",
          color: "rgba(15,23,42,0.75)", fontWeight: 600, fontSize: 14,
          border: "1px solid rgba(15,23,42,0.16)", cursor: loading ? "not-allowed" : "pointer",
          opacity: loading ? 0.5 : 1, transition: "background 150ms",
        }}
        onMouseEnter={(e) => { if (!loading) e.currentTarget.style.background = "rgba(15,23,42,0.04)"; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
      >
        Cancel
      </button>
      <ModalPrimaryButton onClick={doStart} disabled={loading}>{loading ? "Starting…" : "Start exchange day"}</ModalPrimaryButton>
    </>
  );

  const cancelBody = (
    <p style={{ fontSize: 14, lineHeight: 1.55, color: "var(--agent-text-secondary)", margin: 0 }}>
      We&apos;ll stop any remaining solicitor emails for today and take the file out of exchange day. You can
      start it again any time.
    </p>
  );

  const cancelFooter = (
    <>
      <button onClick={() => setCancelOpen(false)} disabled={loading} className="agent-btn agent-btn-ghost-bordered flex-1">Keep it on</button>
      <ModalPrimaryButton onClick={doCancel} disabled={loading}>{loading ? "Ending…" : "Not exchanging today"}</ModalPrimaryButton>
    </>
  );

  return (
    <>
      {active ? (
        <span style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, textAlign: "center" }}>
          <span
            className="agent-pill"
            style={{
              display: "inline-flex", alignItems: "center", gap: 6,
              background: "rgba(var(--agent-coral-rgb), 0.10)",
              color: "var(--agent-coral-deep)",
              border: "0.5px solid rgba(var(--agent-coral-rgb), 0.28)",
              fontWeight: 700, letterSpacing: "0.01em",
            }}
            title="Aiming to exchange today"
          >
            <span style={{ width: 6, height: 6, borderRadius: 999, background: "var(--agent-coral)", flexShrink: 0 }} />
            Exchange day
          </span>
          {authority && (authority.buyer || authority.seller) && (
            <span style={{ fontSize: 11, color: "var(--agent-text-muted)", whiteSpace: "nowrap" }} title="Client authority to exchange">
              {authority.buyer && (<>Buyer {authority.buyer === "given" ? "✓" : "waiting"}</>)}
              {authority.buyer && authority.seller && " · "}
              {authority.seller && (<>Seller {authority.seller === "given" ? "✓" : "waiting"}</>)}
            </span>
          )}
          <button
            onClick={() => setCancelOpen(true)}
            style={{ fontSize: 11, color: "var(--agent-text-muted)", textDecoration: "underline", background: "none", border: "none", cursor: "pointer", padding: 0 }}
          >
            Not today
          </button>
        </span>
      ) : locked ? (
        // Locked (Style 3): same label, desaturated, lock glyph, not-usable.
        // Hover shows the reason (native title); a tap toggles the same reason
        // inline for touch/keyboard, since exchange day opens further in.
        <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 5 }}>
          <button
            type="button"
            aria-disabled="true"
            aria-describedby={lockNoteOpen ? `xd-lock-note-${transactionId}` : undefined}
            title="Exchange day opens once enquiries are satisfied"
            onClick={() => setLockNoteOpen((v) => !v)}
            className="agent-btn agent-btn-sm agent-btn-ghost-bordered"
            style={{
              display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
              cursor: "not-allowed", opacity: 0.6, filter: "grayscale(0.35)",
            }}
          >
            Start exchange day
            <Lock size={12} weight="bold" />
          </button>
          {lockNoteOpen && (
            <span
              id={`xd-lock-note-${transactionId}`}
              role="status"
              style={{ fontSize: 10.5, lineHeight: 1.4, color: "var(--agent-text-muted)", textAlign: "center", maxWidth: 150 }}
            >
              Opens once enquiries are satisfied.
            </span>
          )}
        </span>
      ) : closedToday ? (
        // Non-working day (weekend / bank holiday / Christmas close-down):
        // desaturated and not usable, with a tap-to-read reason for touch.
        <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 5 }}>
          <button
            type="button"
            aria-disabled="true"
            aria-describedby={closedNoteOpen ? `xd-closed-note-${transactionId}` : undefined}
            title="Exchange day can only be started on a working day"
            onClick={() => setClosedNoteOpen((v) => !v)}
            className="agent-btn agent-btn-sm agent-btn-ghost-bordered"
            style={{
              display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
              cursor: "not-allowed", opacity: 0.6, filter: "grayscale(0.35)",
            }}
          >
            Start exchange day
            <Lock size={12} weight="bold" />
          </button>
          {closedNoteOpen && (
            <span
              id={`xd-closed-note-${transactionId}`}
              role="status"
              style={{ fontSize: 10.5, lineHeight: 1.4, color: "var(--agent-text-muted)", textAlign: "center", maxWidth: 170 }}
            >
              Not a working day. You can start exchange day again on the next working day.
            </span>
          )}
        </span>
      ) : (
        <button
          onClick={() => { setError(null); setDate(toDateInput(completionDate)); setStartOpen(true); }}
          className="agent-btn agent-btn-sm agent-btn-ghost-bordered"
          style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5 }}
        >
          Start exchange day
          <CaretRight size={12} weight="bold" />
        </button>
      )}

      {startOpen && (glass ? (
        <GlassDrawer
          open
          mode="modal"
          zLayer="escalated"
          onClose={() => { if (!loading) setStartOpen(false); }}
          dismissOnBackdrop={!loading}
          title="Start exchange day"
          subtitle="Flag this file as aiming to exchange today"
          footer={<div style={{ display: "flex", gap: 12, width: "100%" }}>{startFooter}</div>}
        >
          {startBody}
        </GlassDrawer>
      ) : (
        <Modal open onClose={() => { if (!loading) setStartOpen(false); }} size="md" ariaLabel="Start exchange day" closeTone="onDark" zLayer="escalated">
          <Modal.Header style={SHEET_BAND_STYLE}>
            <SheetBandHeader kicker="Exchange" title="Start exchange day" subtitle="Flag this file as aiming to exchange today" />
          </Modal.Header>
          <Modal.Body>
            {startBody}
          </Modal.Body>
          <Modal.Footer style={{ padding: "12px 24px 20px", gap: 12, justifyContent: undefined }}>
            {startFooter}
          </Modal.Footer>
        </Modal>
      ))}

      {cancelOpen && (glass ? (
        <GlassDrawer
          open
          mode="modal"
          zLayer="escalated"
          onClose={() => { if (!loading) setCancelOpen(false); }}
          dismissOnBackdrop={!loading}
          title="End exchange day?"
          subtitle="Take this file out of exchange day"
          footer={<div style={{ display: "flex", gap: 12, width: "100%" }}>{cancelFooter}</div>}
        >
          {cancelBody}
        </GlassDrawer>
      ) : (
        <Modal open onClose={() => { if (!loading) setCancelOpen(false); }} size="sm" ariaLabel="End exchange day" closeTone="onDark" zLayer="escalated">
          <Modal.Header style={SHEET_BAND_STYLE}>
            <SheetBandHeader kicker="Exchange" title="End exchange day?" subtitle="Take this file out of exchange day" />
          </Modal.Header>
          <Modal.Body>
            {cancelBody}
          </Modal.Body>
          <Modal.Footer style={{ padding: "12px 24px 20px", gap: 12, justifyContent: undefined }}>
            {cancelFooter}
          </Modal.Footer>
        </Modal>
      ))}
    </>
  );
}
