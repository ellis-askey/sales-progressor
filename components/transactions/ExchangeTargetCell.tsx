"use client";

import { useState } from "react";
import { formatDate, toUKDateStr } from "@/lib/utils";
import { useAgentToast } from "@/components/agent/AgentToaster";

// Monday of the week containing `d` — the predicted exchange is an estimate, so
// it reads as "W/C <Monday>" (week commencing) rather than a false exact day.
function weekCommencing(d: Date): Date {
  const x = new Date(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

export function ExchangeTargetCell({
  transactionId,
  expectedExchangeDate,
  overridePredictedDate = null,
  createdAt,
  futureGlass = false,
}: {
  transactionId: string;
  expectedExchangeDate: Date | null;
  overridePredictedDate?: Date | null;
  createdAt: Date;
  futureGlass?: boolean;
}) {
  const [localDate, setLocalDate] = useState<Date | null>(null);
  const [saving, setSaving] = useState(false);
  const { toast } = useAgentToast();

  const twelveWeekTarget = new Date(createdAt);
  twelveWeekTarget.setDate(twelveWeekTarget.getDate() + 84);

  // A manually-moved date wins over the automatic prediction, matching the
  // Forecast and Hub diary. localDate is a just-saved edit in this cell.
  const effectiveDate = localDate ?? overridePredictedDate ?? expectedExchangeDate;
  const todayStr = toUKDateStr(new Date());

  async function handleDateChange(dateStr: string) {
    if (!dateStr) return;
    setSaving(true);
    const res = await fetch(`/api/transactions/${transactionId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ expectedExchangeDate: dateStr }),
    });
    if (res.ok) setLocalDate(new Date(dateStr));
    else toast.error("Couldn't save the target date. Please try again.");
    setSaving(false);
  }

  if (!effectiveDate) {
    const twelveWeekLabel = twelveWeekTarget.toLocaleDateString("en-GB", {
      day: "numeric", month: "short", year: "numeric",
    });
    return (
      <div>
        {/* Label wraps the visible text + hidden native date input.
            Tapping anywhere on the label opens the iOS native date picker directly — no popup. */}
        <label
          onClick={(e) => e.stopPropagation()}
          style={{ cursor: "pointer", display: "inline-block", position: "relative" }}
        >
          <span style={{
            fontSize: 12, fontWeight: 600,
            color: saving ? "rgba(var(--agent-coral-rgb),0.45)" : "rgba(var(--agent-coral-rgb),0.85)",
            display: "flex", alignItems: "center", gap: 3,
            transition: "color 150ms",
          }}>
            {saving ? "Saving…" : "Set target"}
            {!saving && (
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
            )}
          </span>
          <input
            type="date"
            min={todayStr}
            disabled={saving}
            onChange={(e) => handleDateChange(e.target.value)}
            style={{
              position: "absolute", top: 0, left: 0,
              width: "100%", height: "100%",
              opacity: 0, cursor: "pointer",
              fontSize: 16, // prevents iOS viewport zoom on focus
            }}
          />
        </label>
        <p className="text-xs mt-0.5" style={{ color: "var(--agent-text-muted)" }}>
          12-wk: {twelveWeekLabel}
        </p>
      </div>
    );
  }

  const dStr = toUKDateStr(effectiveDate);
  const isPast = dStr < todayStr;
  const weeksAway = Math.round(
    (new Date(dStr).getTime() - new Date(todayStr).getTime()) / (7 * 86400000)
  );

  return (
    <div>
      <p className="text-sm font-semibold" style={{ color: isPast && !futureGlass ? "var(--agent-danger)" : "var(--agent-text-primary)" }}>
        W/C {formatDate(weekCommencing(effectiveDate))}
      </p>
      {isPast ? (
        <p className="text-xs mt-0.5" style={{ color: futureGlass ? "var(--agent-text-secondary)" : "var(--agent-danger)" }}>Predicted date passed</p>
      ) : (
        <p className="text-xs mt-0.5" style={{ color: "var(--agent-text-muted)" }}>
          {weeksAway <= 0 ? "Within a week" : `Approx ${weeksAway} ${weeksAway === 1 ? "week" : "weeks"} away`}
        </p>
      )}
    </div>
  );
}
