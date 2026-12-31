"use client";
import { useEffect, useState, type ReactNode } from "react";
import {
  ChatCircleText,
  EnvelopeSimple,
  CaretRight,
  CheckCircle,
  Clock,
  MinusCircle,
  Notebook,
  VideoCamera,
  VideoCameraSlash,
  WarningCircle,
  XCircle,
  type Icon,
} from "@phosphor-icons/react";
import { Button } from "@/components/arc/button/button";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { ContactAvatar } from "@/components/ui/Avatar";
import { CommsButton } from "@/components/ui/CommsButton";
import { Tooltip } from "@/components/ui/Popover";
import Image from "next/image";
import { Accordion } from "@/components/ui/Accordion";
import { Collapse } from "@/components/ui/Collapse";
import { extractFirstName } from "@/lib/contacts/displayName";
import { DateField } from "@/components/ui/DateField";
import { AgentTextarea } from "@/components/ui/AgentTextarea";
import { Input } from "@/components/arc/input/input";
import css from "./appointment.module.css";

export type Status =
  | "Not invited"
  | "Awaiting booking"
  | "Appointment booked"
  | "Outcome required"
  | "Completed"
  | "Cancelled"
  | "No-show"
  | "Not required";
export type Party = "Vendor" | "Purchaser";
export type Slot = { id: string; day: string; time: string; end: string };
export type Appointment = {
  party: Party;
  name: string;
  email: string;
  host: string;
  medium: string;
  duration: number;
  status: Status;
  question?: string;
  scheduled?: Slot;
  confirmed?: string;
  occurred?: string;
  notes?: string;
  history: string[];
};
export type Panel =
  "details" | "move" | "cancel" | "complete" | "missed" | "skip" | "join" | "reminder" | "outcome";
export type Action =
  | "invite"
  | "both"
  | "book"
  | "resend"
  | "restore"
  | "join"
  | "withdraw"
  | "cancel"
  | "missed"
  | "skip"
  | "complete"
  | "move"
  | "snooze"
  | "reminder";
export type Change = {
  action: Action;
  slot?: Slot;
  occurred?: string;
  notes?: string;
  task?: string;
  minutes?: number;
};
export const when = (s: Slot) => s.day + " · " + s.time;
const shortDay = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

export function AppointmentContactDate({ call }: { call: Appointment }) {
  if (call.status !== "Appointment booked" || !call.scheduled) return null;
  const { id, time } = call.scheduled;
  return (
    <time className={css.bookedDate} dateTime={id}>
      <VideoCamera size={12} aria-hidden />
      {shortDay.format(new Date(id.slice(0, 10) + "T12:00Z"))} · {time}
    </time>
  );
}

// Shape carries the state even when the two parties share a colour or the
// user can't see it. Only an explicitly recorded outcome gets the tick.
const cameraStates: Record<Status, {
  colour: string;
  weight: "regular" | "fill";
  mark?: Icon;
}> = {
  "Not invited": { colour: "inherit", weight: "regular" },
  "Awaiting booking": { colour: "var(--agent-warning)", weight: "regular", mark: Clock },
  "Appointment booked": { colour: "var(--agent-info)", weight: "fill" },
  "Outcome required": { colour: "var(--agent-warning)", weight: "fill", mark: WarningCircle },
  Completed: { colour: "var(--agent-success)", weight: "fill", mark: CheckCircle },
  Cancelled: { colour: "var(--agent-text-secondary)", weight: "regular" },
  "No-show": { colour: "var(--agent-danger)", weight: "regular", mark: XCircle },
  "Not required": { colour: "var(--agent-text-secondary)", weight: "regular", mark: MinusCircle },
};

function AppointmentCamera({ status }: { status: Status }) {
  const { colour, weight, mark: Mark } = cameraStates[status];
  const Camera = status === "Cancelled" ? VideoCameraSlash : VideoCamera;
  return (
    <span aria-hidden="true" className={css.camera} style={{ color: colour }}>
      <Camera size={18} weight={weight} />
      {Mark && <Mark className={css.cameraMark} size={14} weight="fill" />}
    </span>
  );
}

export function AppointmentContactAction({ call, onOpen }: { call: Appointment; onOpen: () => void }) {
  const booked = call.status === "Appointment booked" && call.scheduled;
  const label = booked
    ? "View appointment · Booked for " + when(booked) + " · " + call.medium + " · " + call.duration + " min"
    : call.status === "Not invited"
        ? "Arrange video call · Not invited"
      : call.status === "Awaiting booking"
        ? "View invitation · Awaiting booking"
        : "View appointment · " + call.status;
  return (
    <Tooltip passive neutral content={label}>
      <CommsButton
        compact
        glass
        label={label + " for " + call.name}
        title=""
        icon={<AppointmentCamera status={call.status} />}
        onClick={onOpen}
      />
    </Tooltip>
  );
}
// Private sale context stays out of Appointment, which is shared with client views.
type Introduction = { notes?: string; target?: string; timescale?: string };

const providerMarks = new Map([
  ["Zoom", "/agent/video/zoom-icon.svg"],
  ["Microsoft Teams", "/agent/video/microsoft-teams.svg"],
  ["Google Meet", "/agent/video/google-meet.svg"],
]);

function calendarDate(value: string) {
  // Slot times are already in UK wall time. Don't shift the date to the viewer's zone.
  return new Date(value.slice(0, 10) + "T12:00Z");
}
function dateLabel(value: string) {
  return calendarDate(value).toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  });
}

function MeetingDetails({ call }: { call: Appointment }) {
  const { status, scheduled, medium, duration, host, confirmed, occurred } = call;
  const logo = providerMarks.get(medium);
  const day = scheduled && calendarDate(scheduled.id);
  const active = status === "Appointment booked" || status === "Outcome required";
  const waiting = status === "Awaiting booking";
  return (
    <section className={css.meeting} aria-label="Meeting details">
      {scheduled && active && day && (
        <div className={css.schedule}>
          <time className={css.calendar} dateTime={scheduled.id.slice(0, 10)} aria-hidden>
            <span>{day.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })}</span>
            {day.getUTCDate()}
          </time>
          <div>
            <strong>{scheduled.day}</strong>
            <div className={css.time}>
              <time dateTime={scheduled.id}>{scheduled.time} – {scheduled.end}</time>
              <small>UK time</small>
            </div>
          </div>
        </div>
      )}
      {occurred && <strong>Attended on {dateLabel(occurred)}</strong>}
      <div className={css.platform}>
        {logo
          ? <Image src={logo} alt="" width={24} height={24} unoptimized />
          : <VideoCamera size={24} aria-hidden />}
        <div>
          <strong>{medium}</strong>
          <span> · {duration} min</span>
          <small>Hosted by {host}</small>
        </div>
      </div>
      {confirmed && <small>Confirmed on {confirmed}</small>}
      {scheduled && !active && (
        <small className={css.previous}>Scheduled for {when(scheduled)} · UK time</small>
      )}
      {(status === "Not invited" || waiting) && (
        <div className={css.recipient}>
          <EnvelopeSimple size={18} aria-hidden />
          <div>
            <small>{waiting ? "Invitation sent to" : "Send booking link to"}</small>
            {call.email}
          </div>
        </div>
      )}
    </section>
  );
}

function Disclosure({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Accordion open={open} onOpenChange={setOpen} className={css.section}>
      <Accordion.Header className={css.disclose}>{label}</Accordion.Header>
      <Accordion.Body inert={!open}>
        <div className={css.stack}>{children}</div>
      </Accordion.Body>
    </Accordion>
  );
}
const canOffer = (status: Status) =>
  status === "Not invited" || status === "No-show" || status === "Cancelled";

function AppointmentTimes({ slots, choice, choose }: {
  slots: Slot[];
  choice?: string;
  choose: (id: string) => void;
}) {
  if (!slots.length) return <p role="status">No times available.</p>;
  return (
    <div className={css.days}>
      {Array.from(new Set(slots.map((s) => s.day))).map((day) => (
        <div key={day} role="group" aria-label={day} className={css.stack}>
          <strong>{day}</strong>
          <div className={css.slots}>
            {slots.filter((s) => s.day === day).map((s) => (
              <Button
                variant={choice === s.id ? "primary" : "secondary"}
                key={s.id}
                aria-label={when(s)}
                aria-pressed={choice === s.id}
                onClick={() => choose(s.id)}
              >
                {s.time}
              </Button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

// Keep the agent's script, scroll position and draft answers mounted during booking.
export function IntroAppointment({ call, slots, onChange }: {
  call: Appointment;
  slots: Slot[];
  onChange: (change: Change) => void;
}) {
  const [choosing, setChoosing] = useState(false);
  const [choice, choose] = useState<string>();
  const slot = slots.find((s) => s.id === choice);
  const waiting = call.status === "Awaiting booking";
  const booked = call.status === "Appointment booked" && call.scheduled;
  if (!canOffer(call.status) && !waiting && !booked) return null;

  function stopChoosing() {
    setChoosing(false);
    choose(undefined);
  }

  return (
    <section aria-label="Video appointment" className={css.offer} data-intro-appointment="">
      <div className={css.offerRow}>
        <div className={css.offerTitle}>
          <AppointmentCamera status={call.status} />
          <div>
            <strong>Video appointment · {call.name}</strong>
            <span role="status">
              {choosing
                ? call.duration + " min with " + call.host + " · UK time"
                : booked
                  ? "Booked · " + when(booked) + " · " + call.medium
                  : waiting
                    ? "Link sent to " + call.email
                    : call.party + " · " + call.duration + " min"}
            </span>
          </div>
        </div>
        {!booked && !choosing && (
          <div className={css.offerButtons}>
            <Button size="sm" variant="secondary" onClick={() => setChoosing(true)}>Book now</Button>
            {!waiting && (
              <Button size="sm" variant="ghost" onClick={() => onChange({ action: "invite" })}>
                Send booking link
              </Button>
            )}
          </div>
        )}
      </div>
      <Collapse open={choosing}>
        <div className={css.inlinePicker} inert={!choosing} aria-hidden={!choosing}>
          <AppointmentTimes slots={slots} choice={choice} choose={choose} />
          <div className={css.offerButtons}>
            <Button size="sm" variant="ghost" onClick={stopChoosing}>Cancel</Button>
            <Button size="sm" disabled={!slot} onClick={() => {
              if (!slot) return;
              stopChoosing();
              onChange({ action: "book", slot });
            }}>
              Confirm time
            </Button>
          </div>
        </div>
      </Collapse>
    </section>
  );
}

export function AppointmentDrawer({
  call,
  property,
  introduction,
  initialPanel = "details",
  onClose,
  onChange,
  onIntro,
  slots,
  today,
  allowBoth = false,
  reminder,
  canSnooze = false,
  diary = false,
  joinContent,
}: {
  call: Appointment;
  property?: string;
  introduction?: Introduction;
  initialPanel?: Panel;
  onClose: () => void;
  onChange: (change: Change) => void;
  onIntro: () => void;
  slots: Slot[];
  today: string;
  allowBoth?: boolean;
  reminder?: number;
  canSnooze?: boolean;
  diary?: boolean;
  joinContent?: ReactNode;
}) {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const media = matchMedia("(max-width: 680px)");
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const [panel, show] = useState(initialPanel),
    [date, setDate] = useState(call.occurred || today),
    [note, write] = useState(call.notes ?? ""),
    [task, setTask] = useState("");
  const offered = slots.filter((s) => s.id !== call.scheduled?.id);
  const [choice, choose] = useState<string>();
  const slot = offered.find((s) => s.id === choice);
  const { status, scheduled } = call,
    booked = status === "Appointment booked",
    waiting = status === "Awaiting booking",
    due = status === "Outcome required",
    done = status === "Completed",
    skipped = status === "Not required",
    eligible = canOffer(status);
  const titles: Record<Panel, string> = {
    details: "Video appointment",
    complete: done ? "Correct record" : "Record completion",
    move: booked ? "Reschedule" : "Choose a time",
    cancel: waiting ? "Withdraw invitation" : "Cancel appointment",
    missed: "Record no-show",
    skip: "Mark as not required",
    join: "Join " + call.medium,
    reminder: "Reminder",
    outcome: "Record outcome",
  };
  const go = (action: Action) => onChange({ action });
  return (
    <GlassDrawer
      futureGlassForm
      open
      mode={mobile ? "sheet" : "side"}
      width={mobile ? undefined : 490}
      title={titles[panel]}
      subtitle={property}
      onClose={onClose}
      footer={
        <div className={css.actions}>
          {panel !== "details" && (
            <Button variant="ghost" onClick={() => show("details")}>
              Back
            </Button>
          )}
          {panel === "details" && (
            <>
              {eligible && (
                <Button variant="secondary" onClick={() => go("invite")}>Send booking link</Button>
              )}
              {waiting && <Button variant="secondary" onClick={() => go("resend")}>Resend invitation</Button>}
              {(eligible || waiting) && <Button onClick={() => show("move")}>Book now</Button>}
              {booked && <Button variant="secondary" onClick={() => show("move")}>Reschedule</Button>}
              {due && !diary && <Button variant="secondary" onClick={() => show("missed")}>Record no-show</Button>}
              {booked && <Button onClick={() => show("join")}>Join {call.medium}</Button>}
              {due && (
                <Button onClick={() => show(diary ? "outcome" : "complete")}>
                  {diary ? "Record outcome" : "Record completion"}
                </Button>
              )}
              {done && <Button onClick={() => show("complete")}>Correct record</Button>}
              {skipped && <Button onClick={() => go("restore")}>Restore video appointment</Button>}
            </>
          )}
          {panel === "move" && (
            <Button disabled={!slot} onClick={() => slot && onChange({ action: booked ? "move" : "book", slot })}>
              Confirm time
            </Button>
          )}
          {(panel === "complete" || panel === "outcome") && (
            <Button
              disabled={!date || date > today}
              onClick={() => onChange({ action: "complete", occurred: date, notes: note, task })}
            >
              {done ? "Save correction" : panel === "outcome" ? "Mark attended" : "Confirm completion"}
            </Button>
          )}
          {panel === "outcome" && due && (
            <Button variant="secondary" onClick={() => onChange({ action: "missed", notes: note, task })}>
              Record no-show
            </Button>
          )}
          {panel === "cancel" && (
            <Button variant="danger" onClick={() => go(waiting ? "withdraw" : "cancel")}>
              {waiting ? "Withdraw invitation" : "Confirm cancellation"}
            </Button>
          )}
          {panel === "skip" && <Button onClick={() => go("skip")}>Not required</Button>}
          {panel === "missed" && due && <Button onClick={() => go("missed")}>Confirm no-show</Button>}
          {panel === "join" && <Button onClick={() => go("join")}>Open {call.medium}</Button>}
        </div>
      }
    >
      <div className={css.drawer + " agent-reveal-in"} key={panel}>
        <div className={css.person}>
          <ContactAvatar
            contact={{ name: call.name, roleType: call.party.toLowerCase() }}
            size={40}
            art
          />
          <div className={css.identity}>
            <strong>{call.name}</strong>
            <small>{call.party}</small>
          </div>
          <span className={css.status}>
            <AppointmentCamera status={status} />
            {status}
          </span>
        </div>
        {(panel === "details" || panel === "join") ? (
          <MeetingDetails call={call} />
        ) : scheduled && (booked || panel !== "move") && (
          <small>{booked ? "Current time" : "Scheduled"} · {when(scheduled)} · UK time</small>
        )}
        {panel === "details" && (
          <>
            {call.notes && (
              <div className={css.note}>
                <strong>Call notes</strong>
                <p>{call.notes}</p>
              </div>
            )}
            {call.question && scheduled && (
              <div className={css.question}>
                <div className={css.caption}>
                  <ChatCircleText size={18} aria-hidden />
                  {extractFirstName(call.name)} asked
                </div>
                <p>“{call.question}”</p>
              </div>
            )}
            <section className={css.intro}>
              <div className={css.row}>
                <strong className={css.caption}><Notebook size={18} aria-hidden />Introduction call</strong>
                <Button variant="ghost" size="sm" onClick={onIntro}>
                  {introduction?.notes ? "View notes" : "Open notes"} <CaretRight aria-hidden />
                </Button>
              </div>
              {introduction?.notes && <p>{introduction.notes}</p>}
              {(introduction?.timescale || introduction?.target) && (
                <dl className={css.facts}>
                  {introduction.timescale && (
                    <div><dt>Timescale</dt><dd>{introduction.timescale}</dd></div>
                  )}
                  {introduction.target && (
                    <div><dt>Preferred completion</dt><dd>{dateLabel(introduction.target)}</dd></div>
                  )}
                </dl>
              )}
            </section>
            {booked && diary && (
              <Button variant="secondary" onClick={() => show("reminder")}>
                <Clock aria-hidden />
                {reminder ? "Reminder · " + reminder + " min before" : "Set reminder"}
              </Button>
            )}
            <div className={css.sections}>
              {!done && !skipped && (
                <Disclosure label="More actions">
                  {eligible && allowBoth && (
                    <Button variant="secondary" onClick={() => go("both")}>Invite both</Button>
                  )}
                  {!due && (
                    <Button variant="secondary" onClick={() => show("complete")}>
                      Record video attendance
                    </Button>
                  )}
                  <Button variant="ghost" onClick={() => show("skip")}>
                    Mark as not required
                  </Button>
                  {(booked || waiting) && (
                    <Button variant="ghost" onClick={() => show("cancel")}>
                      {waiting ? "Withdraw invitation" : "Cancel appointment"}
                    </Button>
                  )}
                </Disclosure>
              )}
              {!!call.history.length && (
                <Disclosure label="History">
                  {call.history.map((event, i) => (
                    <p key={i}>{event}</p>
                  ))}
                </Disclosure>
              )}
            </div>
          </>
        )}
        {panel === "move" && (
          <>
            <small>{call.medium} · {call.duration} min · {call.host}{!booked && " · UK time"}</small>
            <AppointmentTimes slots={offered} choice={choice} choose={choose} />
            {booked && <small>Your original time stays booked until you confirm.</small>}
          </>
        )}
        {(panel === "outcome" || panel === "complete") && (
          <>
            <label>
              Date attended
              <DateField
                className="agent-input"
                value={date}
                max={today}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label>
              Call notes (optional)
              <AgentTextarea rows={4} resizable value={note} onChange={(e) => write(e.target.value)} />
            </label>
            {panel === "outcome" && (
              <Input
                className={css.field}
                label="Follow-up to-do (optional)"
                value={task}
                onChange={(e) => setTask(e.target.value)}
              />
            )}
          </>
        )}
        {panel === "reminder" && (
          <>
            <b>Remind me before the call</b>
            {[5, 15, 30, 60].map((minutes) => (
              <Button
                key={minutes}
                variant={minutes === reminder ? "primary" : "secondary"}
                onClick={() => onChange({ action: "reminder", minutes })}
              >
                {minutes} minutes
              </Button>
            ))}
            {canSnooze && (
              <Button variant="secondary" onClick={() => go("snooze")}>
                Snooze for 5 minutes
              </Button>
            )}
            <Button variant="ghost" onClick={() => go("reminder")}>
              Turn off my reminder
            </Button>
            <small>The client’s email reminder is separate.</small>
          </>
        )}
        {panel === "join" && joinContent}
        {panel === "cancel" && (
          <p>
            {waiting
              ? "Close this link and stop follow-ups?"
              : "Release this time and cancel the remaining reminders?"}
          </p>
        )}
        {panel === "missed" && <p>Confirm that {call.name} didn’t attend.</p>}
        {panel === "skip" && <p>This won’t affect other milestones.</p>}
        {(panel === "skip" || panel === "complete") && (waiting || booked) && (
          <p>
            {booked
              ? "This will cancel the upcoming appointment."
              : "This will withdraw the outstanding invitation."}
          </p>
        )}
      </div>
    </GlassDrawer>
  );
}
