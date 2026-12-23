"use client";

// Shared snooze popover for every reminder surface (Reminders page rows +
// "Snooze all", and the property-file Reminders tab). Replaces the three
// near-identical bespoke menus that only offered quick durations.
//
// Adds: an optional reason (logged against the reminder + posted to the file's
// Activity tab by the snooze action), and a "pick a date" alternative to the
// quick gaps. Rides the canonical Popover primitive (portal + flip/shift + edge
// gutter + locked glass surface); the Popover never dismisses on scroll, which
// is what the reason field needs on mobile when the keyboard scrolls the window
// (was critique #276, previously hand-handled).

import "./snooze-quick-choices.css";
import { cloneElement, useState } from "react";
import type { CSSProperties } from "react";
import { Button } from "@/components/arc/button/button";
import { AccountPrimaryButton } from "@/components/ui/AccountPrimaryButton";
import { AgentTextarea } from "@/components/ui/AgentTextarea";
import { DateField } from "@/components/ui/DateField";
import { Popover, Tooltip } from "@/components/ui/Popover";
import { AnimatedClock } from "@/components/ui/AnimatedClock";
import { SnoozeBell } from "@/components/ui/SnoozeBell";
import { BellSimpleZ } from "@phosphor-icons/react";
// Pure date helpers (client-safe) — mirror the server's wake maths so the
// subtext can preview the exact morning the reminder resurfaces.
import { reminderWakeTime } from "@/lib/reminders/snooze-time";
import { toUKDateStr } from "@/lib/utils";

export interface SnoozeChoice {
  hours?: number;
  untilISO?: string;
  reason: string | null;
}

// Day-based labels (critique #281): the wake maths always lands at 06:00 UK on
// the target morning (and rolls off weekends/bank holidays), so hour labels
// ("24 h") described something that never literally happened. The hour values
// stay as the wire format — snoozeReminderLog turns them into mornings.
const QUICK = [
  { label: "Tomorrow", hours: 24 },
  { label: "In 2 days", hours: 48 },
  { label: "In 3 days", hours: 72 },
  { label: "Next week", hours: 168 },
];

export function SnoozeQuickChoices({ selected, onSelect, disabled }: {
  selected: number | null;
  onSelect: (hours: number) => void;
  disabled?: boolean;
}) {
  return <div className="snooze-quick-choices" role="group" aria-label="Quick snooze options"
    style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 6 }}>
    {QUICK.map(({ label, hours }) => (
      <button key={hours} type="button" aria-pressed={selected === hours} disabled={disabled}
        onClick={() => onSelect(hours)}
        className={`agent-segment-pill agent-segment-pill-sm${selected === hours ? " on" : ""}`}
        style={{ width: "100%", justifyContent: "center", textAlign: "center" }}>
        {label}
      </button>
    ))}
  </div>;
}

export function SnoozeMenu({
  onConfirm,
  disabled,
  variant = "row",
  label = variant === "hub-icon" ? "Snooze" : "Snooze all",
  count,
  groupSize,
  subtextVerb = "Comes back",
  showReason = true,
}: {
  onConfirm: (choice: SnoozeChoice) => void | boolean | Promise<void | boolean>;
  disabled?: boolean;
  variant?: "row" | "all" | "icon" | "icon-circle" | "hub-icon";
  label?: string;
  count?: number;
  /** Future Glass property header already displays the group total. */
  groupSize?: number;
  // "icon" variant: the verb for the subtext ("Comes back" for a reminder,
  // "Sends" for a chase). Default reads as a reminder resurfacing.
  subtextVerb?: string;
  showReason?: boolean;
}) {
  const [hours, setHours] = useState<number | null>(null);
  const [dateVal, setDateVal] = useState("");
  const [reason, setReason] = useState("");

  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const ukToday = toUKDateStr(new Date());
  const tomorrow = new Date(+new Date(ukToday + "T00:00:00Z") + 86_400_000).toISOString().slice(0, 10);
  const canConfirm = !!hours || dateVal >= tomorrow;

  // Clear the fields each time the popover opens (fires on the trigger click).
  function reset() { if (!failed && !pending) { setHours(null); setDateVal(""); setReason(""); } }

  const triggerBtn = variant === "hub-icon" ? (
    <button type="button" className="hw-icbtn hw-action-circle hw-snooze" aria-label={label} onClick={reset} disabled={disabled}><SnoozeBell /></button>
  ) : variant === "icon-circle" ? (
    // Canonical circular icon control (Future Glass rows): a quiet snooze bell on the
    // shared .agent-icon-btn primitive (40px hit area, neutral hover, focus ring).
    <button
      type="button"
      onClick={reset}
      disabled={disabled}
      title="Snooze"
      aria-label="Snooze"
      className="agent-icon-btn agent-icon-btn-md hw-snooze"
    >
      <SnoozeBell />
    </button>
  ) : variant === "icon" ? (
    // Compact icon trigger (the file's Next-action card): a snooze bell.
    <button
      type="button"
      onClick={reset}
      disabled={disabled}
      title="Snooze"
      aria-label="Snooze"
      style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 30, height: 30, borderRadius: 8, cursor: "pointer", color: "var(--agent-text-secondary)", background: "transparent", border: "none", transition: "background 140ms ease" }}
      className="agent-hover-row"
    >
      <BellSimpleZ size={16} weight="regular" />
    </button>
  ) : variant === "all" && groupSize !== undefined ? (
    <button type="button" className="hw-quiet hw-snooze" onClick={reset} disabled={disabled}>
      <span className="rem-snooze-bell"><SnoozeBell /></span>
      {label}{count && count !== groupSize ? ` (${count})` : ""}
    </button>
  ) : (
    <Button
      onClick={reset}
      disabled={disabled}
      title="Snooze"
      variant={variant === "all" ? "ghost" : "secondary"}
      size="sm"
      style={{ flexShrink: 0, whiteSpace: "nowrap" }}
    >
      {/* Canonical animated clock — ticks on hover/focus of this button via the
          icon's own shared rule (no rem-clock-btn class needed). */}
      {variant === "all" ? (
        <>
          <AnimatedClock />
          {` ${label}${count && count !== groupSize ? ` (${count})` : ""}`}
        </>
      ) : (
        <>
          {/* Row action: icon-only on desktop (compact); on mobile the "Snooze"
              label sits to the LEFT of the clock, clock on the right (founder). */}
          <span className="sm:hidden" style={{ marginRight: 4 }}>Snooze</span>
          <AnimatedClock />
        </>
      )}
    </Button>
  );

  // A disabled trigger must not open — render it bare (the Popover anchor would
  // otherwise still toggle on click).
  if (disabled && !pending) return triggerBtn;

  return (
    <Popover preset="popover" placement="bottom-end" width={232} focusFirstOnKeyboardOpen restoreTriggerFocus trigger={(open) => {
      const trigger = cloneElement(triggerBtn, { "aria-expanded": open });
      return variant === "hub-icon" ? <Tooltip passive content={label}>{trigger}</Tooltip> : trigger;
    }}>
      {(close, appearance) => {
        const ConfirmButton = appearance === "futureglass" ? AccountPrimaryButton : Button;
        async function confirm() {
          if (!canConfirm || pending) return;
          setPending(true);
          setFailed(false);
          try {
            const result = await onConfirm(dateVal ? { untilISO: dateVal, reason: reason.trim() || null } : { hours: hours ?? 24, reason: reason.trim() || null });
            if (result === false) setFailed(true);
            else close();
          } catch {
            setFailed(true);
          } finally {
            setPending(false);
          }
        }
        const wakeLabel = canConfirm
          ? reminderWakeTime({ hours: hours ?? undefined, untilISO: dateVal || undefined }).toLocaleDateString("en-GB", { timeZone: "Europe/London", weekday: "long", day: "numeric", month: "short" })
          : null;
        return (
          <>
            <p style={{ margin: "0 0 8px", fontSize: 11, fontWeight: 700, letterSpacing: "-0.01em", color: "var(--agent-text-muted)" }}>
              Snooze until
            </p>

            <div style={{ marginBottom: 8 }}>
              <SnoozeQuickChoices selected={dateVal ? null : hours} disabled={pending}
                onSelect={(value) => { setHours(value); setDateVal(""); }} />
            </div>
            {/* Or a specific date */}
            <DateField
              aria-label="Snooze until date"
              wrapperClassName="snooze-date"
              disabled={pending}
              value={dateVal}
              min={tomorrow}
              onChange={(e) => { setDateVal(e.target.value); setHours(null); }}
              className="agent-input agent-input-sm"
              style={{ width: "100%", fontSize: 12 }}
              wrapperStyle={{ marginBottom: 10 }}
            />

            {/* Optional reason */}
            {showReason && <AgentTextarea
              aria-label="Reason for snoozing (optional)"
              disabled={pending}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why? (optional)"
              rows={2}
              style={{ width: "100%", fontSize: 12, marginBottom: 10, lineHeight: 1.4, minHeight: 52, padding: "8px 10px" }}
            />}

            <ConfirmButton onClick={confirm} disabled={!canConfirm || pending} size="sm"
              style={{ width: "100%", justifyContent: "center", textAlign: "center",
                ...(appearance !== "futureglass" ? { "--foreground": "#FF6B4A", "--background": "#ffffff" } : {}),
              } as CSSProperties}>
              {pending ? "Snoozing…" : count && count > 1 ? `Snooze all ${count}` : "Snooze"}
            </ConfirmButton>

            {failed && <p role="alert" style={{ fontSize: 12 }}>Unable to snooze. Your choices are still here so you can try again.</p>}

            {/* Wake preview — below the button, naming the real morning. */}
            <p style={{ margin: "8px 0 0", fontSize: 10.5, color: "var(--agent-text-muted)", lineHeight: 1.4, textAlign: "center" }}>
              {wakeLabel ? `${subtextVerb} ${wakeLabel} at 6am` : `${subtextVerb} at 6am on a working day`}
            </p>
          </>
        );
      }}
    </Popover>
  );
}
