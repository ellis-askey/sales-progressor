"use client";

import { useEffect, useRef, useState } from "react";
import { AddressBook, Pen, CopySimple, EnvelopeSimple, Phone } from "@phosphor-icons/react";
import { copyToClipboard } from "@/lib/utils/clipboard";
import { ContactAvatar } from "./Avatar";
import { Popover } from "./Popover";
import "./contact-info-popover.css";

export const contactTriggerClass = "agent-icon-btn agent-icon-btn-md fg-icon-secondary contact-info-trigger";

type ContactAction = { label: string; onClick: () => void; disabled?: boolean; edit?: boolean };

export function ContactInfoPopover({ children, label, triggerLabel, name, firm, image, phone, email, action, identityRole = "solicitor" }: {
  children?: React.ReactNode;
  triggerLabel?: string;
  label: string;
  identityRole?: "agent" | "solicitor" | "buyer" | "seller";
  name?: string | null;
  firm?: string | null;
  image?: string | null;
  phone?: string | null;
  email?: string | null;
  action?: ContactAction;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  if (!phone && !email && !action) return children ? <span>{children}</span> : null;
  return (
    <Popover preset="popover" bare placement="top-end" width={284} focusFirstOnKeyboardOpen trigger={open => (
      <button ref={trigger} type="button" className={children ? undefined : contactTriggerClass} aria-label={`Contact details for ${triggerLabel ?? label}`} aria-expanded={open}>
        {children ?? <AddressBook size={16} aria-hidden />}
      </button>
    )}>
      {close => <ContactInfo identityRole={identityRole} label={label} name={name} firm={firm} image={image} phone={phone} email={email}
        onEscape={() => { close(); trigger.current?.focus(); }}
        action={action && { ...action, onClick: () => { close(); action.onClick(); } }} />}
    </Popover>
  );
}

function ContactInfo({ label, name, firm, image, phone, email, action, onEscape, identityRole = "solicitor" }: {
  label: string;
  identityRole?: "agent" | "solicitor" | "buyer" | "seller";
  name?: string | null;
  firm?: string | null;
  image?: string | null;
  phone?: string | null;
  onEscape: () => void;
  email?: string | null;
  action?: ContactAction;
}) {
  const [feedback, setFeedback] = useState<{ field: string; copied: boolean; id: number } | null>(null);
  const request = useRef(0);
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), feedback.copied ? 1750 : 3500);
    return () => window.clearTimeout(timer);
  }, [feedback]);
  return (
    <section className="contact-info-popover" onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); onEscape(); } }} aria-label={`Contact information for ${label}`}>
      <div className="contact-info-heading">
        <ContactAvatar contact={{ name: name || firm || label, roleType: identityRole }} image={image} size={36} art={false} identityRole={identityRole} className="contact-info-avatar" />
        <div>
          <strong>{name || firm || label}</strong>
          {name && firm && <span>{firm}</span>}
          {(name || firm) && <span>{label}</span>}
        </div>
        {action?.edit && <button type="button" className="contact-info-edit" aria-label={action.label} disabled={action.disabled} onClick={action.onClick}>
          <Pen size={16} aria-hidden />
          <span aria-hidden>Edit</span>
        </button>}
      </div>
      {(phone || email) && <dl className="contact-info-values">
        {[
          { name: "Telephone", value: phone, icon: Phone },
          { name: "Email", value: email, icon: EnvelopeSimple },
        ].map(({ name: field, value, icon: Icon }) => value && (
          <div className="contact-info-row" key={field} data-copy={feedback?.field === field ? feedback.copied ? "done" : "failed" : undefined}>
            <Icon size={16} aria-hidden />
            <div><dt>{field}{feedback?.field === field && <span key={feedback.id} aria-hidden>{feedback.copied ? "Copied" : "Copy failed"}</span>}</dt><dd>{value}</dd></div>
            <button type="button" className="agent-icon-btn agent-icon-btn-md contact-info-copy" aria-label={`Copy ${field.toLowerCase()}`} onClick={async event => {
              const trigger = event.currentTarget;
              const id = ++request.current;
              const copied = await copyToClipboard(value);
              if (id !== request.current || !trigger.isConnected) return;
              if (document.activeElement === document.body) trigger.focus();
              setFeedback({ field, copied, id });
            }}>
              <CopySimple size={16} aria-hidden />
              {feedback?.field === field && feedback.copied && <svg key={feedback.id} className="contact-info-tick" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path pathLength="1" d="M5 12.4 9.5 17 19 7" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>}
            </button>
          </div>
        ))}
      </dl>}
      <span className="sr-only" role="status">{feedback ? feedback.copied ? `${feedback.field} copied` : `Couldn’t copy ${feedback.field.toLowerCase()}` : ""}</span>
      {action && !action.edit && <div className="contact-info-footer">
        <button type="button" className="hw-quiet" data-t="coral" disabled={action.disabled} onClick={action.onClick}>{action.label}</button>
      </div>}
    </section>
  );
}
