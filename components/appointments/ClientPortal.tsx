"use client";
import { extractFirstName } from "@/lib/contacts/displayName";
import { useEffect, type CSSProperties } from "react";
import { onAccentText } from "@/lib/portal/settings";
import { Button as Action } from "@/components/arc/button/button";
export function appointmentAccent(accent?: string) {
  return accent
    ? {
        "data-portal-accent": "on",
        style: { "--portal-primary": accent, "--portal-btn-text": onAccentText(accent) } as CSSProperties,
      }
    : {};
}
import { PortalGlassCard as Card } from "@/components/portal/PortalGlassCard";
import { PortalButton as Button } from "@/components/portal/PortalButton";
import { PortalSheet } from "@/components/portal/PortalSheet";
import {
  PortalLatestUpdates,
  PortalUpdateMessage,
  PortalUpdateRow,
} from "@/components/portal/PortalLatestUpdates";
import { VideoCamera, CaretRight } from "@phosphor-icons/react";
import type { Slot } from "./Appointment";
import type { Host } from "./ClientBooking";
import "./client.css";

export type ClientStatus = "invited" | "booked" | "moved" | "cancelled" | "hidden" | "finished";
export type ClientPanel = "manage" | "cancel" | "join";
type Details = { host: Host; slot: Slot };
// Only booked and rescheduled calls require a time. Cancelling releases it.
type PortalAppointment = {
  [S in ClientStatus]: { status: S; host: Host; slot: S extends "booked" | "moved" ? Slot : Slot | null };
}[ClientStatus];
export function ClientAppointment({
  host,
  slot,
  status,
  onBook,
  onManage,
  onJoin,
}: PortalAppointment & { onBook: () => void; onManage: () => void; onJoin: () => void }) {
  if (status === "hidden" || status === "finished") return null;
  const [weekday, dayOfMonth, month] = slot?.day.split(" ") ?? [];
  return (
    <div className="appointment-portal">
      <Card glassId="appointment" label="Video appointment" className="callCard agent-reveal-in" key={status}>
        {status === "invited" ? (
          <>
            <div className="callRow" style={{ marginBottom: 14 }}>
              <span className="dateBlock">
                <VideoCamera size={24} />
              </span>
              <span className="callText">
                <b>Book a call with {extractFirstName(host.name)}</b>
                <span>
                  {host.medium} · {host.duration} min · {host.agency}
                </span>
              </span>
            </div>
            <Button onClick={onBook}>Choose a time</Button>
          </>
        ) : status === "cancelled" ? (
          <div className="cancelled">
            <b>{host.medium} call cancelled</b>
            <Button size="sm" full={false} variant="secondary" onClick={onBook}>
              Book again
            </Button>
          </div>
        ) : (
          <>
            <button className="callRow" onClick={onManage}>
              <span className="dateBlock">
                <small>{month?.slice(0, 3)}</small>
                {dayOfMonth}
              </span>
              <span className="callText">
                <b>
                  {weekday} at {slot.time}
                </b>
                <span>
                  {host.medium} with {host.name}
                </span>
              </span>
              <CaretRight weight="bold" size={18} />
            </button>
            <div className="callActions">
              <Button size="sm" onClick={onJoin}>
                <VideoCamera size={18} weight="fill" />
                Join {host.medium}
              </Button>
              <Button size="sm" variant="secondary" onClick={onManage}>
                Manage
              </Button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
export function OtherAppointment({
  party,
  status,
  date,
}: {
  party: "Seller" | "Buyer";
  status: string;
  date?: string;
}) {
  return (
    <div className="appointment-portal">
      <Card glassId="other-appointment" label="Other appointment" className="callCard">
        <b>{party}’s appointment</b>
        <p>
          {status}
          {date && " · " + date}
        </p>
      </Card>
    </div>
  );
}
type Update = PortalAppointment | { party: "Seller" | "Buyer"; date?: string };

export function AppointmentUpdate(props: Update & { createdAt: string; onSeeAll: () => void }) {
  if ("status" in props && props.status === "hidden") return null;
  const content =
    "party" in props
      ? props.party + " booked a call" + (props.date ? " for " + props.date : "") + "."
      : props.status === "finished"
        ? "Your call with " + props.host.name + " is complete."
        : props.status === "invited"
          ? props.host.name + " invited you to book a " + props.host.medium + " call."
          : props.status === "cancelled"
            ? "Your " + props.host.medium + " call was cancelled."
            : props.host.medium +
              " call " +
              (props.status === "moved" ? "rescheduled" : "booked") +
              " for " +
              props.slot.day +
              " at " +
              props.slot.time +
              ".";
  return (
    <PortalLatestUpdates newCount={0} onSeeAll={props.onSeeAll}>
      <PortalUpdateRow last unread={false}>
        <PortalUpdateMessage content={content} createdAt={props.createdAt} />
      </PortalUpdateRow>
    </PortalLatestUpdates>
  );
}

export function ManageAppointment({
  host,
  slot,
  note,
  panel,
  accent,
  onClose,
  onCancel,
  onRelease,
  onMove,
  onJoin,
}: Details & {
  note: string;
  accent?: string;
  panel: ClientPanel | null;
  onClose: () => void;
  onCancel: () => void;
  onRelease: () => void;
  onMove: () => void;
  onJoin: () => void;
}) {
  useEffect(() => {
    if (!panel) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [panel, onClose]);
  return (
    <PortalSheet open={!!panel} onClose={onClose}>
      <div {...appointmentAccent(accent)} className="appointment-portal">
        <div key={panel} className="manage agent-reveal-in">
          {panel === "cancel" ? (
            <>
              <h2>Cancel your call?</h2>
              <p className="question">
                This releases your slot with {host.name} on {slot.day} at {slot.time}.
              </p>
              <Button onClick={onClose}>Keep my booking</Button>
              <Action type="button" variant="ghost" className="textAction danger" onClick={onRelease}>
                Yes, cancel my call
              </Action>
            </>
          ) : (
            <>
              <h2>
                {host.medium} with {host.name}
              </h2>
              <p>{host.agency} · Sales progressor</p>
              <div className="when">
                <b>{slot.day}</b>
                <p>
                  {slot.time} – {slot.end} · UK time
                </p>
              </div>
              {note && (
                <div className="question">
                  <b>Your question</b>
                  <p>{note}</p>
                </div>
              )}
              <Button onClick={onJoin}>
                <VideoCamera size={18} weight="fill" />
                Join {host.medium}
              </Button>
              {panel === "manage" && (
                <>
                  <Button variant="secondary" onClick={onMove}>
                    Reschedule
                  </Button>
                  <Action type="button" variant="ghost" className="textAction danger" onClick={onCancel}>
                    Cancel booking
                  </Action>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </PortalSheet>
  );
}
