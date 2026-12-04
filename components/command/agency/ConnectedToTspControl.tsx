"use client";

// Interactive "Connected to TSP" toggle for an agency (Command Centre settings tab).
// When on, the agency may hand sales to TSP's own progression team and its new sales
// default to "send to us". This is the explicit per-agency marker that replaced the
// old hardcoded legacy agency-name list. Optimistic with rollback on error.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setAgencyConnectedToTspAction } from "@/app/actions/agency-tsp";

export function ConnectedToTspControl({
  agencyId,
  initialValue,
}: {
  agencyId: string;
  initialValue: boolean;
}) {
  const router = useRouter();
  const [on, setOn] = useState(initialValue);
  const [saving, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function toggle() {
    const next = !on;
    setOn(next);
    setError(null);
    startTransition(async () => {
      const res = await setAgencyConnectedToTspAction({ agencyId, value: next });
      if (!res.ok) {
        setError(res.error);
        setOn(!next);
      } else {
        router.refresh();
      }
    });
  }

  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[13px] font-medium text-neutral-100">Connected to TSP</div>
          <p className="mt-1 text-[12px] leading-relaxed text-neutral-500">
            This agency may hand sales to our own progression team, and its new sales
            default to &ldquo;send to us&rdquo;. Leave off for agencies that progress
            in-house or route to their own external progression partner.
          </p>
          {error && <p className="mt-1 text-[12px] text-red-400">{error}</p>}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Connected to TSP"
          disabled={saving}
          onClick={toggle}
          className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-40"
          style={{ background: on ? "#2563eb" : "#3f3f46" }}
        >
          <span
            className="inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform"
            style={{ transform: on ? "translateX(18px)" : "translateX(3px)" }}
          />
        </button>
      </div>
    </div>
  );
}
