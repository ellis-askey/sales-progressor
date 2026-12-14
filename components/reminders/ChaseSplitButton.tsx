"use client";

// The reminders "Deck" primary action: a Chase split-button. The main button
// chases (opens the chase drawer); the attached chevron opens a small menu with
// the two secondary actions that used to sit inline — Mark chased and Mark done.
// Snooze stays a separate button.
//
// Rebuilt on the canonical arc Button (flat coral primary via token override),
// replacing the bespoke .rem-chase CSS, so the Chase CTA is a library component
// (founder-approved flatten, 2026-11-22). The chevron menu rides the canonical
// Popover primitive (portal + flip/shift + edge gutter + locked glass). Used by
// AgentRemindersList.
//
// `solo` renders just the chase button (no chevron/menu) for callers with no
// mark-chased/done equivalent. The file-level "Chase all" passes batch handlers
// + "Mark all chased"/"Mark all done" labels instead.

import { ArrowClockwise, CheckCircle } from "@phosphor-icons/react";
import { PopoverMenuItem } from "@/components/ui/Popover";
import { SplitButton } from "@/components/ui/SplitButton";

export function ChaseSplitButton({
  label = "Chase",
  onChase,
  onMarkChased,
  onMarkDone,
  markChasedLabel = "Mark chased",
  markDoneLabel = "Mark done",
  disabled = false,
  solo = false,
}: {
  label?: string;
  onChase: () => void;
  onMarkChased?: () => void;
  onMarkDone?: () => void;
  markChasedLabel?: string;
  markDoneLabel?: string;
  disabled?: boolean;
  solo?: boolean;
}) {
  return (
    // rem-chase-split carries only the mobile full-width layout (agent-system.css);
    // all visual styling now comes from the canonical SplitButton (arc Button + coral slab).
    <div style={{ position: "relative", flexShrink: 0 }}>
      <SplitButton
        className="rem-chase-split"
        tone="coral"
        label={label}
        onClick={onChase}
        disabled={disabled}
        solo={solo}
        caretLabel="More chase actions"
        menu={(close) => (
          <>
            <PopoverMenuItem
              icon={<ArrowClockwise size={15} weight="bold" style={{ color: "var(--agent-coral-deep)" }} />}
              onClick={() => { onMarkChased?.(); close(); }}
            >
              {markChasedLabel}
            </PopoverMenuItem>
            <PopoverMenuItem
              icon={<CheckCircle size={15} weight="fill" style={{ color: "var(--agent-coral-deep)" }} />}
              onClick={() => { onMarkDone?.(); close(); }}
            >
              {markDoneLabel}
            </PopoverMenuItem>
          </>
        )}
      />
    </div>
  );
}
