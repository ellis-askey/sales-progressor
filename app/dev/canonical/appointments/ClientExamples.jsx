"use client";
import { extractFirstName } from "@/lib/contacts/displayName";
import { useState } from "react";
import { Button } from "@/components/arc/button/button";
import {
  BookingHost,
  AvailableTimes,
  BookingReview,
  BookingResult,
  BookingNotice,
} from "@/components/appointments/ClientBooking";
import {
  appointmentAccent,
  ClientAppointment,
  AppointmentUpdate,
  OtherAppointment,
  ManageAppointment,
} from "@/components/appointments/ClientPortal";
import { people, address, days, first, moved, host } from "./fixtures";
import { EmailExamples } from "./EmailExamples";
import { PortalOverviewHero } from "@/components/portal/PortalOverviewHero";

const tiles = ["Draft pack", "Searches", "Enquiries", "Contracts", "Exchange", "Completion"].map(
  (label, i) => ({
    key: label.toLowerCase().replace(" ", "_"),
    label,
    status: i ? "pending" : "active",
    text: i ? "Pending" : "In progress",
    locked: i === 5,
  }),
);
const issues = {
  expired: [
    "This link has expired",
    "Request a fresh link to be sent to the original email address.",
    "Request a new link",
  ],
  withdrawn: [
    "This invitation is closed",
    "If you still need a call, reply to your invitation to contact the team.",
    "",
  ],
  unavailable: [
    "No times available",
    "Alex has no free times in the booking window. Ask Alex to get in touch to arrange a call.",
    "Ask Alex to contact me",
  ],
  offline: [
    "We can’t check the calendar",
    "No booking has been made. Please try again in a moment.",
    "Check again",
  ],
  requested: ["Request noted", "This preview won’t send a message.", ""],
  duplicate: [
    "You already have a booking",
    "You can check the time or change your existing call.",
    "Manage booking",
  ],
};
export function ClientExamples({ id, index, option, layout = false }) {
  const vendor = option.startsWith("Vendor") || id === "emails-vendor-email";
  const accent = vendor ? "#2E6DB4" : "#147557";
  const person = people[vendor ? "Vendor" : "Purchaser"];
  const [portal, enterPortal] = useState(id.startsWith("portal-"));
  const initial =
    id === "portal-manage-appointment"
      ? "booked"
      : ["invited", "hidden", "booked", "booked", "moved", "cancelled", "finished", "booked", "booked"][
          index
        ];
  const [status, setStatus] = useState(initial);
  const management = id === "portal-manage-appointment";
  const initialStage = portal
    ? "portal"
    : id.startsWith("emails-")
      ? "email"
      : {
          "booking-property-host": layout ? "pick" : "host",
          "booking-available-times": "pick",
          "booking-booking-review": "review",
          "booking-confirmation-cancellation": ["confirmed", "cancel", "cancelled", "moved"][index],
          "exceptions-invitation-link": ["expired", "withdrawn", "duplicate", "requested"][index],
          "exceptions-unavailable-dates": index ? "offline" : "unavailable",
          "exceptions-booking-conflict": index === 1 ? "review" : "pick",
          "exceptions-booking-recovery": index ? "confirmed" : "review",
        }[id];
  const [stage, set] = useState(initialStage),
    [sheet, show] = useState(null),
    [notice, tell] = useState("");
  const [current, book] = useState(
    option === "Reschedule conflict" ||
      option === "Rescheduled" ||
      (portal && initial === "moved") ||
      (id.startsWith("emails-") && index === 6)
      ? moved
      : (portal && ["booked", "moved"].includes(initial)) ||
          ["confirmed", "cancel", "moved", "duplicate"].includes(initialStage) ||
          ["Reschedule", "New time"].includes(option) ||
          (id.startsWith("emails-") && index >= 3 && index <= 6)
        ? first
        : null,
  );
  const [note, write] = useState(initialStage === "pick" && id.startsWith("booking-") ? "" : person.question);
  const [lost, lose] = useState(["Reschedule conflict", "Slot taken", "Time lost"].includes(option));
  const [collision, collide] = useState(option === "Conflict on confirmation");
  const [conflict, alert] = useState(lost);
  const [failed, fail] = useState(option === "Save failed" || option === "Interrupted");
  const [selected, select] = useState(
    initialStage === "review" ? (current ? moved : first) : option === "Time selected" ? first : null,
  );
  const [date, change] = useState(selected?.id.slice(0, 10) || "2027-01-14");
  const updateProps = {
    createdAt:
      { invited: "2027-01-07", booked: "2027-01-08", finished: "2027-01-14" }[status] ?? "2027-01-12",
    onSeeAll: () => tell("Preview only. This opens the portal’s Updates tab."),
  };
  const go = (value) => {
    tell("");
    show(null);
    set(value);
  };
  const pick = () => {
    select(null);
    go("pick");
  };
  const keep = () => {
    write(savedNote);
    go(portal ? "portal" : "confirmed");
  };
  const [savedNote, saveNote] = useState(note);
  const cancel = () => {
    book(null);
    write("");
    saveNote("");
    setStatus("cancelled");
    go(portal ? "portal" : "cancelled");
  };
  const join = () => {
    show(null);
    tell("Preview only. No meeting opened.");
  };
  const confirm = () => {
    if (collision) {
      collide(false);
      lose(selected.id);
      alert(true);
      pick();
      return;
    }
    const moved = !!current;
    book(selected);
    saveNote(note);
    fail(false);
    setStatus(moved ? "moved" : "booked");
    go(portal ? "portal" : moved ? "moved" : "confirmed");
  };
  function content() {
    if (issues[stage]) {
      const [title, detail, label] = issues[stage];
      return (
        <BookingNotice
          title={title}
          detail={detail}
          label={label}
          onAction={() =>
            go(stage === "offline" ? "pick" : stage === "duplicate" ? "confirmed" : "requested")
          }
        />
      );
    }
    switch (stage) {
      case "host":
        return (
          <BookingHost
            host={host}
            address={address}
            locality="Bristol, BS9 3PL"
            photo="/dev/workspace-lab/house-b.jpg"
            side={vendor ? "sale" : "purchase"}
          />
        );
      case "pick":
        return (
          <AvailableTimes
            host={host}
            client={extractFirstName(person.name)}
            side={vendor ? "sale" : "purchase"}
            days={days.map((d) => ({
              ...d,
              slots: d.slots.filter(
                (s) => s.id !== (lost === true ? first.id : lost) && s.id !== current?.id,
              ),
            }))}
            date={date}
            current={current}
            selected={selected}
            conflict={conflict}
            onSelect={(slot) => {
              alert(false);
              select(slot);
            }}
            onDay={(d) => {
              change(d);
              select(null);
            }}
            onNext={() => go("review")}
            onKeep={keep}
          />
        );
      case "review":
        return (
          <BookingReview
            host={host}
            current={current}
            slot={selected}
            note={note}
            onNote={write}
            onBack={() => go("pick")}
            onKeep={keep}
            error={
              failed ? "We couldn’t save this booking. Your time and question are still here." : undefined
            }
            onConfirm={confirm}
          />
        );
      case "portal": {
        if (id === "portal-other-party")
          return (
            <OtherAppointment party="Seller" status="Booked" date={index ? "Friday 15 January" : undefined} />
          );
        if (id === "portal-latest-updates" && index >= 7)
          return (
            <AppointmentUpdate
              {...updateProps}
              party="Seller"
              date={index === 8 ? "Friday 15 January" : undefined}
            />
          );
        if (id === "portal-latest-updates")
          return <AppointmentUpdate {...updateProps} host={host} status={status} slot={current} />;
        return (
          <>
            {management && current ? (
              <Button variant="secondary" onClick={() => show(["manage", "cancel", "join", "manage"][index])}>
                Open appointment
              </Button>
            ) : (
              <ClientAppointment
                host={host}
                slot={current}
                status={status}
                onBook={pick}
                onJoin={() => show("join")}
                onManage={() => show("manage")}
              />
            )}
            {current && (
              <ManageAppointment
                accent={accent}
                host={host}
                slot={current}
                panel={sheet}
                note={note}
                onCancel={() => show("cancel")}
                onRelease={cancel}
                onClose={() => show(null)}
                onJoin={join}
                onMove={pick}
              />
            )}
          </>
        );
      }
      case "email":
        return (
          <EmailExamples
            side={vendor ? 1 : 0}
            index={index}
            onAction={(href) =>
              href === "#reply"
                ? tell("Preview only. No email sent.")
                : href === "#join"
                  ? join()
                  : href === "#manage"
                    ? go("confirmed")
                    : pick()
            }
          />
        );
      default:
        return (
          <BookingResult
            slot={current}
            stage={stage}
            email={person.email}
            note={note}
            host={host}
            onManage={() => {
              enterPortal(true);
              setStatus(stage === "moved" ? "moved" : "booked");
              go("portal");
            }}
            onMove={pick}
            onCancel={() => go("cancel")}
            onKeep={keep}
            onRelease={cancel}
            onAgain={pick}
          />
        );
    }
  }
  return (
    <div {...appointmentAccent(accent)}>
      {layout && stage === "portal" ? (
        <div
          className="mx-auto max-w-2xl space-y-4 px-4 py-5"
          onClickCapture={(e) => {
            if (e.target.closest("a[href='#sample-progress']")) {
              e.preventDefault();
              tell("Preview only. This opens the property timeline.");
            }
          }}
        >
          <PortalOverviewHero
            address={address}
            addressLine2="Bristol, BS9 3PL"
            photoUrl="/dev/workspace-lab/house-b.jpg"
            status="active"
            tenure="freehold"
            purchaseType="mortgage"
            percent={8}
            currentStepNumber={1}
            currentStage4="Onboarding"
            currentStageSubLabel="Draft pack"
            tiles={tiles}
            targetDate={null}
            estimateDate={null}
            plannedDate={null}
            daysUntilPredicted={null}
            progressHref="#sample-progress"
            beforeProgress={content()}
          />
          {id !== "portal-latest-updates" && id !== "portal-other-party" && (
            <AppointmentUpdate {...updateProps} host={host} status={status} slot={current} />
          )}
        </div>
      ) : layout && stage !== "email" ? (
        <div className="appointmentContext clientLayout">
          <div>
            <BookingHost
              host={host}
              address={address}
              locality="Bristol, BS9 3PL"
              photo="/dev/workspace-lab/house-b.jpg"
              side={vendor ? "sale" : "purchase"}
            />
          </div>
          <div>{content()}</div>
        </div>
      ) : (
        content()
      )}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
