"use client";
import { useState } from "react";
import { Clock, MoonStars, Robot, Warning } from "@phosphor-icons/react";
import { Button } from "@/components/arc/button/button";
import { CompletionScheduleBoard } from "@/components/completions/FutureGlassCompletions";
import { TodaysDiaryCard } from "@/app/dev/components/align/hub/TodaysDiaryCard";
import { AttentionPropertyLink } from "@/app/dev/components/align/hub/rows";
import { ReminderRow } from "@/components/reminders/fg/ReminderRow";
import { ReminderPropertyHeader, SectionCard } from "@/components/reminders/fg/RemindersCards";
import { Collapse } from "@/components/ui/Collapse";
import { NeutralEmpty } from "@/components/futureglass/states";
import type { Appointment, Panel } from "./Appointment";
import "@/components/reminders/fg/reminders-fg.css";
import "./diary.css";

type Property = { address: string; photoUrl: string | null };
type Entry = Property & { id: string; call: Appointment; caption: string; joinable: boolean };
type Open = (id: string, panel: Panel) => void;

export function AppointmentRow({ entry, first, onOpen }: { entry: Entry; first: boolean; onOpen: Open }) {
  const { call, id, joinable } = entry;
  const due = call.status === "Outcome required";
  const booked = call.status === "Appointment booked";
  return (
    <div className="hw-row hw-diary-row appointmentRow" data-first={first || undefined}>
      <div className="hw-row-main">
        <AttentionPropertyLink address={entry.address} photoUrl={entry.photoUrl} />
        <span className="hw-diary-status">
          <span className="hw-req-line">{call.name}</span>
          <span className="hw-status">
            <time dateTime={call.scheduled?.id}>{call.scheduled?.time}</time>
            {" · "}
            {due || (booked && !joinable) ? call.medium : entry.caption}
          </span>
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
            <Button
              type="button"
              size="xs"
              variant="accountPrimary"
              className="hw-diary-confirm"
              aria-label={"Join " + call.medium + " with " + call.name}
              onClick={() => onOpen(id, "join")}
            >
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

type Reminder = {
  id: string;
  name: string;
  side: "vendor" | "purchaser";
  heading: string;
  detail: string;
  when: string;
  client: boolean;
};

function ReminderFile({
  property,
  items,
  variant,
  onOpen,
}: {
  property: Property;
  items: Reminder[];
  variant: keyof typeof buckets;
  onOpen: Open;
}) {
  const [open, setOpen] = useState(true);
  return (
    <article className="rem-file is-grouped">
      <ReminderPropertyHeader
        {...property}
        count={items.length}
        status=""
        open={open}
        toggle={() => setOpen(!open)}
      />
      <Collapse className="rem-secbody rem-property-body" open={open}>
        <div className="rem-property-inner" inert={!open}>
          {items.map((r) => (
            <div key={r.id} className="rem-row-slot">
              <ReminderRow
                grouped
                model={{
                  id: r.id,
                  variant,
                  side: r.side,
                  participantName: r.name,
                  requirement: r.heading,
                  urgency:
                    variant === "snoozed"
                      ? null
                      : {
                          u: variant === "attention" ? "attention" : "neutral",
                          label: (r.client ? "Email at " : "Reminder at ") + r.when,
                        },
                  context: r.detail,
                  wake: variant === "snoozed" ? "Returns at " + r.when : null,
                }}
                actions={
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => onOpen(r.id, r.client ? "details" : "reminder")}
                  >
                    {r.client ? "View appointment" : "Edit reminder"}
                  </Button>
                }
              />
            </div>
          ))}
        </div>
      </Collapse>
    </article>
  );
}

export function AppointmentReminders({
  variant,
  files,
  onOpen,
  empty,
}: {
  variant: keyof typeof buckets;
  files: { id: string; property: Property; items: Reminder[] }[];
  onOpen: Open;
  empty: string;
}) {
  const [expanded, expand] = useState(true);
  return (
    <SectionCard
      {...buckets[variant]}
      count={files.reduce((total, file) => total + file.items.length, 0)}
      open={expanded}
      onToggle={() => expand(!expanded)}
    >
      {files.map((file) => (
        <ReminderFile
          key={file.id}
          property={file.property}
          items={file.items}
          variant={variant}
          onOpen={onOpen}
        />
      ))}
      {!files.length && <NeutralEmpty text={empty} />}
    </SectionCard>
  );
}
