"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/arc/button/button";
import { DateField } from "@/components/ui/DateField";
import { toUKDateStr } from "@/lib/utils";

export type StepConfirmationResult = { ok: true } | { ok: false; error: string };

export function InlineStepConfirmation({ onConfirm, onCancel, dateLabel = "Step completion date" }: {
  onConfirm: (date: string) => Promise<StepConfirmationResult>;
  onCancel: () => void;
  dateLabel?: string;
}) {
  const today = toUKDateStr(new Date());
  const [date, setDate] = useState(today);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const valid = date !== "" && date <= today;

  return (
    <form aria-label="Confirm step" className="hw-panel hw-panel-compact" aria-busy={saving}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || inFlight.current) return;
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      }}
      onSubmit={async (event) => {
        event.preventDefault();
        if (!valid || inFlight.current) return;
        inFlight.current = true;
        setSaving(true);
        setError(null);
        try {
          const result = await onConfirm(date);
          if (!result.ok) setError(result.error);
        } catch {
          setError("Couldn’t confirm the step. Try again.");
        } finally {
          inFlight.current = false;
          setSaving(false);
        }
      }}>
      <div className="hw-panel-row">
        <DateField className="agent-input" aria-label={dateLabel} max={today} value={date} autoFocus
          required readOnly={saving} onChange={(event) => setDate(event.target.value)} />
      </div>
      <div className="hw-panel-foot">
        <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={onCancel}>Cancel</Button>
        <Button type="submit" size="sm" disabled={saving || !valid}>{saving ? "Confirming…" : "Confirm step"}</Button>
      </div>
      {error && <p className="hw-error-s" role="alert">{error}</p>}
    </form>
  );
}
