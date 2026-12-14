"use client";

import { useId, useRef } from "react";
import { ArrowsLeftRight, Buildings, Clock } from "@phosphor-icons/react";
import { motion, MotionConfig } from "motion/react";
import { motionTokens } from "@/lib/motion-tokens";
import { ContactAvatar } from "@/components/ui/Avatar";
import { buttonClasses } from "@/components/arc/button/button";
import { ContactInfoPopover } from "@/components/ui/ContactInfoPopover";
import type { EnquirySolicitorDetails, OpenEnquiryRow } from "@/lib/services/enquiries";

type Transfer = "to_seller" | "to_buyer";

export function SolicitorOwnership({ row, onTransfer, onEdit, busy }: {
  row: Pick<OpenEnquiryRow, "currentlyWith" | "quietDays" | "solicitorDetails" | "vendorSolicitor" | "purchaserSolicitor">;
  onTransfer: (direction: Transfer) => void;
  onEdit: (side: "vendor" | "purchaser", details: EnquirySolicitorDetails, title: string) => void;
  busy: boolean;
}) {
  const marker = useId();
  const seller = row.currentlyWith === "seller_solicitor";
  const direction = seller ? "to_buyer" : "to_seller";
  const target = seller ? "buyer’s solicitor" : "seller’s solicitor";
  const drag = useRef<{ x: number; width: number } | null>(null);
  return (
    <section className="fge-ownership" aria-label="Solicitors">
      <div className="fge-ownership-head">
        <h3>Solicitors</h3>
        <span><Clock size={14} aria-hidden /> {row.quietDays} {row.quietDays === 1 ? "day" : "days"} since last movement</span>
      </div>
      <MotionConfig reducedMotion="user">
        <div className="fge-ownership-map">
          {[
            { label: "Seller’s solicitor", side: "vendor" as const, details: row.solicitorDetails?.seller, fallback: row.vendorSolicitor, active: seller },
            { label: "Buyer’s solicitor", side: "purchaser" as const, details: row.solicitorDetails?.buyer, fallback: row.purchaserSolicitor, active: !seller },
          ].map(({ label, side, details, fallback, active }) => {
            const hasContact = !!(details?.phone || details?.email);
            const title = !details?.firm ? "Add solicitor" : !details.handler ? "Assign handler" : "Edit contact details";
            const missing = details && (!details.firm || !details.handler || !details.phone || !details.email);
            const edit = details ? <button type="button" className={`${buttonClasses({ variant: "secondary", size: "sm" })} fge-contact-action`} disabled={busy} onClick={() => onEdit(side, details, title)}>{title}</button> : null;
            return (
            <div key={label} className="fge-party" data-active={active || undefined}
              onPointerDown={active && !busy ? event => {
                if (event.button !== 0 || (event.target as HTMLElement).closest("button")) return;
                drag.current = { x: event.clientX, width: event.currentTarget.clientWidth };
                event.currentTarget.setPointerCapture(event.pointerId);
              } : undefined}
              onPointerCancel={() => { drag.current = null; }}
              onPointerUp={active && !busy ? event => {
                const start = drag.current;
                drag.current = null;
                if (start && (event.clientX - start.x) * (seller ? 1 : -1) >= start.width * .55) onTransfer(direction);
              } : undefined}>
              {active && <motion.span aria-hidden layoutId={marker} transition={motionTokens.spring.morph} className="fge-party-selection" />}
              {details?.handler || details?.firm
                ? <ContactAvatar contact={{ name: details.handler || details.firm || label, roleType: "solicitor" }} size={28} identityRole={side === "vendor" ? "seller" : "buyer"} className="fge-solicitor-avatar" />
                : <Buildings size={18} aria-hidden />}
              <span className="fge-party-copy">
                <span>{active ? `With ${label.toLowerCase()}` : label}</span>
                {(details?.firm || (!details && fallback)) && <strong>{details?.firm || fallback}</strong>}
                {details?.handler && <span>{details.handler}</span>}
              </span>
              {missing && edit}
              {hasContact && <div className="fge-party-contact" onPointerDown={event => event.stopPropagation()}>
                <ContactInfoPopover
                  label={label}
                  name={details?.handler}
                  firm={details?.firm}
                  phone={details?.phone}
                  email={details?.email}
                  action={details && { label: title, disabled: busy, onClick: () => onEdit(side, details, title) }}
                />
              </div>}
            </div>
            );
          })}
        </div>
      </MotionConfig>
      <button type="button" className="hw-quiet fge-transfer" data-direction={direction} disabled={busy} onClick={() => onTransfer(direction)}>
        <ArrowsLeftRight className="fge-transfer-icon" size={15} aria-hidden /> Move to {target}
      </button>
    </section>
  );
}
