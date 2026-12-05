"use client";

// Date-capture prompt shown when an exchange/completion step (VM19/PM26/VM20/
// PM27) is confirmed from a "Done" button (reminders page, in-file reminders
// tab, work queue, next-action card). The Steps tab captures the real event
// date inline before confirming; this gives the Reminders surfaces the same
// capture so the recorded exchange/completion date is correct and the
// completion email isn't wrongly suppressed by the 24h staleness rule.
//
// Reuses the canonical Modal + Button primitives and the same getEventDateLabel
// + date-input pattern as components/milestones/MilestoneRow.tsx.

import { useState } from "react";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import type { CSSProperties } from "react";
import { Button, buttonClasses } from "@/components/arc/button/button";
import { getEventDateLabel } from "@/lib/portal-copy";
import { DateField } from "@/components/ui/DateField";

// The four bilateral exchange/completion codes that carry a real-world date.
const DATE_PROMPT_CODES = new Set(["VM19", "PM26", "VM20", "PM27"]);

export function milestoneNeedsDatePrompt(code: string | null | undefined): boolean {
  return !!code && DATE_PROMPT_CODES.has(code);
}

function todayStr(): string {
  return new Date().toISOString().split("T")[0];
}

export function ConfirmMilestoneDateModal({
  open,
  milestoneCode,
  milestoneName,
  loading = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  milestoneCode: string | null;
  milestoneName?: string;
  loading?: boolean;
  onConfirm: (eventDate: string) => void;
  onClose: () => void;
}) {
  const [date, setDate] = useState(todayStr());

  const isExchange = milestoneCode === "VM19" || milestoneCode === "PM26";
  const heading = isExchange ? "Confirm exchange" : "Confirm completion";
  const label = milestoneCode ? getEventDateLabel(milestoneCode) : "Date";

  return (
    <GlassDrawer
      open={open}
      onClose={onClose}
      mode="modal"
      dismissOnBackdrop={!loading}
      title={heading}
      subtitle={milestoneName}
      footer={
        <>
          <button type="button" className={buttonClasses({ variant: "secondary", size: "sm" })} onClick={onClose} disabled={loading}>
            Cancel
          </button>
          <Button variant="primary" size="sm" loading={loading} disabled={!date} onClick={() => onConfirm(date)} style={{ ["--foreground"]: "#FF6B4A", ["--background"]: "#ffffff" } as CSSProperties}>
            Confirm
          </Button>
        </>
      }
    >
        <label className="block text-xs text-slate-900/50 mb-1">{label}</label>
        <DateField
          value={date}
          max={todayStr()}
          onChange={(e) => setDate(e.target.value)}
          className="glass-input px-2 py-1.5 text-sm"
          wrapperStyle={{ display: "inline-block" }}
        />
        <p className="text-[10px] text-slate-900/50 mt-2">
          {date && date !== todayStr()
            ? "This step will be recorded as completed on the selected date."
            : "Set to today. Change the date if this step was completed earlier."}
        </p>
    </GlassDrawer>
  );
}
