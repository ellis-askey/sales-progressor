"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/arc/button/button";
import { EnvelopeSimple, HouseLine } from "@phosphor-icons/react";
import styles from "./WelcomeProvider.module.css";
export interface FirstSaleSummary {
  address: string;
  price: number | null;
  buyer: string;
  seller: string;
  mask: number;
  organisation: boolean;
  external: boolean;
  offer: boolean;
  chain: boolean;
}
export function FirstSaleReview({
  sale,
  onConfirm,
  close,
}: {
  sale: FirstSaleSummary;
  onConfirm: (invite: boolean) => void;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [invite, agree] = useState(false);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const actions = [
    "Client chases",
    "Solicitor chases",
    "Enquiry chases",
    "Weekly client updates",
    "Chain updates",
  ].filter((_, i) => sale.mask & (1 << i));
  return (
    <dialog ref={ref} className={styles.summary} aria-labelledby="review-first-sale" onCancel={close}>
      <h2 id="review-first-sale">Ready to add your first sale?</h2>
      <div className={styles.summaryBlock}>
        <HouseLine size={21} />
        <div>
          <strong>{sale.address}</strong>
          {!!sale.price && (
            <p>
              {(sale.price / 100).toLocaleString("en-GB", {
                style: "currency",
                currency: "GBP",
                minimumFractionDigits: 0,
                maximumFractionDigits: 2,
              })}
            </p>
          )}
          <p>Seller · {sale.seller || "Add later"}</p>
          <p>Buyer · {sale.buyer || "Add later"}</p>
        </div>
      </div>
      <div className={styles.summaryBlock}>
        <EnvelopeSimple size={21} />
        <div>
          <strong>What happens next</strong>
          {sale.external ? (
            <p>Your progressor’s contact settings will apply.</p>
          ) : actions.length ? (
            <>
              <p>Enabled for your team · {actions.join(", ")}.</p>
              <p>Messages can go out as soon as a step is due and we have a contact address.</p>
            </>
          ) : (
            <p>Scheduled emails are off. Your reminders still appear in the Hub.</p>
          )}
          {(sale.organisation || sale.external) && (
            <p>Buyer and seller introductions may go out when this sale starts.</p>
          )}
          {sale.chain && (
            <label>
              <input type="checkbox" checked={invite} onChange={(e) => agree(e.target.checked)} />
              Invite neighbouring agents now if permitted
            </label>
          )}
        </div>
      </div>
      {sale.offer && !sale.external && (
        <p>Your first exchange is free. After that it’s £50 per exchange. No exchange, no fee.</p>
      )}
      <div className={styles.actions}>
        <Button variant="secondary" onClick={close}>
          Check details
        </Button>
        <Button variant="primary" onClick={() => onConfirm(invite)}>
          Add sale
        </Button>
      </div>
    </dialog>
  );
}
