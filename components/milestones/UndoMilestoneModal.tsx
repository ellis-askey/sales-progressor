"use client";

import { useState } from "react";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import type { UndoImpact } from "@/app/actions/milestones";

type UndoMode = "target_only" | "cascade";

interface UndoMilestoneModalProps {
  milestoneName: string;
  milestoneId: string;
  undoData: UndoImpact;
  isPending: boolean;
  onConfirm: (mode: UndoMode, reason?: string) => void;
  onCancel: () => void;
}

export function UndoMilestoneModal({
  milestoneName,
  milestoneId,
  undoData,
  isPending,
  onConfirm,
  onCancel,
}: UndoMilestoneModalProps) {
  const [undoMode, setUndoMode] = useState<UndoMode>("target_only");
  const [cascadeExpanded, setCascadeExpanded] = useState(false);
  const [reason, setReason] = useState("");

  const hasCascade = undoData.cascade.length > 0;
  // D-8: reversing exchange needs a meaningful reason (enforced server-side too) and must disclose that
  // it does NOT remove any fee — a billing adjustment request goes to TSP for review. This is true when
  // the target/partner is exchange (both modes) OR when a downstream exchange step reverses with it in
  // CASCADE mode — so the requirement is mode-aware (an indirect cascade reversal still counts).
  const reversesExchange = undoData.reversesExchange || (undoMode === "cascade" && undoData.cascadeReversesExchange);
  const reasonOk = !reversesExchange || reason.trim().length > 0;

  function optionStyle(mode: UndoMode): React.CSSProperties {
    const active = undoMode === mode;
    return {
      display: "block",
      borderRadius: 12,
      border: active
        ? "1.5px solid var(--agent-coral-deep)"
        : "1.5px solid rgba(15,23,42,0.12)",
      background: active ? "var(--agent-coral-bg-tint)" : "transparent",
      padding: 16,
      cursor: "pointer",
      transition: "border-color 150ms, background 150ms",
    };
  }

  return (
    <GlassDrawer
      open={true}
      onClose={onCancel}
      mode="modal"
      zLayer="escalated"
      dismissOnBackdrop={false}
      title="Undo step"
      subtitle={hasCascade ? `${milestoneName}. What next?` : `Undo "${milestoneName}"?`}
      footer={
        <>
          <button onClick={onCancel} disabled={isPending} className="agent-btn agent-btn-neutral flex-1">
            Cancel
          </button>
          <button
            onClick={() => onConfirm(undoMode, reversesExchange ? reason.trim() : undefined)}
            disabled={isPending || !reasonOk}
            className="agent-btn-color-primary"
            style={{ flex: 1, padding: "10px 16px", borderRadius: 12, fontWeight: 600, fontSize: 14, border: "none", cursor: isPending || !reasonOk ? "not-allowed" : "pointer", opacity: !reasonOk ? 0.5 : 1, transition: "filter 150ms ease, box-shadow 150ms ease, transform 150ms ease" }}
          >
            {isPending
              ? "Undoing…"
              : undoMode === "cascade" && undoData.cascade.length > 0
              ? `Undo step and ${undoData.cascade.length} linked step${undoData.cascade.length !== 1 ? "s" : ""}`
              : "Undo step"}
          </button>
        </>
      }
    >
          {reversesExchange && (
            /* D-8 Slice B — exchange reversal: billing disclosure + mandatory reason */
            <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 16 }}>
              <div style={{ borderRadius: 12, border: "1px solid var(--agent-coral-deep)", background: "var(--agent-coral-bg-tint)", padding: "14px 16px" }}>
                <p style={{ fontSize: 13, fontWeight: 600, color: "rgba(15,23,42,0.85)", margin: "0 0 6px" }}>
                  Reversing exchange does not remove the fee
                </p>
                <p style={{ fontSize: 13, color: "rgba(15,23,42,0.70)", margin: 0, lineHeight: 1.5 }}>
                  {undoData.exchangeBilling?.note
                    ?? "This corrects the sale’s position back to before exchange. It does not change any billing on its own."}
                </p>
                {undoData.exchangeBilling?.willRaiseRequest && (
                  <p style={{ fontSize: 12, color: "rgba(15,23,42,0.55)", margin: "8px 0 0", lineHeight: 1.5 }}>
                    When you undo this, the request goes to TSP and is marked awaiting review. The charge
                    stands unless TSP approves the adjustment.
                  </p>
                )}
              </div>
              <div>
                <label htmlFor={`undo-reason-${milestoneId}`} style={{ display: "block", fontSize: 13, fontWeight: 600, color: "rgba(15,23,42,0.80)", marginBottom: 6 }}>
                  Why are you reversing exchange?
                </label>
                <textarea
                  id={`undo-reason-${milestoneId}`}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  disabled={isPending}
                  rows={3}
                  placeholder="Give a clear reason. It’s recorded on the request sent to TSP."
                  style={{ width: "100%", boxSizing: "border-box", borderRadius: 10, border: "1.5px solid rgba(15,23,42,0.12)", background: "rgba(255,255,255,0.6)", padding: "10px 12px", fontSize: 14, color: "rgba(15,23,42,0.85)", resize: "vertical", fontFamily: "inherit" }}
                />
                {!reasonOk && (
                  <p style={{ fontSize: 12, color: "var(--agent-coral-deep)", margin: "6px 0 0" }}>
                    A reason is required to reverse exchange.
                  </p>
                )}
              </div>
            </div>
          )}
          {!hasCascade ? (
            /* No cascade — simple confirmation */
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <p style={{ fontSize: 14, color: "rgba(15,23,42,0.60)", margin: 0 }}>
                This step is undone. Steps that follow stay as they are.
              </p>
              <div style={{ borderRadius: 12, border: "0.5px solid rgba(15,23,42,0.08)", background: "rgba(15,23,42,0.02)", padding: "14px 16px" }}>
                <p style={{ fontSize: 12, fontWeight: 500, color: "rgba(15,23,42,0.45)", margin: "0 0 6px" }}>Sale progress</p>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span style={{ fontSize: 24, fontWeight: 700, color: "rgba(15,23,42,0.80)", lineHeight: 1 }}>{undoData.currentPercent}%</span>
                  <svg style={{ width: 16, height: 16, color: "rgba(15,23,42,0.30)", flexShrink: 0 }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                  </svg>
                  <span style={{ fontSize: 24, fontWeight: 700, lineHeight: 1, color: undoData.targetOnlyPercent < undoData.currentPercent ? "var(--agent-coral-deep)" : "rgba(15,23,42,0.80)" }}>
                    {undoData.targetOnlyPercent}%
                  </span>
                </div>
              </div>
            </div>
          ) : (
            /* Two options — cascade picker */
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {/* Option 1 — target only */}
              <label style={optionStyle("target_only")}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                  <input
                    type="radio"
                    name={`undoMode-${milestoneId}`}
                    value="target_only"
                    checked={undoMode === "target_only"}
                    onChange={() => setUndoMode("target_only")}
                    style={{ marginTop: 2, accentColor: "var(--agent-coral-deep)", flexShrink: 0 }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 14, fontWeight: 600, color: "rgba(15,23,42,0.85)", margin: 0 }}>Undo this step only</p>
                    <p style={{ fontSize: 12, color: "rgba(15,23,42,0.55)", marginTop: 4, marginBottom: 0 }}>
                      This step is undone. Steps that follow stay as they are.
                    </p>
                    <p style={{ fontSize: 12, color: "rgba(15,23,42,0.55)", marginTop: 6, marginBottom: 0 }}>
                      Progress: <span style={{ fontWeight: 500 }}>{undoData.currentPercent}% → {undoData.targetOnlyPercent}%</span>
                    </p>
                    <p style={{ fontSize: 12, color: "#ea580c", marginTop: 6, marginBottom: 0 }}>
                      {undoData.cascade.length} linked step{undoData.cascade.length !== 1 ? "s" : ""} stayed complete. You may want to re-check them later.
                    </p>
                  </div>
                </div>
              </label>

              {/* Option 2 — cascade */}
              <label style={optionStyle("cascade")}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                  <input
                    type="radio"
                    name={`undoMode-${milestoneId}`}
                    value="cascade"
                    checked={undoMode === "cascade"}
                    onChange={() => setUndoMode("cascade")}
                    style={{ marginTop: 2, accentColor: "var(--agent-coral-deep)", flexShrink: 0 }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 14, fontWeight: 600, color: "rgba(15,23,42,0.85)", margin: 0 }}>Undo this step and linked steps</p>
                    <p style={{ fontSize: 12, color: "rgba(15,23,42,0.55)", marginTop: 4, marginBottom: 0 }}>
                      This step and all completed steps that follow are undone.
                    </p>
                    <p style={{ fontSize: 12, color: "rgba(15,23,42,0.55)", marginTop: 6, marginBottom: 0 }}>
                      Progress: <span style={{ fontWeight: 500 }}>{undoData.currentPercent}% → {undoData.cascadePercent}%</span>
                    </p>
                    <div style={{ marginTop: 8, borderRadius: 8, border: "0.5px solid rgba(15,23,42,0.08)", overflow: "hidden" }}>
                      {(cascadeExpanded ? undoData.cascade : undoData.cascade.slice(0, 5)).map((item) => (
                        <div key={item.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 12px", borderBottom: "0.5px solid rgba(15,23,42,0.04)" }}>
                          <svg style={{ width: 12, height: 12, color: "#fb923c", flexShrink: 0 }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                          </svg>
                          <span style={{ fontSize: 12, color: "rgba(15,23,42,0.75)", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {item.name}
                          </span>
                          {item.reconciledAtExchange && (
                            <span style={{ fontSize: 10, color: "#7c3aed", background: "#f5f3ff", border: "0.5px solid #ede9fe", borderRadius: 4, padding: "2px 4px", flexShrink: 0 }}>
                              confirmed at exchange
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                    {undoData.cascade.length > 5 && (
                      <button
                        onClick={(e) => { e.preventDefault(); setCascadeExpanded((v) => !v); }}
                        className="agent-link-primary text-xs"
                        style={{ background: "none", border: "none", cursor: "pointer", padding: 0, marginTop: 6 }}
                      >
                        {cascadeExpanded ? "Show fewer" : `Show ${undoData.cascade.length - 5} more`}
                      </button>
                    )}
                    {(() => {
                      const rc = undoData.cascade.filter((m) => m.reconciledAtExchange).length;
                      return rc > 0 ? (
                        <p style={{ fontSize: 12, color: "rgba(15,23,42,0.40)", marginTop: 8, marginBottom: 0 }}>
                          {rc} step{rc !== 1 ? "s" : ""} confirmed at exchange will also be undone.
                        </p>
                      ) : null;
                    })()}
                  </div>
                </div>
              </label>
            </div>
          )}
    </GlassDrawer>
  );
}
