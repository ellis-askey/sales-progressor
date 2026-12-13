"use client";

// D-8 Slice B — customer-facing status of exchange-reversal billing adjustments on ONE sale.
// Shows, to the agency this charge belongs to, where each request stands, TSP's decision reason, and —
// when TSP has asked for more information — an inline box to respond (which re-enters it into the TSP
// queue). The agency can only ever supply information; it cannot approve, decline, or change a charge.
// Rows are pre-fetched agency-scoped by getMyBillingAdjustments, so a non-agency viewer gets none.

import { useState, useTransition } from "react";
import { useAgentToast } from "@/components/agent/AgentToaster";
import { respondToBillingAdjustmentAction } from "@/app/actions/billing-adjustments-agency";

export type BillingAdjustmentRow = {
  id: string;
  status: "pending" | "info_requested" | "approved" | "declined" | "withdrawn";
  milestoneCode: string;
  snapshotFeeAmountPence: number;
  reason: string;
  requesterResponse: string | null;
  decisionReason: string | null;
  resultCreditNoteId: string | null;
  createdAt: Date;
};

const INK = "rgba(15,23,42,0.85)";
const INK_60 = "rgba(15,23,42,0.60)";
const INK_45 = "rgba(15,23,42,0.45)";

function statusLabel(r: BillingAdjustmentRow): { text: string; tone: "pending" | "good" | "neutral" | "warn" } {
  switch (r.status) {
    case "pending": return { text: "Awaiting review", tone: "pending" };
    case "info_requested": return { text: "We’ve asked you for more information", tone: "warn" };
    case "approved": return { text: r.resultCreditNoteId ? "Approved. The fee has been credited" : "Approved. The charge was cleared", tone: "good" };
    case "declined": return { text: "Declined. The charge stands", tone: "neutral" };
    case "withdrawn": return { text: "No longer needed", tone: "neutral" };
  }
}

function toneStyle(tone: "pending" | "good" | "neutral" | "warn"): React.CSSProperties {
  const map = {
    pending: { color: "#b45309", border: "#fde68a", bg: "rgba(253,230,138,0.14)" },
    warn: { color: "var(--agent-coral-deep)", border: "var(--agent-coral-deep)", bg: "var(--agent-coral-bg-tint)" },
    good: { color: "#047857", border: "#a7f3d0", bg: "rgba(167,243,208,0.14)" },
    neutral: { color: INK_60, border: "rgba(15,23,42,0.12)", bg: "transparent" },
  }[tone];
  return { fontSize: 11, fontWeight: 600, color: map.color, border: `1px solid ${map.border}`, background: map.bg, borderRadius: 6, padding: "2px 8px" };
}

function RespondBox({ requestId }: { requestId: string }) {
  const [value, setValue] = useState("");
  const [isPending, startTransition] = useTransition();
  const { toast } = useAgentToast();
  const canSend = value.trim().length > 0 && !isPending;
  return (
    <div style={{ marginTop: 10 }}>
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        disabled={isPending}
        rows={2}
        placeholder="Add the information TSP asked for…"
        style={{ width: "100%", boxSizing: "border-box", borderRadius: 10, border: "1.5px solid rgba(15,23,42,0.12)", background: "rgba(255,255,255,0.6)", padding: "9px 11px", fontSize: 13, color: INK, resize: "vertical", fontFamily: "inherit" }}
      />
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 8 }}>
        <button
          onClick={() => {
            if (!canSend) return;
            startTransition(async () => {
              const res = await respondToBillingAdjustmentAction(requestId, { response: value.trim() });
              if (res.ok) { toast.success("Sent to TSP", { description: "Your information is with TSP for review." }); setValue(""); }
              else toast.error(res.error);
            });
          }}
          disabled={!canSend}
          className="agent-btn-color-primary"
          style={{ padding: "8px 14px", borderRadius: 10, fontWeight: 600, fontSize: 13, border: "none", cursor: canSend ? "pointer" : "not-allowed", opacity: canSend ? 1 : 0.5 }}
        >
          {isPending ? "Sending…" : "Send to TSP"}
        </button>
      </div>
    </div>
  );
}

export function BillingAdjustmentStatus({ rows }: { rows: BillingAdjustmentRow[] }) {
  if (rows.length === 0) return null;
  return (
    <div style={{ borderRadius: 14, border: "0.5px solid rgba(15,23,42,0.08)", background: "rgba(255,255,255,0.5)", padding: "16px 18px", marginBottom: 16 }}>
      <p style={{ fontSize: 13, fontWeight: 600, color: INK, margin: "0 0 2px" }}>Exchange fee adjustment</p>
      <p style={{ fontSize: 12, color: INK_45, margin: "0 0 12px" }}>
        Reversing exchange doesn’t remove the fee on its own. Here’s where your request to TSP stands.
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {rows.map((r) => {
          const label = statusLabel(r);
          const pounds = `£${(r.snapshotFeeAmountPence / 100).toFixed(2)}`;
          return (
            <div key={r.id} style={{ borderRadius: 10, border: "0.5px solid rgba(15,23,42,0.08)", padding: "12px 14px" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: INK }}>Exchange fee of {pounds}</span>
                <span style={toneStyle(label.tone)}>{label.text}</span>
              </div>
              <p style={{ fontSize: 12, color: INK_60, margin: "8px 0 0" }}>
                <span style={{ color: INK_45 }}>Your reason: </span>{r.reason}
              </p>
              {r.decisionReason && (
                <p style={{ fontSize: 12, color: INK_60, margin: "6px 0 0" }}>
                  <span style={{ color: INK_45 }}>{r.status === "info_requested" ? "TSP asked: " : "TSP said: "}</span>{r.decisionReason}
                </p>
              )}
              {r.requesterResponse && (
                <p style={{ fontSize: 12, color: INK_60, margin: "6px 0 0" }}>
                  <span style={{ color: INK_45 }}>You replied: </span>{r.requesterResponse}
                </p>
              )}
              {r.status === "info_requested" && <RespondBox requestId={r.id} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
