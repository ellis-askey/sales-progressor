"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { approveBillingAdjustmentAction, declineBillingAdjustmentAction, requestInfoBillingAdjustmentAction } from "@/app/actions/billing-adjustments";

// D-8 — superadmin decision control for a billing-adjustment request. Approve requires an explicit
// confirm step before the financial mutation (credit/clear); decline + request-info take an optional
// reason. The server executor applies the decision + its audit atomically.
export function BillingAdjustmentDecision({ id, canRequestInfo, feeLabel, invoiced }: { id: string; canRequestInfo: boolean; feeLabel: string; invoiced: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [mode, setMode] = useState<null | "approve" | "decline" | "info">(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) { setError(res.error ?? "Failed."); return; }
      setMode(null); setReason("");
      router.refresh();
    });

  if (mode === null) {
    return (
      <div className="flex flex-col gap-1">
        <div className="flex gap-2">
          <button onClick={() => setMode("approve")} disabled={pending} className="rounded px-2 py-1 text-xs bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30 hover:bg-emerald-500/25">Approve</button>
          <button onClick={() => setMode("decline")} disabled={pending} className="rounded px-2 py-1 text-xs bg-neutral-500/15 text-neutral-200 ring-1 ring-neutral-500/30 hover:bg-neutral-500/25">Decline</button>
          {canRequestInfo && <button onClick={() => setMode("info")} disabled={pending} className="rounded px-2 py-1 text-xs bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30 hover:bg-sky-500/25">Request info</button>}
        </div>
        {error && <div className="text-xs text-red-400">{error}</div>}
      </div>
    );
  }

  const confirmLabel =
    mode === "approve" ? (invoiced ? `Credit ${feeLabel} against the issued invoice` : `Remove the ${feeLabel} charge`)
    : mode === "decline" ? "Decline — the charge stands"
    : "Request further information";

  return (
    <div className="flex flex-col gap-1.5 min-w-[16rem]">
      <div className="text-xs text-neutral-300">{confirmLabel}</div>
      <input
        type="text"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={mode === "info" ? "What do you need from them?" : "Reason (recorded on the audit)"}
        className="rounded bg-neutral-900 ring-1 ring-neutral-700 px-2 py-1 text-xs text-neutral-100"
      />
      <div className="flex gap-2">
        <button
          disabled={pending || (mode === "info" && !reason.trim())}
          onClick={() => run(() =>
            mode === "approve" ? approveBillingAdjustmentAction(id, { decisionReason: reason })
            : mode === "decline" ? declineBillingAdjustmentAction(id, { decisionReason: reason })
            : requestInfoBillingAdjustmentAction(id, { decisionReason: reason }))}
          className="rounded px-2 py-1 text-xs bg-blue-500/20 text-blue-200 ring-1 ring-blue-500/40 hover:bg-blue-500/30 disabled:opacity-50"
        >{pending ? "Working…" : mode === "approve" ? "Confirm" : "Submit"}</button>
        <button onClick={() => { setMode(null); setReason(""); setError(null); }} disabled={pending} className="rounded px-2 py-1 text-xs text-neutral-400 hover:text-neutral-200">Cancel</button>
      </div>
      {error && <div className="text-xs text-red-400">{error}</div>}
    </div>
  );
}
