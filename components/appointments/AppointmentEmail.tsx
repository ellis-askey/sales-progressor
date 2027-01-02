"use client";
import { useState, useMemo, type MouseEvent } from "react";
import { renderAppointmentEmail, type Message } from "@/lib/email/appointment";
export { renderAppointmentEmail };
import { Collapse } from "@/components/ui/Collapse";
import { CaretDown } from "@phosphor-icons/react";
import css from "./email.module.css";
export function AppointmentEmail({
  message,
  subject,
  to,
  from,
  onAction,
}: {
  message: Message;
  subject: string;
  to: string;
  from: string;
  onAction?: (href: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const html = useMemo(() => renderAppointmentEmail(message), [message]);
  function handle(e: MouseEvent) {
    const a = (e.target as HTMLElement).closest("a");
    if (a && onAction) {
      e.preventDefault();
      onAction(a.getAttribute("href") || "");
    }
  }
  return (
    <article className={"fg-surface " + css.mail}>
      <h3>{subject}</h3>
      <button
        className={css.sender}
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        {message.host} to {message.name} <CaretDown />
      </button>
      <Collapse open={expanded}>
        <div aria-hidden={!expanded} className={css.address}>
          From {from}
          <br />
          To {to}
        </div>
      </Collapse>
      <div
        className={css.letter}
        onClick={handle}
        dangerouslySetInnerHTML={{ __html: html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html }}
      />
    </article>
  );
}
