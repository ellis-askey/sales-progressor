"use client";

// ReminderRow — the ONE canonical reminder anatomy for the Future Glass Reminders
// workspace, with purpose-specific variants for each operational bucket (attention /
// upcoming / autopilot / chased / snoozed). Every bucket renders this same component;
// the variant only decides which parts of the shared anatomy are shown and how they are
// weighted. Presentation only — it takes a fully-resolved model plus an `actions` slot
// and an onViewAutomation callback; the owning group builds the model and wires the real
// handlers.
//
// Anatomy (top → bottom in the content cell):
//   1. Outstanding requirement            (.hw-req-line)
//   2. Semantic urgency + due date        (.hw-urgency, data-u dot + AA ink)
//   3. Context string — visible by default, natural supporting text (.rem-context),
//      with a canonical Read more after a few lines; never a tinted box.
//   4. Recipient · chase history · reply  (.rem-meta)  OR the chased status block
//   5. Automation surface (autopilot)     OR wake line (snoozed)
//   6. Conditional affordance (add solicitor / email / fallback)
// Actions sit in their own right-anchored, top-aligned column so their horizontal
// position never depends on the requirement/context length and an expanded description
// never nudges them.

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { CaretRight, Warning, PaperPlaneTilt } from "@phosphor-icons/react";
import { AutoChaseCountdown } from "@/components/reminders/AutoChaseCountdown";

export type ReminderUrg = "attention" | "warn" | "info" | "pending" | "neutral" | "ok";
export type ReminderVariant = "attention" | "upcoming" | "autopilot" | "chased" | "snoozed";

export type ChasedStatus = { sent?: string | null; count?: string | null; reply?: string | null; nextDue?: string | null };

export type ReminderRowModel = {
  id: string;
  variant: ReminderVariant;
  /** address, shown only for an ungrouped (single-reminder) file — otherwise the
   *  group header carries it and the row leads with the requirement. */
  property?: { line: string; location: string; href: string } | null;
  requirement: string;
  urgency?: { u: ReminderUrg; label: string } | null;
  context?: string | null;
  recipient?: { label: string; href?: string | null } | null;
  /** generic supporting line (chase history + reply) for attention / upcoming. */
  meta?: string | null;
  /** chased status block (sent / count / reply / next due). */
  chased?: ChasedStatus | null;
  /** autopilot surface. */
  automation?: { iso: string; pausedUntil?: string | null } | null;
  /** snoozed wake line, e.g. "Wakes Mon 5 Jan". */
  wake?: string | null;
  escalation?: string | null;
  affordance?: ReactNode;
  exiting?: boolean;
  flashing?: boolean;
};

// Canonical Read-more disclosure: clamp to `lines`, reveal the toggle only when the
// text actually overflows the clamp (measured once against the clamped box).
export function ClampText({ text, lines = 2 }: { text: string; lines?: number }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el || open) return;
    setOverflows(el.scrollHeight - el.clientHeight > 2);
  }, [text, lines, open]);
  return (
    <div className="rem-context-wrap">
      <p ref={ref} className={`rem-context${open ? " is-open" : ""}`} style={open ? undefined : ({ WebkitLineClamp: lines } as React.CSSProperties)}>{text}</p>
      {overflows && <button type="button" className="rem-readmore" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? "Read less" : "Read more"}</button>}
    </div>
  );
}

export function ReminderRow({ model, actions, onViewAutomation, grouped }: {
  model: ReminderRowModel; actions?: ReactNode; onViewAutomation?: () => void; grouped?: boolean;
}) {
  const m = model;
  return (
    <div className={`hw-row rem-row rem-row-${m.variant}${grouped ? " rem-row-grouped" : ""}${m.exiting ? " rem-exit" : ""}${m.flashing ? " rem-flash" : ""}`}>
      <div className="hw-row-main">
        {!grouped && m.property && (
          <Link className="hw-prop" href={m.property.href} title={`${m.property.line}${m.property.location ? ", " + m.property.location : ""}`}>
            <span className="hw-prop-l1">{m.property.line}</span>
            {m.property.location && <span className="hw-prop-town">{m.property.location}</span>}
          </Link>
        )}

        <div className="hw-req rem-req">
          <span className="hw-req-line">{m.requirement}</span>

          {m.urgency && (
            <span className="hw-urgency" data-u={m.urgency.u}>
              <span className="hw-dot" aria-hidden />
              <span className="hw-status">{m.urgency.label}</span>
            </span>
          )}

          {m.context && <ClampText text={m.context} />}

          {m.recipient && (
            <span className="rem-meta">
              {m.recipient.href ? <>Chasing <Link href={m.recipient.href} className="rem-meta-link">{m.recipient.label}</Link></> : m.recipient.label}
            </span>
          )}
          {m.meta && <span className="rem-meta">{m.meta}</span>}

          {m.chased && (
            <div className="rem-chased">
              {m.chased.sent && <span className="rem-chased-sent"><PaperPlaneTilt size={12} weight="fill" /> {m.chased.sent}</span>}
              {(m.chased.count || m.chased.reply) && <span className="rem-chased-line">{[m.chased.count, m.chased.reply].filter(Boolean).join(" · ")}</span>}
              {m.chased.nextDue && <span className="rem-chased-next">{m.chased.nextDue}</span>}
            </div>
          )}

          {m.automation && (
            <div className="rem-auto">
              <span className="rem-auto-eyebrow">Next automated chase</span>
              <AutoChaseCountdown iso={m.automation.iso} pausedUntil={m.automation.pausedUntil} onView={onViewAutomation} />
            </div>
          )}

          {m.wake && <span className="rem-wake"><CaretRight size={11} weight="bold" /> {m.wake}</span>}

          {m.escalation && <span className="rem-esc"><Warning size={12} weight="fill" /> {m.escalation}</span>}
          {m.affordance}
        </div>

        {actions && <div className="hw-actions rem-actions">{actions}</div>}
      </div>
    </div>
  );
}

export default ReminderRow;
