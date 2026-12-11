"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/arc/button/button";
import { ChaseDrawer } from "@/components/chase/ChaseDrawer";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { ConfirmMilestoneDateModal } from "@/components/milestones/ConfirmMilestoneDateModal";
import { AutoChaseCountdown } from "@/components/reminders/AutoChaseCountdown";
import { AutoChasePreviewModal } from "@/components/reminders/AutoChasePreviewModal";
import { SnoozeMenu, SnoozeQuickChoices } from "@/components/reminders/SnoozeMenu";
import { ReminderRow } from "@/components/reminders/fg/ReminderRow";
import { RemindersWorkspace } from "@/components/reminders/fg/RemindersWorkspace";
import { buildRemindersFixture } from "@/app/dev/reminders-fg/RemindersFgSpecimen";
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

export function ReminderFeedbackSpecimen() {
  const feedback = useShellFeedback();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<ReturnType<typeof feedback.publish> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
    pending.current?.remove();
  }, []);

  function show(outcome: "confirmed" | "blocked" | "partial" | "sent" | "email" | "whatsapp") {
    if (timer.current) clearTimeout(timer.current);
    pending.current?.remove();
    const title = outcome === "partial" ? "Snoozing reminders"
      : outcome === "sent" ? "Sending chase"
        : outcome === "email" ? "Opening your email" : outcome === "whatsapp" ? "Opening WhatsApp" : "Confirming step";
    const handle = feedback.publish({ title, detail: "5 Broker Way", channel: "canonical-reminders" });
    pending.current = handle;
    timer.current = setTimeout(() => {
      if (outcome === "blocked") handle.fail("Can't mark done yet", "Confirm the mortgage offer first.");
      else if (outcome === "partial") handle.fail("2 of 3 reminders snoozed", "One reminder still needs attention.");
      else if (outcome === "email") handle.info("Opened in your email");
      else if (outcome === "whatsapp") handle.info("Opened in WhatsApp");
      else handle.succeed(outcome === "sent" ? "Chase sent" : "Milestone confirmed");
      timer.current = null;
    }, 650);
  }

  return <div className="flex flex-wrap gap-2">
    <Button size="xs" variant="secondary" onClick={() => show("confirmed")}>Confirm step</Button>
    <Button size="xs" variant="secondary" onClick={() => show("blocked")}>Blocked step</Button>
    <Button size="xs" variant="secondary" onClick={() => show("partial")}>Partial success</Button>
    <Button size="xs" variant="secondary" onClick={() => show("sent")}>Chase sent</Button>
    <Button size="xs" variant="secondary" onClick={() => show("email")}>Email handoff</Button>
    <Button size="xs" variant="secondary" onClick={() => show("whatsapp")}>WhatsApp handoff</Button>
  </div>;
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

export function RemindersToolbarSpecimen() {
  const fixture = useMemo(() => buildRemindersFixture("populated"), []);
  return <RemindersWorkspace demo logs={fixture.logs} autopilot={fixture.autopilot} currentUserId="me"
    previewCard={{ bucket: "overdue", showToolbar: true }} />;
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
  const [code, setCode] = useState<string | null>(null);
  const feedback = useShellFeedback();
  return <>
    <div className="flex gap-2">
      <Button size="xs" variant="secondary" onClick={() => setCode("VM19")}>Exchange date</Button>
      <Button size="xs" variant="secondary" onClick={() => setCode("VM20")}>Completion date</Button>
    </div>
    {code && <ConfirmMilestoneDateModal open milestoneCode={code} onClose={() => setCode(null)}
      onConfirm={(date) => { setCode(null); feedback.notify("Preview: milestone confirmed", date); }} />}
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
