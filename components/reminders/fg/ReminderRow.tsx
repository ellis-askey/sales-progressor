"use client";

// ReminderRow — the ONE canonical reminder anatomy for the Future Glass Reminders
// workspace, with purpose-specific variants per bucket (attention/upcoming/autopilot/
// chased/snoozed). Every bucket renders this same component; the variant decides which
// parts of the shared anatomy are shown and how they are weighted. Presentation only:
// takes a resolved model + an actions slot + onViewAutomation.
//
// The milestone side and the actual chase recipient can differ.
import { Collapse } from "@/components/ui/Collapse";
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
  side?: "vendor" | "purchaser";
  urgency?: { u: ReminderUrg; label: string } | null;
  context?: string | null;
  recipient?: Recipient | null;
  participantName?: string; // Appointment identity only. A participant is not a chase recipient.
  chaseHistory?: string | null;   // "Chased twice" / "Not chased yet"
  lastChased?: string | null;     // "Last chased 3 days ago by you / Autopilot / <name>"
  reply?: string | null;          // "No reply yet"
  manualReason?: string | null;   // autopilot "why this is manual" (info / solicitor-handover)
  chased?: ChasedStatus | null;   // chased variant's status block
  automation?: { iso: string; pausedUntil?: string | null } | null;
  wake?: string | null;
  escalation?: string | null;
  affordance?: ReactNode;
  historyButton?: ReactNode;      // "View chase history" opener (replaces the plain chase-count text)
  contextual?: ReactNode;         // extra actions revealed inside the context disclosure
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
export function ReminderRow({ model, actions, onViewAutomation, grouped }: {
  model: ReminderRowModel; actions?: ReactNode; onViewAutomation?: () => void; grouped?: boolean;
}) {
  const m = model;
  const propertyIdentity = m.property && <>
    {m.property.photoUrl !== undefined && <span className="rem-property-thumb"><PropertyThumb photoUrl={m.property.photoUrl} size={36} /></span>}
    <span className="hw-prop-copy"><span className="hw-prop-l1">{m.property.line}</span>
    {m.property.location && <span className="hw-prop-town">{m.property.location}</span>}</span>
  </>;
  const [showContext, setShowContext] = useState(false);
  const contextId = useId();
  const r = m.recipient;
  const side = m.side ?? r?.roleType;
  const role = side === "vendor" ? "Seller" : side === "purchaser" ? "Buyer" : null;
  const history = [m.chaseHistory, m.reply].filter(Boolean).join(", ");
  const hasDetails = r || m.lastChased || m.chased || m.automation || m.wake || m.escalation || m.manualReason || m.affordance;
  const title = <span className="hw-req-line">{m.requirement}</span>;
  return (
    <div className={`hw-row rem-row rem-row-${m.variant}${grouped ? " rem-row-grouped" : ""}${m.exiting ? " rem-exit" : ""}${m.flashing ? " rem-flash" : ""}`}>
      <div className="hw-row-main">
        {!grouped && m.property && (m.property.href
          ? <Link className="hw-prop" href={m.property.href} title={[m.property.line, m.property.location].filter(Boolean).join(", ")}>{propertyIdentity}</Link>
          : <span className="hw-prop">{propertyIdentity}</span>)}

        <span className="rem-task-avatar" aria-hidden>
          {r?.people && r.people.length > 1 ? <AvatarStack people={r.people} size={28} /> :
            <ContactAvatar contact={{ name: r?.name || m.participantName || role || "Reminder", roleType: r?.roleType ?? m.side }}
              sideTint={m.side} size={30} art={false} image={r?.image} />}
        </span>
        <div className="rem-task-copy">
          {m.context ? <button type="button" className="rem-task-title" aria-expanded={showContext}
            aria-controls={contextId} onClick={() => setShowContext(open => !open)}>
            {title}<CaretRight size={12} weight="bold" aria-hidden />
          </button> : title}
          <div className="rem-task-meta">
            {role && <span>{role}</span>}
            {m.urgency && <span className="hw-urgency" data-u={m.urgency.u}><span className="hw-status">{m.urgency.label}</span></span>}
            {m.historyButton || (history && <span>{history}</span>)}
          </div>
        </div>
        {m.context && <Collapse className="rem-task-disclosure" open={showContext}><div id={contextId} aria-hidden={!showContext}><p className="rem-task-context">{m.context}</p>{m.contextual && <div className="rem-context-actions">{m.contextual}</div>}</div></Collapse>}
        {hasDetails && <div className="rem-details">
          {(r || m.lastChased) && <div className="rem-contact-line">
            {r && <span>Chasing {r.href ? <Link href={r.href} className="rem-recipient-name rem-recipient-link">{r.name}</Link> :
              <span className="rem-recipient-name">{r.name}</span>}</span>}
            {m.lastChased && <span className="rem-last-chased">{m.lastChased}</span>}
          </div>}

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
