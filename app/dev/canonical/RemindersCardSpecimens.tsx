"use client";

import { useMemo, useState } from "react";
import { RemindersWorkspace, type BucketKey } from "@/components/reminders/fg/RemindersWorkspace";
import { EnquiryCard, SnoozedGroup } from "@/components/reminders/fg/RemindersCards";
import { buildRemindersFixture } from "@/app/dev/reminders-fg/RemindersFgSpecimen";
import { StatePicker } from "./HubCardSpecimens";

function FullReminderCard({ bucket }: { bucket: BucketKey }) {
  const [state, setState] = useState("Expanded");
  // "Partial data" keeps real logs (so the preserved-manual reminders show); "Unavailable"
  // uses no logs so the whole bucket is the ErrorState + Retry.
  const kind = state === "Many reminders" || state === "One snoozed reminder" ? "large"
    : state === "Empty" || state === "Loading" || state === "Unavailable" ? "empty" : "populated";
  const fixture = useMemo(() => buildRemindersFixture(kind), [kind]);
  const options = [
    "Expanded", "Collapsed", "Many reminders",
    ...(bucket === "snoozed" ? ["One snoozed reminder"] : []),
    ...(bucket === "overdue" || bucket === "upcoming" || bucket === "chased" ? ["Admin actions"] : []),
    "Empty", "No matches", "Loading", "Partial data", "Unavailable",
  ];
  return <>
    <StatePicker label="Reminder card state" options={options} value={state} onChange={setState} />
    <RemindersWorkspace key={state} demo photoByTx={new Map([["txA", "/dev/workspace-lab/house-a.jpg"]])} logs={state === "One snoozed reminder"
      ? fixture.logs.filter((log) => log.snoozedUntil).slice(0, 1) : fixture.logs}
      autopilot={fixture.autopilot} enquiryEscalations={fixture.enq} currentUserId="me"
      hideChase={state === "Admin actions"}
      previewOverlay={state === "Loading" ? "loading" : null}
      // Genuine production availability flags (not the generic error overlay): "Unavailable"
      // → the whole card is ErrorState + Retry; "Partial data" → an autopilot-settings outage
      // that preserves the definitely-manual reminders and shows a partial-data banner.
      remindersUnavailable={state === "Unavailable"}
      autopilotUnavailable={state === "Partial data"}
      previewCard={{ bucket, collapsed: state === "Collapsed", noMatches: state === "No matches" }} />
  </>;
}

export function RemindersAttentionCardSpecimen() { return <FullReminderCard bucket="overdue" />; }
export function RemindersUpcomingCardSpecimen() { return <FullReminderCard bucket="upcoming" />; }
export function RemindersAutopilotCardSpecimen() { return <FullReminderCard bucket="autopilot" />; }
export function RemindersChasedCardSpecimen() { return <FullReminderCard bucket="chased" />; }
export function RemindersSnoozedCardSpecimen() { return <FullReminderCard bucket="snoozed" />; }

// Independent registration of EnquiryCard — its own model, actions (Chase / Mark chased /
// Mark enquiries raised) and the enquiry ChaseDrawer variant. Rendered via the real component.
export function RemindersEnquiryCardSpecimen() {
  const { enq } = useMemo(() => buildRemindersFixture("populated"), []);
  return <div className="rem"><div className="rem-col rem-col-primary">
    {enq[0] ? <EnquiryCard reminder={enq[0]} demo /> : null}
  </div></div>;
}

// Independent registration of SnoozedGroup — the deferred bucket's Wake now, Wake all and
// Extend snooze cluster. Uses the two same-file snoozed fixtures so "Wake all" is shown.
export function RemindersSnoozedGroupSpecimen() {
  const [open, setOpen] = useState(true);
  const fixture = useMemo(() => buildRemindersFixture("populated"), []);
  const snoozed = fixture.logs.filter((l) => l.snoozedUntil);
  const txId = snoozed[0]?.transaction.id;
  const group = { txId: txId ?? "tx", address: snoozed[0]?.transaction.propertyAddress ?? "", logs: snoozed.filter((l) => l.transaction.id === txId) };
  return <div className="rem"><div className="rem-col rem-col-secondary">
    {group.logs.length ? <SnoozedGroup group={group} propertyOpen={open} toggleProperty={() => setOpen((o) => !o)} exitingIds={new Set()} onWake={() => {}} onExtend={async () => true} demo /> : null}
  </div></div>;
}
