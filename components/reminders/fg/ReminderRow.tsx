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
// Actions sit alongside the recipient and history, wrapping together when space runs out.

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { CaretRight, Warning, PaperPlaneTilt } from "@phosphor-icons/react";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { AvatarStack, ContactAvatar } from "@/components/ui/Avatar";
import { AutoChaseCountdown } from "@/components/reminders/AutoChaseCountdown";

export type ReminderUrg = "attention" | "warn" | "info" | "pending" | "neutral" | "ok";
export type ReminderVariant = "attention" | "upcoming" | "autopilot" | "chased" | "snoozed";

export type ChasedStatus = { sent?: string | null; count?: string | null; reply?: string | null; nextDue?: string | null };
export type Recipient = { people?: { name: string; roleType: string; image?: string | null }[]; name: string; roleType: string; href?: string | null; image?: string | null };

export type ReminderRowModel = {
  id: string;
  variant: ReminderVariant;
  property?: { photoUrl?: string | null; line: string; location: string; href?: string } | null; // only when ungrouped
  requirement: string;
  urgency?: { u: ReminderUrg; label: string } | null;
  context?: string | null;
  recipient?: Recipient | null;
  chaseHistory?: string | null;   // "Chased twice" / "Not chased yet"
  lastChased?: string | null;     // "Last chased 3 days ago by you / Autopilot / <name>"
  reply?: string | null;          // "No reply yet"
  manualReason?: string | null;   // autopilot "why this is manual" (info / solicitor-handover)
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
  const id = useId();
  const ref = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [clamped, setClamped] = useState(true);
  const [size, setSize] = useState({ full: 0, limit: 0 });
  const overflows = size.full > size.limit + 1;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const limit = parseFloat(getComputedStyle(el).lineHeight) * lines;
      const full = el.getBoundingClientRect().height;
      setSize((previous) => previous.full === full && previous.limit === limit ? previous : { full, limit });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, [text, lines]);

  function toggle() {
    const next = !open;
    const root = document.documentElement;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
      root.dataset.rm === "1" || root.dataset.hwMotion === "reduced";
    setClamped(!next && reduced);
    setOpen(next);
  }

  return (
    <div className="rem-context-wrap">
      <p ref={ref} className="rem-context rem-context-measure" aria-hidden="true">{text}</p>
      <div id={id} className="rem-context-viewport" style={{ height: size.full ? (open || !overflows ? size.full : size.limit) : undefined }}
        onTransitionEnd={(event) => { if (event.target === event.currentTarget && event.propertyName === "height" && !open) setClamped(true); }}>
        <p className="rem-context" data-clamped={(!size.full || (overflows && !open && clamped)) || undefined}
          style={{ WebkitLineClamp: lines }}>{text}</p>
      </div>
      {overflows && <button type="button" className="rem-readmore" aria-expanded={open} aria-controls={id}
        onClick={toggle}>{open ? "Read less" : "Read more"}</button>}
    </div>
  );
}
function RecipientChip({ r, history }: { r: Recipient; history: ReactNode }) {
  const name = r.href ? <Link href={r.href} className="rem-recipient-name rem-recipient-link">{r.name}</Link> : <span className="rem-recipient-name">{r.name}</span>;
  return (
    <span className="rem-recipient">
      <span className="rem-recipient-label">Chasing</span>
      {r.people && r.people.length > 1 ? <AvatarStack people={r.people} size={24} /> : <ContactAvatar contact={{ name: r.name, roleType: r.roleType }} size={24} art={false} image={r.image} />}
      <span className="rem-person">{name}{history}</span>
    </span>
  );
}

export function ReminderRow({ model, actions, onViewAutomation, grouped }: {
  model: ReminderRowModel; actions?: ReactNode; onViewAutomation?: () => void; grouped?: boolean;
}) {
  const m = model;
  const propertyIdentity = m.property && <>
    {m.property.photoUrl !== undefined && <span className="rem-property-thumb"><PropertyThumb photoUrl={m.property.photoUrl} size={36} /></span>}
    <span className="hw-prop-copy"><span className="hw-prop-l1">{m.property.line}</span>
    {m.property.location && <span className="hw-prop-town">{m.property.location}</span>}</span>
  </>;
  const history = [m.chaseHistory, m.reply].filter(Boolean).join(", ");
  const chaseDetails = <>
    {history && <span className="rem-meta">{history}</span>}
    {m.lastChased && <span className="rem-meta rem-last-chased">{m.lastChased}</span>}
  </>;
  const hasDetails = m.recipient || history || m.lastChased || m.chased || m.automation || m.wake || m.escalation || m.manualReason || m.affordance;
  return (
    <div className={`hw-row rem-row rem-row-${m.variant}${grouped ? " rem-row-grouped" : ""}${m.exiting ? " rem-exit" : ""}${m.flashing ? " rem-flash" : ""}`}>
      <div className="hw-row-main">
        {!grouped && m.property && (m.property.href
          ? <Link className="hw-prop" href={m.property.href} title={[m.property.line, m.property.location].filter(Boolean).join(", ")}>{propertyIdentity}</Link>
          : <span className="hw-prop">{propertyIdentity}</span>)}

        <div className="hw-req rem-req">
          <span className="hw-req-line">{m.requirement}</span>

          {m.urgency && (
            <span className="hw-urgency" data-u={m.urgency.u}>
              <span className="hw-dot" aria-hidden />
              <span className="hw-status">{m.urgency.label}</span>
            </span>
          )}
        </div>

        {m.context && <ClampText text={m.context} />}

        {hasDetails && <div className="rem-details">
          {m.recipient ? <RecipientChip r={m.recipient} history={chaseDetails} /> : chaseDetails}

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
          {m.manualReason && <span className="rem-reason">{m.manualReason}</span>}
          {m.affordance}
        </div>}

        {actions && <div className="hw-actions rem-actions">{actions}</div>}
      </div>
    </div>
  );
}

export default ReminderRow;
