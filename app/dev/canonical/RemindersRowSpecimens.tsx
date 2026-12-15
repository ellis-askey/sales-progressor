"use client";

import { Collapse } from "@/components/ui/Collapse";
import { useState } from "react";
import { StatePicker } from "./HubCardSpecimens";
import { ReminderActiveActions, ReminderBulkActions, ReminderPropertyHeader } from "@/components/reminders/fg/RemindersCards";
import { ReminderRow } from "@/components/reminders/fg/ReminderRow";
import "@/components/reminders/fg/reminders-fg.css";

const clientOff = "Client auto-chase is off";
const clientPaused = "Client auto-chase is paused for this file";
const solicitorOff = "Solicitor auto-chase is off for this file";
const noticeStates: Record<string, string[]> = {
  "No notice": [], "Client off": [clientOff], "Client paused": [clientPaused],
  "Solicitor off": [solicitorOff], "Both off": [clientOff, solicitorOff],
  "Paused and solicitor off": [clientPaused, solicitorOff],
};

export function ReminderPropertyHeaderSpecimen() {
  const [open, setOpen] = useState(true);
  const [feedback, setFeedback] = useState("");
  const [notice, setNotice] = useState("Client off");
  const [size, setSize] = useState("Two reminders");
  const single = size === "One reminder";
  return <div className="space-y-3">
    <StatePicker label="Auto-chase notices" options={Object.keys(noticeStates)} value={notice} onChange={setNotice} />
    <StatePicker label="Property reminders" options={["One reminder", "Two reminders"]} value={size} onChange={setSize} />
    <article className="rem-file is-grouped">
      <ReminderPropertyHeader photoUrl="/dev/workspace-lab/house-a.jpg" address="5 Broker Way, Testfield, TF1 5AA" href="#reminders-property-header"
        notices={noticeStates[notice]} count={single ? 1 : 2} statusTone="warn" status={single ? "1 overdue" : "2 overdue"} open={open} toggle={() => setOpen(!open)}>
        {!single && <ReminderBulkActions count={2} groupSize={2}
          onSnooze={() => setFeedback("Preview: both reminders snoozed")}
          onChase={() => setFeedback("Preview: chase both reminders")}
          onMarkChased={() => setFeedback("Preview: both reminders marked as chased")}
          onComplete={() => setFeedback("Preview: both steps confirmed")} />}
      </ReminderPropertyHeader>
      <Collapse className="rem-secbody rem-property-body" open={open}>
        <div className="rem-property-inner" inert={!open}>
          <div className="hw-rows"><ReminderRowSpecimen embedded />{!single && <ReminderRowSpecimen embedded survey />}</div>
        </div>
      </Collapse>
      <span role="status" className="sr-only">{feedback}</span>
    </article>
  </div>;
}

export function ReminderRowSpecimen({ survey = false, embedded = false }: { survey?: boolean; embedded?: boolean }) {
  const [feedback, setFeedback] = useState("");
  return <div className={embedded ? "rem-row-slot" : "rem-file"}>
    <ReminderRow grouped model={{
      id: survey ? "canonical-survey" : "canonical-valuation", variant: "attention",
      requirement: survey ? "Survey booked" : "Lender valuation booked",
      urgency: { u: "warn", label: "Overdue since 27 Aug 2026" },
      context: survey ? "The buyer needs to confirm that their survey has been booked." : "The buyer needs to confirm that the lender’s valuation has been booked and is progressing.",
      chaseHistory: survey ? "Chased twice" : "Not chased yet",
      recipient: { name: "Sam Okafor", roleType: "purchaser" },
    }} actions={<ReminderActiveActions
      onSnooze={() => setFeedback("Preview: reminder snoozed")}
      onChase={() => setFeedback("Preview: chase this reminder")}
      onMarkChased={() => setFeedback("Preview: reminder marked as chased")}
      onComplete={() => setFeedback("Preview: step confirmed")} />} />
    <span role="status" className="sr-only">{feedback}</span>
  </div>;
}
