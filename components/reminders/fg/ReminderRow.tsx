"use client";

// ReminderRow — the ONE canonical reminder anatomy for the Future Glass Reminders
// workspace, with purpose-specific variants per bucket (attention/upcoming/autopilot/
// chased/snoozed). Every bucket renders this same component; the variant decides which
// parts of the shared anatomy are shown and how they are weighted. Presentation only:
// takes a resolved model + an actions slot + onViewAutomation.
//
// Anatomy (content cell, top → bottom):
//   1. Outstanding requirement           (.hw-req-line) — GENERIC, no person names
//   2. Semantic urgency + due            (.hw-urgency, data-u dot + AA ink)
//   3. Context string                    (.rem-context) — role-based, visible by default,
//                                         canonical Read-more; never a tinted box
//   4. Recipient                         (avatar + name) — the actual person being chased,
//                                         distinct from the responsible role in the context
//   5. Chase history / reply             OR the chased status block
//   6. Automation surface (autopilot)    OR wake line (snoozed)
//   7. Conditional affordance
// Actions are a right-anchored, TOP-aligned column so their position never depends on the
// requirement/context length. No decorative middle-dot separators.

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { CaretRight, Warning, PaperPlaneTilt } from "@phosphor-icons/react";
import { AvatarStack, ContactAvatar } from "@/components/ui/Avatar";
import { AutoChaseCountdown } from "@/components/reminders/AutoChaseCountdown";

export type ReminderUrg = "attention" | "warn" | "info" | "pending" | "neutral" | "ok";
export type ReminderVariant = "attention" | "upcoming" | "autopilot" | "chased" | "snoozed";

export type ChasedStatus = { sent?: string | null; count?: string | null; reply?: string | null; nextDue?: string | null };
export type Recipient = { people?: { name: string; roleType: string; image?: string | null }[]; name: string; roleType: string; href?: string | null; image?: string | null };

export type ReminderRowModel = {
  id: string;
  variant: ReminderVariant;
  property?: { line: string; location: string; href: string } | null; // only when ungrouped
  requirement: string;
  urgency?: { u: ReminderUrg; label: string } | null;
  context?: string | null;
  recipient?: Recipient | null;
  chaseHistory?: string | null;   // "Chased twice"
  reply?: string | null;          // "No reply yet"
  chased?: ChasedStatus | null;   // chased variant's status block
  automation?: { iso: string; pausedUntil?: string | null } | null;
  wake?: string | null;
  escalation?: string | null;
  affordance?: ReactNode;
  exiting?: boolean;
  flashing?: boolean;
};

// Canonical Read-more disclosure: clamp to `lines`, reveal the toggle only when the text
// overflows a full-width measurement that stays independent of the inline toggle.
export function ClampText({ text, lines = 2 }: { text: string; lines?: number }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const measure = () => {
      const limit = parseFloat(getComputedStyle(el).lineHeight) * lines;
      setOverflows(el.getBoundingClientRect().height > limit + 1);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, [text, lines]);
  return (
    <div className="rem-context-wrap">
      <p ref={ref} className="rem-context rem-context-measure" aria-hidden="true">{text}</p>
      <p className={`rem-context${open && overflows ? " is-open" : ""}`} style={open && overflows ? undefined : ({ WebkitLineClamp: lines } as React.CSSProperties)}>{text}</p>
      {overflows && <button type="button" className="rem-readmore" aria-expanded={open} onClick={() => setOpen((o) => !o)}>{open ? "Read less" : "Read more"}</button>}
    </div>
  );
}

function RecipientChip({ r }: { r: Recipient }) {
  const name = r.href ? <Link href={r.href} className="rem-recipient-name rem-recipient-link">{r.name}</Link> : <span className="rem-recipient-name">{r.name}</span>;
  return (
    <span className="rem-recipient">
      <span className="rem-recipient-label">Chasing</span>
      {r.people && r.people.length > 1 ? <AvatarStack people={r.people} /> : <ContactAvatar contact={{ name: r.name, roleType: r.roleType }} size={20} art={false} image={r.image} />}
      {name}
    </span>
  );
}

export function ReminderRow({ model, actions, onViewAutomation, grouped }: {
  model: ReminderRowModel; actions?: ReactNode; onViewAutomation?: () => void; grouped?: boolean;
}) {
  const m = model;
  const history = [m.chaseHistory, m.reply].filter(Boolean).join(", ");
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

          {m.recipient && <RecipientChip r={m.recipient} />}

          {history && <span className="rem-meta">{history}</span>}

          {m.chased && (
            <div className="rem-chased">
              {m.chased.sent && <span className="rem-chased-sent"><PaperPlaneTilt size={12} weight="fill" /> {m.chased.sent}</span>}
              {(m.chased.count || m.chased.reply) && <span className="rem-chased-line">{[m.chased.count, m.chased.reply].filter(Boolean).join(", ")}</span>}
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
