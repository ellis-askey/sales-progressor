"use client";

import { useState } from "react";
import { Button } from "@/components/arc/button/button";
import { ChaseDrawer } from "@/components/chase/ChaseDrawer";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { InlineStepConfirmation } from "@/components/milestones/InlineStepConfirmation";
import { getEventDateLabel } from "@/lib/portal-copy";
import { ConfirmMilestoneDateModal } from "@/components/milestones/ConfirmMilestoneDateModal";
import { AutoChaseCountdown } from "@/components/reminders/AutoChaseCountdown";
import { AutoChasePreviewModal } from "@/components/reminders/AutoChasePreviewModal";
import { SnoozeMenu, SnoozeQuickChoices } from "@/components/reminders/SnoozeMenu";
import { ReminderRow } from "@/components/reminders/fg/ReminderRow";
import { StatePicker } from "./HubCardSpecimens";

export function SnoozeQuickChoicesSpecimen() {
  const [selected, setSelected] = useState<number | null>(48);
  return <SnoozeQuickChoices selected={selected} onSelect={setSelected} />;
}

export function ReminderSnoozeSpecimen() {
  const [result, setResult] = useState("");
  return <>
    <div className="flex items-center gap-3">
      <SnoozeMenu variant="icon-circle" onConfirm={() => setResult("Preview: one reminder snoozed")} />
      <SnoozeMenu variant="all" count={2} groupSize={2} onConfirm={() => setResult("Preview: two reminders snoozed")} />
    </div>
    <output className="sr-only">{result}</output>
  </>;
}

const autoEmail = {
  ok: true as const, pipeline: "client" as const, recipientName: "Sam Okafor", recipientRole: "Buyer",
  subject: "Update on your sale", html: "<p>Hello Sam,</p><p>Do you have an update on the outstanding valuation?</p>",
};
const autoError = { ok: false as const, error: "Couldn't build the preview." };

export function ReminderAutopilotSpecimen() {
  const [date] = useState(() => new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString());
  const [opened, setOpened] = useState<"email" | "error" | null>(null);
  return <>
    <div className="space-y-2">
      <AutoChaseCountdown iso={date} />
      <AutoChaseCountdown iso={date} pausedUntil={date} />
    </div>
    <div className="flex flex-wrap gap-2">
      <Button size="xs" variant="secondary" onClick={() => setOpened("email")}>View email</Button>
      <Button size="xs" variant="secondary" onClick={() => setOpened("error")}>Preview unavailable</Button>
    </div>
    <AutoChasePreviewModal open={opened !== null} onClose={() => setOpened(null)} logId="canonical-autopilot"
      pipeline="client" transactionId="canonical-property" sendLabel="Lender valuation" specimenData={opened === "error" ? autoError : autoEmail} />
  </>;
}

export function ReminderChaseDrawerSpecimen() {
  const [mode, setMode] = useState("Single chase");
  const [open, setOpen] = useState(false);
  return <>
    <StatePicker label="Chase drawer state" options={["Single chase", "Chase all", "Missing recipient"]} value={mode} onChange={setMode} />
    <Button size="xs" variant="secondary" onClick={() => setOpen(true)}>Open chase drawer</Button>
    {open && <ChaseDrawer specimen shellSendFeedback chaseTaskId="canonical-valuation"
      transactionId="canonical-property" propertyAddress="5 Broker Way, Testfield, TF1 5AA"
      milestoneName="Lender valuation booked" chaseCount={1}
      contacts={mode === "Missing recipient" ? [] : [{ id: "canonical-buyer", name: "Sam Okafor", roleType: "purchaser", email: "sam@example.invalid" }]}
      milestones={mode === "Chase all" ? [
        { chaseTaskId: "canonical-valuation", name: "Lender valuation booked", chaseCount: 1 },
        { chaseTaskId: "canonical-survey", name: "Survey booked", chaseCount: 0 },
      ] : undefined}
      onClose={() => setOpen(false)} onSent={() => setOpen(false)} />}
  </>;
}

export function ReminderDateConfirmationSpecimen() {
  const [mode, setMode] = useState("Inline step");
  const [open, setOpen] = useState(false);
  const feedback = useShellFeedback();
  // "Ordinary step" captures only the confirmation date (no event date). "Survey
  // (event date)" shows the two-field case driven by the milestone definition's
  // eventDateRequired — confirmation date + the labelled, future-allowed event date.
  const isInline = mode === "Ordinary step" || mode === "Survey (event date)" || mode === "Inline rejection";
  const eventLabel = mode === "Survey (event date)" ? getEventDateLabel("PM9") : undefined;
  return <>
    <StatePicker label="Confirmation variant" options={["Ordinary step", "Survey (event date)", "Inline rejection", "Bulk exchange", "Bulk completion"]} value={mode}
      onChange={(next) => { setMode(next); setOpen(false); }} />
    <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>Open confirmation</Button>
    {open && (isInline ? <InlineStepConfirmation key={mode}
      onCancel={() => setOpen(false)} eventDateLabel={eventLabel}
      onConfirm={async (confirmationDate, eventDate) => {
        if (mode === "Inline rejection") return { ok: false, error: "Confirm Seller contract signed first." };
        setOpen(false);
        feedback.notify("Preview: milestone confirmed", eventDate ? `Confirmed ${confirmationDate} · event ${eventDate}` : `Confirmed ${confirmationDate}`);
        return { ok: true };
      }} /> : <ConfirmMilestoneDateModal open milestoneCode={mode === "Bulk exchange" ? "VM19" : "VM20"}
      onClose={() => setOpen(false)} onConfirm={(date) => { setOpen(false); feedback.notify("Preview: milestone confirmed", date); }} />)}
  </>;
}

export function ReminderLongContextSpecimen() {
  return <ReminderRow grouped model={{
    id: "canonical-management-pack", variant: "attention", requirement: "Management pack returned",
    urgency: { u: "warn", label: "Overdue" },
    context: "The seller’s solicitor needs to return the completed management pack, including the building insurance schedule, the service-charge accounts, and the ground rent statement. The buyer’s solicitor also needs the managing agent’s answers about planned works and any outstanding fees before they can raise their remaining enquiries.",
    recipient: { name: "Sam Okafor and Taylor Morgan", roleType: "purchaser", people: [
      { name: "Sam Okafor", roleType: "purchaser" }, { name: "Taylor Morgan", roleType: "purchaser" },
    ] },
  }} />;
}
