"use client";

import { useMemo, useState } from "react";
import { RemindersWorkspace, type BucketKey } from "@/components/reminders/fg/RemindersWorkspace";
import { buildRemindersFixture } from "@/app/dev/reminders-fg/RemindersFgSpecimen";
import { StatePicker } from "./HubCardSpecimens";

function FullReminderCard({ bucket }: { bucket: BucketKey }) {
  const [state, setState] = useState("Expanded");
  const kind = state === "Many reminders" || state === "One snoozed reminder" ? "large"
    : state === "Empty" || state === "Loading" || state === "Unavailable" ? "empty" : "populated";
  const fixture = useMemo(() => buildRemindersFixture(kind), [kind]);
  const options = [
    "Expanded", "Collapsed", "Many reminders",
    ...(bucket === "snoozed" ? ["One snoozed reminder"] : []),
    ...(bucket === "overdue" || bucket === "upcoming" || bucket === "chased" ? ["Admin actions"] : []),
    "Empty", "No matches", "Loading", "Unavailable",
  ];
  return <>
    <StatePicker label="Reminder card state" options={options} value={state} onChange={setState} />
    <RemindersWorkspace key={state} demo logs={state === "One snoozed reminder"
      ? fixture.logs.filter((log) => log.snoozedUntil).slice(0, 1) : fixture.logs}
      autopilot={fixture.autopilot} enquiryEscalations={fixture.enq} currentUserId="me"
      hideChase={state === "Admin actions"}
      previewOverlay={state === "Loading" ? "loading" : state === "Unavailable" ? "error" : null}
      previewCard={{ bucket, collapsed: state === "Collapsed", noMatches: state === "No matches" }} />
  </>;
}

export function RemindersAttentionCardSpecimen() { return <FullReminderCard bucket="overdue" />; }
export function RemindersUpcomingCardSpecimen() { return <FullReminderCard bucket="upcoming" />; }
export function RemindersAutopilotCardSpecimen() { return <FullReminderCard bucket="autopilot" />; }
export function RemindersChasedCardSpecimen() { return <FullReminderCard bucket="chased" />; }
export function RemindersSnoozedCardSpecimen() { return <FullReminderCard bucket="snoozed" />; }
