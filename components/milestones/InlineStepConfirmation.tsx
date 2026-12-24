"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/arc/button/button";
import { InlinePanelDate } from "@/components/ui/InlinePanelDate";
import { toUKDateStr } from "@/lib/utils";

export type StepConfirmationResult = { ok: true } | { ok: false; error: string };

// Inline "Confirm step" panel for the Reminders surface. Always captures the
// CONFIRMATION date (when the agent confirmed the step — today by default,
// editable so a late confirmation can be backdated; never in the future). When
// `eventDateLabel` is set (milestones whose definition carries eventDateRequired —
// survey, valuation, exchange, completion), a SECOND field captures the real
// EVENT date, which may be in the future (a booking) and is clearly labelled.
// The two dates are kept distinct end-to-end: confirmation → completedAt,
// event → eventDate.
export function InlineStepConfirmation({ onConfirm, onCancel, eventDateLabel }: {
  onConfirm: (confirmationDate: string, eventDate?: string) => Promise<StepConfirmationResult>;
  onCancel: () => void;
  eventDateLabel?: string;
}) {
  const today = toUKDateStr(new Date());
  const [confirmationDate, setConfirmationDate] = useState(today);
  const [eventDate, setEventDate] = useState(today);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const needsEvent = !!eventDateLabel;
  const valid = confirmationDate !== "" && confirmationDate <= today && (!needsEvent || eventDate !== "");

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
          const result = await onConfirm(confirmationDate, needsEvent ? eventDate : undefined);
          if (!result.ok) setError(result.error);
        } catch {
          setError("Couldn’t confirm the step. Try again.");
        } finally {
          inFlight.current = false;
          setSaving(false);
        }
      }}>
      <InlinePanelDate label="Confirmation date" max={today} value={confirmationDate} autoFocus
        required readOnly={saving} onChange={(event) => setConfirmationDate(event.target.value)} />
      {eventDateLabel && (
        <InlinePanelDate label={eventDateLabel} value={eventDate}
          required readOnly={saving} onChange={(event) => setEventDate(event.target.value)} />
      )}
      <div className="hw-panel-foot">
        <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={onCancel}>Cancel</Button>
        <Button type="submit" size="sm" disabled={saving || !valid}>{saving ? "Confirming…" : "Confirm step"}</Button>
      </div>
      {error && <p className="hw-error-s" role="alert">{error}</p>}
    </form>
  );
}
