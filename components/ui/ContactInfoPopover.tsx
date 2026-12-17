"use client";

import { useRef, useState } from "react";
import { AddressBook, Check, CopySimple, EnvelopeSimple, Phone } from "@phosphor-icons/react";
import { copyToClipboard } from "@/lib/utils/clipboard";
import { ContactAvatar } from "./Avatar";
import { Popover } from "./Popover";
import "./contact-info-popover.css";

export const contactTriggerClass = "agent-icon-btn agent-icon-btn-md fg-icon-secondary contact-info-trigger";

export function ContactInfoPopover({ children, label, name, firm, image, phone, email, action, identityRole = "solicitor" }: {
  children?: React.ReactNode;
  label: string;
  identityRole?: "agent" | "solicitor";
  name?: string | null;
  firm?: string | null;
  image?: string | null;
  phone?: string | null;
  email?: string | null;
  action?: { label: string; onClick: () => void; disabled?: boolean };
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  if (!phone && !email && !action) return children ? <span>{children}</span> : null;
  return (
    <Popover preset="popover" bare placement="top-end" width={284} focusFirstOnKeyboardOpen trigger={open => (
      <button ref={trigger} type="button" className={children ? undefined : contactTriggerClass} aria-label={`Contact details for ${label}`} aria-expanded={open}>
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
  identityRole?: "agent" | "solicitor";
  name?: string | null;
  firm?: string | null;
  image?: string | null;
  phone?: string | null;
  onEscape: () => void;
  email?: string | null;
  action?: { label: string; onClick: () => void; disabled?: boolean };
}) {
  const [feedback, setFeedback] = useState<{ field: string; copied: boolean } | null>(null);
  return (
    <section className="contact-info-popover" onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); onEscape(); } }} aria-label={`Contact information for ${label}`}>
      <div className="contact-info-heading">
        <ContactAvatar contact={{ name: name || firm || label, roleType: identityRole }} image={image} size={36} art={false} identityRole={identityRole} className="contact-info-avatar" />
        <div>
          <strong>{name || firm || label}</strong>
          {name && firm && <span>{firm}</span>}
          {(name || firm) && <span>{label}</span>}
        </div>
      </div>
      {(phone || email) && <dl className="contact-info-values">
        {[
          { name: "Telephone", value: phone, icon: Phone },
          { name: "Email", value: email, icon: EnvelopeSimple },
        ].map(({ name: field, value, icon: Icon }) => value && (
          <div className="contact-info-row" key={field}>
            <Icon size={16} aria-hidden />
            <div><dt>{field}</dt><dd>{value}</dd></div>
            <button type="button" className="agent-icon-btn agent-icon-btn-md contact-info-copy" aria-label={`Copy ${field.toLowerCase()}`} onClick={async event => {
              const trigger = event.currentTarget;
              const copied = await copyToClipboard(value);
              if (document.activeElement === document.body) trigger.focus();
              setFeedback({ field, copied });
            }}>
              {feedback?.field === field && feedback.copied ? <Check size={15} aria-hidden /> : <CopySimple size={15} aria-hidden />}
            </button>
          </div>
        ))}
      </dl>}
      <span className="sr-only" role="status">{feedback ? feedback.copied ? `${feedback.field} copied` : `Couldn’t copy ${feedback.field.toLowerCase()}` : ""}</span>
      {action && <div className="contact-info-footer">
        <button type="button" className="hw-quiet" data-t="coral" disabled={action.disabled} onClick={action.onClick}>{action.label}</button>
      </div>}
    </section>
  );
}
