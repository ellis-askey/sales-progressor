"use client";

import { useState } from "react";
import { ReminderActiveActions, ReminderBulkActions, ReminderPropertyHeader } from "@/components/reminders/fg/RemindersCards";
import { ReminderRow } from "@/components/reminders/fg/ReminderRow";
import "@/components/reminders/fg/reminders-fg.css";

export function ReminderPropertyHeaderSpecimen() {
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState("");
  return <article className="rem-file is-grouped">
    <ReminderPropertyHeader address="5 Broker Way, Testfield, TF1 5AA" href="#reminders-property-header"
      count={2} status="2 overdue" open={open} toggle={() => setOpen(!open)}>
      <ReminderBulkActions count={2} groupSize={2}
        onSnooze={() => setFeedback("Preview: both reminders snoozed")}
        onChase={() => setFeedback("Preview: chase both reminders")}
        onMarkChased={() => setFeedback("Preview: both reminders marked as chased")}
        onComplete={() => setFeedback("Preview: both steps confirmed")} />
    </ReminderPropertyHeader>
    <div className="rem-secbody rem-property-body" data-open={open || undefined} inert={!open}>
      <div className="rem-property-inner">
        <div className="hw-rows"><ReminderRowSpecimen /><ReminderRowSpecimen survey /></div>
      </div>
    </div>
    <span role="status" className="sr-only">{feedback}</span>
  </article>;
}

export function ReminderRowSpecimen({ survey = false }: { survey?: boolean }) {
  const [feedback, setFeedback] = useState("");
  return <div className="rem-file">
    <ReminderRow grouped model={{
      id: survey ? "canonical-survey" : "canonical-valuation", variant: "attention",
      requirement: survey ? "Survey booked" : "Lender valuation booked",
      urgency: { u: "warn", label: "Overdue since 27 Aug 2026" },
      context: survey ? "The buyer needs to confirm that their survey has been booked." : "The buyer needs to confirm that the lender’s valuation has been booked and is progressing.",
      recipient: { name: "Sam Okafor", roleType: "purchaser" },
    }} actions={<ReminderActiveActions chaseLabel={survey ? "Chase again" : "Chase"}
      onSnooze={() => setFeedback("Preview: reminder snoozed")}
      onChase={() => setFeedback("Preview: chase this reminder")}
      onMarkChased={() => setFeedback("Preview: reminder marked as chased")}
      onComplete={() => setFeedback("Preview: step confirmed")} />} />
    <span role="status" className="sr-only">{feedback}</span>
  </div>;
}
