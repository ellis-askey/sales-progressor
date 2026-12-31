"use client";
import { extractFirstName } from "@/lib/contacts/displayName";
import { CalendarBlank, Clock, VideoCamera, CaretLeft, CaretRight } from "@phosphor-icons/react";
import { CalendarDateTile } from "@/app/dev/components/align/hub/CalendarDateTile";
import { PortalGlassCard } from "@/components/portal/PortalGlassCard";
import { PortalButton } from "@/components/portal/PortalButton";
import { Button } from "@/components/arc/button/button";
import { ContactAvatar } from "@/components/ui/Avatar";
import { AgentTextarea } from "@/components/ui/AgentTextarea";
import { Accordion } from "@/components/ui/Accordion";
import type { ReactNode } from "react";
import type { Slot } from "./Appointment";
import "./client.css";
export type Host = { name: string; medium: string; duration: number; agency: string };
export type Day = { date: string; label: string; slots: Slot[] };
function Step({ children, name }: { children: ReactNode; name: string }) {
  return (
    <PortalGlassCard glassId="call-booking" radius={20} label={name} className="bookingStep agent-reveal-in">
      {children}
    </PortalGlassCard>
  );
}
export function BookingHost({
  host,
  address,
  locality,
  photo,
  side,
}: {
  host: Host;
  address: string;
  locality: string;
  photo: string;
  side: "sale" | "purchase";
}) {
  return (
    <div className="appointment-booking">
      <PortalGlassCard glassId="call-host" radius={20} label="Property and host" className="bookingHero">
        <section
          style={{ backgroundImage: 'linear-gradient(45deg,#102833ed,#081e292b),url("' + photo + '")' }}
        >
          <small>Your {side}</small>
          <h2>{address}</h2>
          {locality}
        </section>
        <div className="host">
          <ContactAvatar contact={{ name: host.name }} size={40} identityRole="progressor" />
          <div>
            <b>{host.name}</b>
            <span>{host.agency}</span>
          </div>
          <div className="meta">
            <span>
              <VideoCamera />
              {host.medium}
            </span>
            <span>
              <Clock />
              {host.duration} min
            </span>
          </div>
        </div>
      </PortalGlassCard>
    </div>
  );
}
function Recap({ slot }: { slot: Slot }) {
  return (
    <div className="recap">
      <span className="dateBadge">
        <small>{slot.day.split(" ")[2]?.slice(0, 3)}</small>
        {slot.day.split(" ")[1]}
      </span>
      <div>
        <b>{slot.day}</b>
        <br />
        {slot.time} – {slot.end} · UK time
      </div>
    </div>
  );
}
type Keep = { current?: Slot; onKeep: () => void };
export function AvailableTimes({
  host,
  days,
  selected,
  date,
  client,
  side,
  current,
  conflict,
  onSelect,
  onDay,
  onNext,
  onKeep,
}: Keep & {
  host: Host;
  days: Day[];
  selected?: Slot;
  date: string;
  client: string;
  side: string;
  conflict: boolean;
  onSelect: (s: Slot) => void;
  onDay: (date: string) => void;
  onNext: () => void;
}) {
  const index = Math.max(
      0,
      days.findIndex((d) => d.date === date),
    ),
    start = Math.floor(index / 5) * 5,
    day = days[index];
  const slots = day?.slots.filter((s) => s.id !== current?.id) ?? [];
  const label = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Date(iso).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
  return (
    <div className="appointment-booking">
      <Step name="Choose a time">
        <h1>{current ? "Choose a new time" : "Book your " + host.medium + " call"}</h1>
        <p>
          {current
            ? "Your booking for " + current.day + " at " + current.time + " stays in place until you confirm."
            : `Hi ${client}, choose a time to discuss your ${side} with ${extractFirstName(host.name)}.`}
        </p>
        {conflict && (
          <p role="alert" className="notice9 agent-reveal-in">
            That time has just been taken. Choose another slot. Your question has been kept.
          </p>
        )}
        {day && (
          <>
            <div className="month">
              <h3>{label(day.date, { month: "long", year: "numeric" })}</h3>
              <button
                type="button"
                className="agent-icon-btn agent-icon-btn-md"
                aria-label="Previous dates"
                disabled={!start}
                onClick={() => onDay(days[start - 5].date)}
              >
                <CaretLeft />
              </button>
              <button
                type="button"
                className="agent-icon-btn agent-icon-btn-md"
                aria-label="More dates"
                disabled={start + 5 >= days.length}
                onClick={() => onDay(days[start + 5].date)}
              >
                <CaretRight />
              </button>
            </div>
            <div className="days agent-reveal-in" key={start}>
              {days.slice(start, start + 5).map((d) => (
                <Button
                  type="button"
                  variant="ghost"
                  className="slotOption"
                  key={d.date}
                  aria-pressed={d.date === date}
                  aria-label={d.label}
                  onClick={() => {
                    if (d.date !== date) onDay(d.date);
                  }}
                >
                  <span className="dayLabel">
                    {label(d.date, { weekday: "short" })}
                    <b>{Number(d.date.slice(-2))}</b>
                  </span>
                </Button>
              ))}
            </div>
            <div className="times" aria-live="polite">
              <b>{day.label}</b>
              <span>UK time</span>
            </div>
          </>
        )}
        <div className="slots agent-reveal-in" key={date}>
          {slots.map((s) => (
            <Button
              type="button"
              variant="ghost"
              className="slotOption"
              key={s.id}
              aria-pressed={s.id === selected?.id}
              onClick={() => onSelect(s)}
            >
              {s.time}
            </Button>
          ))}
        </div>
        {!slots.length && <p>No available times. Try another day.</p>}
        <PortalButton disabled={!slots.some((s) => s.id === selected?.id)} onClick={onNext}>
          {selected ? "Continue with " + selected.time : "Select a time"}
        </PortalButton>
        {current && (
          <Button type="button" variant="ghost" className="textAction" onClick={onKeep}>
            Keep current booking
          </Button>
        )}
      </Step>
    </div>
  );
}
export function BookingReview({
  host,
  slot,
  current,
  note,
  onNote,
  onBack,
  onConfirm,
  onKeep,
  error,
  pending,
}: Keep & {
  host: Host;
  slot: Slot;
  note: string;
  onNote: (v: string) => void;
  onBack: () => void;
  onConfirm: () => void;
  error?: string;
  pending?: boolean;
}) {
  return (
    <div className="appointment-booking">
      <Step name="Review booking">
        <h1>{current ? "Check your new time" : "Check your booking"}</h1>
        <Recap slot={slot} />
        <Button type="button" variant="ghost" className="textAction" onClick={onBack}>
          Change date or time
        </Button>
        <label>
          Anything you’d like to discuss? <span>Optional</span>
          <AgentTextarea rows={3} value={note} maxLength={500} onChange={(e) => onNote(e.target.value)} />
        </label>
        <p className="fine">{extractFirstName(host.name)} will see your question before the call.</p>
        {error && (
          <p className="notice9" role="alert">
            {error}
          </p>
        )}
        <PortalButton loading={pending} onClick={onConfirm}>
          {pending ? "Confirming…" : error ? "Try again" : current ? "Confirm new time" : "Confirm booking"}
        </PortalButton>
        {current && (
          <Button type="button" variant="ghost" className="textAction" onClick={onKeep}>
            Keep current booking
          </Button>
        )}
      </Step>
    </div>
  );
}
function Question({ name, note }: { name: string; note: string }) {
  return (
    <Accordion className="savedQuestion">
      <Accordion.Header className="questionTrigger">
        Your question for {name}
      </Accordion.Header>
      <Accordion.Body>
        <p>{note}</p>
      </Accordion.Body>
    </Accordion>
  );
}
export function BookingResult({
  slot,
  stage,
  email,
  note,
  host,
  onManage,
  onMove,
  onCancel,
  onKeep,
  onRelease,
  onAgain,
}: {
  slot: Slot;
  stage: "confirmed" | "cancel" | "cancelled" | "moved";
  email: string;
  note: string;
  host: Host;
  onManage: () => void;
  onMove: () => void;
  onCancel: () => void;
  onKeep: () => void;
  onRelease: () => void;
  onAgain: () => void;
}) {
  const title = {
    confirmed: "You’re booked in",
    cancel: "Cancel your call?",
    cancelled: "Call cancelled",
    moved: "Call rescheduled",
  }[stage];
  return (
    <div className="appointment-booking bookingResult">
      <Step key={stage} name="Your appointment">
        {stage === "cancelled" ? (
          <>
            <h1>{title}</h1>
            <p>Your time has been released.</p>
            <PortalButton onClick={onAgain}>Book again</PortalButton>
          </>
        ) : (
          <>
            <div className="bookingSummary">
              <div aria-hidden="true">
                <CalendarDateTile dateISO={slot.id.slice(0, 10)} size="lg" />
              </div>
              <div>
                <h1>{title}</h1>
                <div className="bookingDay">{slot.day}</div>
                <div className="bookingTime">
                  {slot.time}–{slot.end} · UK&nbsp;time
                </div>
              </div>
            </div>
            {stage === "cancel" ? (
              <>
                <p>We’ll let {host.name} know and make this time available again.</p>
                <PortalButton onClick={onKeep}>Keep my booking</PortalButton>
                <Button type="button" variant="ghost" className="textAction danger" onClick={onRelease}>
                  Yes, cancel my call
                </Button>
              </>
            ) : (
              <>
                <p>
                  We’ll send your confirmation and {host.medium} link to <b>{email}</b>.
                </p>
                {note.trim() && <Question name={extractFirstName(host.name)} note={note} />}
                <PortalButton onClick={onManage}>View in my portal</PortalButton>
                <div className="bookingChanges">
                  <Button type="button" variant="ghost" className="textAction" onClick={onMove}>
                    Reschedule
                  </Button>
                  <Button type="button" variant="ghost" className="textAction danger" onClick={onCancel}>
                    Cancel booking
                  </Button>
                </div>
              </>
            )}
          </>
        )}
      </Step>
    </div>
  );
}
export function BookingNotice({
  title,
  detail,
  label,
  onAction,
}: {
  title: string;
  detail: string;
  label?: string;
  onAction: () => void;
}) {
  return (
    <div className="appointment-booking">
      <Step key={title} name="Booking help">
        <div className="success">
          <CalendarBlank />
        </div>
        <h1>{title}</h1>
        <p>{detail}</p>
        {label && <PortalButton onClick={onAction}>{label}</PortalButton>}
      </Step>
    </div>
  );
}
