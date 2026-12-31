"use client";
import { useState } from "react";
import { Clock, MoonStars, Robot, Warning } from "@phosphor-icons/react";
import { Button } from "@/components/arc/button/button";
import { CompletionScheduleBoard } from "@/components/completions/FutureGlassCompletions";
import { TodaysDiaryCard } from "@/app/dev/components/align/hub/TodaysDiaryCard";
import { AttentionPropertyLink } from "@/app/dev/components/align/hub/rows";
import { ReminderRow } from "@/components/reminders/fg/ReminderRow";
import { SectionCard } from "@/components/reminders/fg/RemindersCards";
import { NeutralEmpty } from "@/components/futureglass/states";
import type { Appointment, Panel } from "./Appointment";
import "@/components/reminders/fg/reminders-fg.css";
import "./diary.css";

type Entry = { id: string; call: Appointment; address: string; caption: string; joinable: boolean };
type Open = (id: string, panel: Panel) => void;

function AppointmentRow({ entry, first, onOpen }: { entry: Entry; first: boolean; onOpen: Open }) {
  const { call, id, joinable } = entry;
  const due = call.status === "Outcome required";
  const booked = call.status === "Appointment booked";
  return (
    <div className="hw-row hw-diary-row" data-first={first || undefined}>
      <div className="hw-row-main">
        <AttentionPropertyLink
          address={entry.address + ", " + call.name + " · " + call.medium}
          photoUrl={null}
        />
        <span className="hw-diary-status">
          {call.scheduled?.time} · {due ? "Outcome due" : booked && !joinable ? "Booked" : entry.caption}
        </span>
        <div className="hw-actions">
          <Button
            type="button"
            size="xs"
            variant="secondary"
            className="hw-diary-confirm"
            aria-label={(due ? "Record outcome" : "View appointment") + " for " + call.name}
            onClick={() => onOpen(id, due ? "outcome" : "details")}
          >
            {due ? "Record outcome" : "View"}
          </Button>
          {joinable && booked && (
            <Button type="button" size="xs" variant="accountPrimary" onClick={() => onOpen(id, "join")}>
              Join {call.medium}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export function AppointmentDiary({
  title,
  entries,
  onOpen,
}: {
  title?: string;
  entries: Entry[];
  onOpen: Open;
}) {
  return (
    <TodaysDiaryCard
      appointments={{
        title,
        rows: entries.map((entry, i) => ({
          id: entry.id,
          content: <AppointmentRow entry={entry} first={i === 0} onOpen={onOpen} />,
        })),
      }}
    />
  );
}

export function AppointmentCalendar({
  today,
  selected,
  counts,
  onSelect,
}: {
  today: string;
  selected: string;
  counts: Map<string, number>;
  onSelect: (key: string) => void;
}) {
  return (
    <div className="fgc appointment-calendar">
      <section className="fg-surface fgc-schedule">
        <CompletionScheduleBoard
          appointments
          today={today}
          selected={selected}
          dates={[...counts.keys()].sort()}
          calendar={counts}
          onSelect={onSelect}
          undated={0}
          overdueOnly={false}
        />
      </section>
    </div>
  );
}

const buckets = {
  attention: {
    tone: "danger",
    icon: <Warning size={15} weight="fill" />,
    title: "Needs your attention",
    sub: "Due today or overdue",
  },
  upcoming: {
    tone: "warning",
    icon: <Clock size={15} />,
    title: "Coming up",
    sub: "Approaching their due date",
  },
  autopilot: {
    tone: "muted",
    icon: <Robot size={15} weight="fill" />,
    title: "On autopilot",
    sub: "Client reminders",
  },
  snoozed: { tone: "neutral", icon: <MoonStars size={15} />, title: "Snoozed", sub: "Deferred for later" },
} as const;

export function AppointmentReminders({
  variant,
  items,
  onOpen,
  empty,
}: {
  variant: keyof typeof buckets;
  items: { id: string; heading: string; address: string; detail: string; when: string; client: boolean }[];
  onOpen: Open;
  empty: string;
}) {
  const [expanded, expand] = useState(true);
  return (
    <div className="rem">
      <SectionCard
        {...buckets[variant]}
        count={items.length}
        open={expanded}
        onToggle={() => expand(!expanded)}
      >
        {items.map((r) => (
          <ReminderRow
            key={r.id}
            model={{
              id: r.id,
              variant,
              property: { line: r.address, location: "", photoUrl: null },
              side: r.id === "Vendor" ? "vendor" : "purchaser",
              requirement: r.heading,
              urgency: { u: variant === "attention" ? "attention" : "neutral", label: r.when },
              context: r.detail,
              wake: variant === "snoozed" ? "Returns at " + r.when : null,
            }}
            actions={
              <Button
                size="xs"
                variant="secondary"
                onClick={() => onOpen(r.id, r.client ? "details" : "reminder")}
              >
                {r.client ? "View appointment" : "Reminder"}
              </Button>
            }
          />
        ))}
        {!items.length && <NeutralEmpty text={empty} />}
      </SectionCard>
    </div>
  );
}
