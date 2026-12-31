"use client";
import { useState } from "react";
import { media, participantPlatform } from "@/lib/services/appointments/meeting-link";
import {
  AppointmentContactDate,
  AppointmentContactAction,
  AppointmentDrawer,
  IntroAppointment,
} from "@/components/appointments/Appointment";
import { AppointmentCalendar, AppointmentDiary, AppointmentReminders } from "@/components/appointments/Diary";
import { IntroCallDrawer } from "@/components/transaction/IntroCallDrawer";
import { FutureGlassTodo } from "@/components/todos/FutureGlassTodo";
import { ContactRow } from "@/components/contacts/ContactsSection";
import { Button } from "@/components/arc/button/button";
import { ActivityTimeline } from "@/components/activity/ActivityTimeline";
import { ActivityNotesCard } from "@/components/transaction/ActivityNotesCard";
import { TabContext } from "@/components/transaction/TabContext";
import { MilestoneRow } from "@/components/milestones/MilestoneRow";
import { NotRequiredRow } from "@/components/milestones/NotRequiredRow";
import {
  activityEntries,
  appointment,
  changeCall,
  days,
  introFixture,
  vendorChoices,
  stages,
  address,
  first,
  moved,
  host,
} from "./fixtures";

// Only the preview owns sample identities and communication callbacks. ContactRow
// renders the file's real contact controls, expander, portal details and menu.
function SampleContact({ call, onVideo, onIntro, notify, introDone }) {
  const [expanded, toggle] = useState(false);
  const vendor = call.party === "Vendor";
  const contact = {
    id: "sample-" + call.party,
    roleType: call.party.toLowerCase(),
    name: call.name,
    phone: vendor ? "07700 900 041" : "07700 900 042",
    email: call.email,
    createdAt: new Date("2027-01-07T09:00:00Z"),
    portalToken: null,
  };
  const preview = (action) => () => notify(action + " · " + call.name + " · Preview only");
  return (
    <div className="agent-hover-row people-item">
      <ContactRow
        contact={contact}
        expanded={expanded}
        onToggle={() => toggle(!expanded)}
        call={preview("Call")}
        whatsapp={preview("WhatsApp")}
        onEmail={preview("Email")}
        onEdit={preview("Edit contact")}
        onDelete={preview("Remove contact")}
        onIntroCall={onIntro}
        introDone={introDone}
        glassActions
        extraAction={<AppointmentContactAction call={call} onOpen={onVideo} />}
        detail={<AppointmentContactDate call={call} />}
        portal={{
          onSendInvite: preview("Invite to portal"),
          onSetupToken: preview("Set up portal"),
          onCopyLink: preview("Copy link"),
          onReissue: preview("Reissue link"),
          inviting: false,
          inviteSent: false,
          generatingToken: false,
          copied: false,
          reissuing: false,
        }}
      />
    </div>
  );
}

const property = { address: address + ", Bristol, BS9 3PL", photoUrl: "/dev/workspace-lab/house-b.jpg" };
const reminderCards = ["hub-needs-your-attention", "hub-coming-up", "hub-snoozed", "hub-on-autopilot"];

export function AgentExamples({ id, index, option, layout = false }) {
  const diary = id.startsWith("hub-");
  const contacts = id === "sale-contact-rows";
  const direct = id === "sale-video-appointment-drawer" && ["Book now", "No times available", "Manual joining link"].includes(option);
  const resetBuyer = option === "New purchaser";
  const introParty = resetBuyer || option.endsWith("Purchaser") ? "Purchaser" : "Vendor";
  const [skipped, skipIntro] = useState(option.startsWith("Skipped ·"));
  const inProgress = (id === "sale-introduction-notes" && index >= 3) || option.startsWith("Pending ·") || skipped;
  const [issue, setIssue] = useState({
    "Choose recipient": "recipient",
    "Meeting link pending": "meeting",
    "Invitation failed": "invitation",
    "Confirmation failed": "confirmation",
  }[option]);
  const after =
    index === 1 &&
    ["hub-today-s-diary", "hub-today-s-to-dos", "hub-on-autopilot", "hub-needs-your-attention"].includes(id);
  const recorded = id === "hub-to-dos" && index >= 3;
  const [calls, setCalls] = useState(() => {
    const videoDrawer = id === "sale-video-appointment-drawer";
    const provider = videoDrawer && ["Google Meet", "Microsoft Teams"].includes(option) ? option : null;
    const vendorStatus = contacts
      ? index === 0
        ? "Appointment booked"
        : option
      : diary
        ? after
          ? "Outcome required"
          : "Appointment booked"
        : id === "sale-introduction-milestone" || id === "sale-introduction-notes"
          ? "Not invited"
          : (stages[index] ??
            (videoDrawer
              ? [
                  "Appointment booked",
                  "Appointment booked",
                  "Awaiting booking",
                  "Outcome required",
                  "Appointment booked",
                  "Outcome required",
                  "Not invited",
                  "Awaiting booking",
                  "Completed",
                ][index - 8]
              : "Not invited"));
    const nextDay = index && ["hub-calendar", "hub-daily-schedule"].includes(id);
    const rescheduled = (id === "sale-activity-history" || id === "sale-activity-notes") && option === "Rescheduled";
    const call = rescheduled
      ? changeCall(appointment("Appointment booked"), { action: "move", slot: moved })
      : appointment(
          provider || issue === "confirmation" ? "Appointment booked" : direct || issue || resetBuyer ? "Not invited" : vendorStatus,
          "Vendor",
          diary ? (nextDay ? moved : first) : undefined,
        );
    if (provider) call.medium = provider;
    if (option === "Manual joining link") {
      call.manualLink = true;
      call.medium = media.manual;
    }
    if (issue === "meeting") call.medium = "Microsoft Teams";
    const purchaserStatus = diary
      ? recorded
        ? "Completed"
        : "Outcome required"
      : contacts && index > 0
        ? option
        : "Not invited";
    const purchaser = appointment(
      purchaserStatus,
      "Purchaser",
      diary
        ? days[1].slots[0]
        : ["Appointment booked", "Cancelled"].includes(purchaserStatus)
          ? moved
          : { ...first, day: "Monday 11 January", id: "2027-01-11T14:00", time: "14:00", end: "14:30" },
    );
    if (diary && recorded) purchaser.occurred = "2027-01-14";
    return { Vendor: call, Purchaser: purchaser };
  });
  const [side, select] = useState(
      introParty === "Purchaser" || (id === "hub-call-details" && index === 1)
        ? "Purchaser"
        : "Vendor",
    ),
    [panel, show] = useState(null),
    [intro, notes] = useState(false),
    [sample, setSample] = useState(() => introFixture(inProgress ? introParty : null, resetBuyer));
  const [recipientExamples] = useState(() => {
    if (issue !== "recipient") return {};
    const second = introFixture("Vendor");
    second.info.vendor = { ...vendorChoices[1], id: "vendor", phone: "" };
    second.info.notesVendor = { text: "", updatedAt: null };
    second.info.moveVendor = { unavailableDates: [] };
    second.info.chainIntel = {};
    return { vendor: sample, [vendorChoices[1].id]: second };
  });
  const [allActivity, showActivity] = useState(false);
  const [message, tell] = useState(""),
    [tasks, setTasks] = useState([]);
  const [day, choose] = useState(
    index && ["hub-calendar", "hub-daily-schedule"].includes(id) ? "2027-01-15" : "2027-01-14",
  );
  const [reminder, setReminder] = useState(index && id === "hub-coming-up" ? 5 : 15),
    [snoozed, snooze] = useState(id === "hub-snoozed" && !!index);
  const today = diary ? "2027-01-14" : "2027-01-12";
  const open = (party, p = "details") => {
    tell("");
    select(party);
    show(p);
  };
  const launch = (party) => {
    select(party);
    notes(true);
  };
  const call = calls[side],
    other = calls[side === "Vendor" ? "Purchaser" : "Vendor"];
  const slots = direct && option === "No times available"
    ? []
    : days.flatMap((d) => d.slots)
        .filter((s) => s.id > today + "T23:59" && s.id !== other.scheduled?.id && s.id !== call.scheduled?.id)
        .slice(0, 5);
  const change = (data) => {
    const { action } = data;
    if (action === "join") tell("Preview only. No meeting opened.");
    else if (action === "snooze") {
      snooze(true);
      tell("Snoozed for 5 minutes");
    } else if (action === "reminder") {
      setReminder(data.minutes);
      snooze(false);
      tell(data.minutes ? "Reminder updated" : "Reminder turned off");
    } else {
      const actionDay = diary ? "14 Jan" : "12 Jan";
      const next = changeCall(call, data, actionDay);
      const platform = data.joiningLink && participantPlatform(data.joiningLink);
      if (platform) next.medium = media[platform];
      if (side === "Vendor" && issue) setIssue(undefined);
      setCalls({
        ...calls,
        [side]: next,
        ...(action === "both" ? { [other.party]: changeCall(other, data, actionDay) } : {}),
      });
      if (data.task?.trim())
        setTasks([...tasks, { id: "task" + tasks.length, title: data.task, detail: address, done: false }]);
      tell(action === "book" ? call.name + " booked for " + data.slot.day + " at " + data.slot.time : next.history[0]);
    }
    if (!intro) show(null);
  };
  // The simulated retry affects only the failed step. A failed confirmation
  // never creates a second appointment or changes the time already booked.
  const recovery = side !== "Vendor" || !issue ? undefined :
    issue === "recipient" ? {
      kind: issue,
      contacts: vendorChoices,
      choose: (id) => {
        const person = vendorChoices.find((candidate) => candidate.id === id);
        if (!person) return;
        setSample(recipientExamples[id]);
        setCalls({ ...calls, Vendor: { ...call, name: person.name, email: person.email, question: undefined } });
        setIssue(undefined);
      },
    } : issue === "meeting" ? {
      kind: issue,
      slot: first,
      check: () => {
        setCalls({ ...calls, Vendor: changeCall(call, { action: "book", slot: first }) });
        setIssue(undefined);
      },
    } : {
      kind: issue,
      retry: () => {
        if (issue === "invitation") change({ action: "invite" });
        else {
          setIssue(undefined);
          tell("Confirmation sent to " + call.email);
          show(null);
        }
      },
    };
  const list = Object.values(calls);
  const contactRows = (
    <div className="people-rows fg-surface appointmentContacts">
      {list.map((c) => (
        <SampleContact
          key={c.party}
          call={c}
          introDone={sample.info["introDone" + c.party]}
          onVideo={() => open(c.party)}
          onIntro={() => c.party === "Vendor" && ["recipient", "meeting"].includes(issue) ? open(c.party) : launch(c.party)}
          notify={tell}
        />
      ))}
    </div>
  );
  const entries = list
    .filter((c) => c.scheduled && !["Cancelled", "Not required"].includes(c.status))
    .sort((a, b) => a.scheduled.id.localeCompare(b.scheduled.id))
    .map((c) => ({
      id: c.party,
      call: c,
      ...property,
      joinable: c.status === "Appointment booked" && c.scheduled.id === first.id,
      caption:
        c.status === "Appointment booked"
          ? c.scheduled.id === first.id
            ? "In 15 min"
            : c.scheduled.day
          : c.status,
    }));
  const daily = entries.filter((e) => e.call.scheduled.id.startsWith(day));
  // "Coming up" starts before the reminder is due. The other examples start
  // 15 minutes before the call. Client email has its own preview.
  const personalSection = snoozed
    ? "hub-snoozed"
    : id === "hub-coming-up" || reminder < 15
      ? "hub-coming-up"
      : "hub-needs-your-attention";
  const title = new Date(day).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    weekday: "short",
    timeZone: "UTC",
  });
  const startPanel = direct ? "move" : diary
    ? ["details", "outcome", "join", "reminder", "move", "cancel"][index]
    : ["move", "cancel", "move", "complete", "join", "missed", "skip", "cancel", "complete"][index - 8] ||
      "details";
  const launcher = (text, fn) => (
    <Button variant="secondary" onClick={fn}>
      {text}
    </Button>
  );
  const activity = activityEntries(list);
  // Overview uses relative days. Anchor those days to the review clock while
  // the timeline, drawer and contact row keep the example's absolute dates.
  const overviewEntries = activity.map((entry) => {
    const age = Math.round((Date.parse(today) - Date.parse(entry.at.toISOString().slice(0, 10))) / 86400000);
    const at = new Date();
    at.setDate(at.getDate() - age);
    return { ...entry, at };
  });
  function timeline() {
    if (!activity.length) return null;
    return <ActivityTimeline entries={activity} transactionId="sample-sale" readOnly />;
  }
  function overview() {
    if (!activity.length) return null;
    return allActivity ? (
      <div className="space-y-3">
        <Button variant="ghost" size="sm" onClick={() => showActivity(false)}>
          Back to overview
        </Button>
        {timeline()}
      </div>
    ) : (
      <TabContext.Provider value={{ setActiveTab: () => showActivity(true) }}>
        <ActivityNotesCard
          transactionId="sample-sale"
          entries={overviewEntries}
          currentUserId="sample-host"
          currentUserName={host.name}
          readOnly
        />
      </TabContext.Provider>
    );
  }
  function introduction() {
    const party = introParty;
    const client = calls[party];
    const done = sample.info["introDone" + party];
    const def = {
      id: "sample-intro-" + party,
      code: "sample-intro",
      side: party.toLowerCase(),
      name: "Introduction call",
      isAvailable: true,
      isNotRequired: skipped,
      isComplete: done,
      completedByName: host.name,
      completion: done
        ? { completedAt: new Date(sample.info["intro" + party + "By"].at) }
        : skipped ? { notRequiredAt: new Date("2027-01-12T10:00:00Z") } : null,
    };
    return (
      <div className="fg-surface rounded-xl">
        {skipped ? (
          <NotRequiredRow
            def={def}
            transactionId="sample-sale"
            restoreAction={<Button variant="ghost" size="sm" onClick={() => skipIntro(false)}>Reinstate</Button>}
          />
        ) : <MilestoneRow
          key={String(done)}
          transactionId="sample-sale"
          def={def}
          independentActions={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => skipIntro(true)}>Not required</Button>
              <Button size="sm" onClick={() => launch(party)}>Start intro</Button>
            </div>
          }
          completedActions={{
            primary: <AppointmentContactAction call={client} onOpen={() => open(party)} />,
            detail: (
              <Button variant="ghost" size="sm" onClick={() => launch(party)}>
                View intro
              </Button>
            ),
          }}
        />}
      </div>
    );
  }
  function content(id) {
    if (layout && !diary) {
      return (
        <div className="appointmentContext">
          <div>
            <h3>{address}</h3>
            {contactRows}
            {id === "sale-introduction-milestone" && introduction()}
            {id === "sale-video-appointment-drawer" &&
              launcher("Open video appointment", () => open(introParty, startPanel))}
            {id === "sale-introduction-notes" &&
              launcher("Open introduction call", () => launch(introParty))}
          </div>
          <div>{id === "sale-activity-history" ? timeline() : overview()}</div>
        </div>
      );
    }
    switch (id) {
      case "sale-introduction-milestone":
        return introduction();
      case "sale-contact-rows":
        return contactRows;
      case "sale-activity-history":
        return timeline();
      case "sale-activity-notes":
        return overview();
      case "sale-video-appointment-drawer":
      case "hub-call-details":
        return launcher("Open video appointment", () =>
          open(diary && index === 1 ? "Purchaser" : introParty, startPanel),
        );
      case "sale-introduction-notes":
        return launcher("Open introduction call", () => {
          if (!index) open("Vendor");
          launch(introParty);
        });
      case "hub-calendar": {
        const counts = new Map([
          ...entries.map((e) => [
            e.call.scheduled.id.slice(0, 10),
            entries.filter(
              (other) => other.call.scheduled.id.slice(0, 10) === e.call.scheduled.id.slice(0, 10),
            ).length,
          ]),
        ]);
        return (
          <div className="appointmentCalendarPair">
            <AppointmentCalendar counts={counts} today={today} selected={day} onSelect={choose} />
            <AppointmentDiary key={day} title={title} entries={daily} onOpen={open} />
          </div>
        );
      }
      case "hub-daily-schedule":
      case "hub-today-s-diary":
        return (
          <AppointmentDiary
            entries={
              id === "hub-daily-schedule"
                ? daily
                : entries.filter((e) => e.call.scheduled.id.startsWith(today))
            }
            title={id === "hub-today-s-diary" ? undefined : title}
            onOpen={open}
          />
        );
      case "hub-today-s-to-dos":
      case "hub-to-dos": {
        const hub = id === "hub-today-s-to-dos";
        const viewer = { id: "sample-host", name: host.name, image: null, role: "sales_progressor" };
        const file = { id: "sample-sale", propertyAddress: address, photoStoragePath: null };
        const rows = [
          ...list
            .filter((c) => ["Outcome required", "No-show", "Completed"].includes(c.status))
            .map((c) => ({
              id: c.party,
              title: "Record call outcome · " + c.name,
              done: c.status !== "Outcome required",
            })),
          ...(!hub ? [{ id: "prepare", title: "Check survey dates for Jo’s call", upcoming: true }] : []),
          ...tasks,
        ].map((task) => {
          const date = new Date(today + "T12:00:00Z");
          if (task.upcoming) date.setUTCDate(date.getUTCDate() + 1);
          return {
            ...task,
            status: task.done ? "done" : "open",
            notes: null,
            progressorNote: null,
            progressorNoteAt: null,
            dueDate: date,
            completedAt: task.done ? date : null,
            createdAt: date,
            createdBy: viewer,
            transaction: file,
            transactionId: file.id,
            assignedTo: null,
            isInternalSelfAssigned: true,
            isReview: false,
            isPossible: false,
            isAgentRequest: false,
          };
        });
        return (
          <FutureGlassTodo
            hub={hub}
            preview
            previewCollectionOnly
            internal
            canRequest={false}
            viewerId={viewer.id}
            viewer={viewer}
            previewAssignees={[viewer]}
            tasks={rows}
            files={[file]}
            previewToday={today}
            previewInitialView={hub ? "today" : ["today", "upcoming", "all", "completed", "completed"][index]}
            previewOpenRelated={(task) => {
              const linked = calls[task.id];
              if (!linked) return false;
              open(linked.party, linked.status === "Outcome required" ? "outcome" : "details");
              return true;
            }}
          />
        );
      }
      default: {
        const client = id === "hub-on-autopilot",
          next = id === "hub-coming-up",
          paused = id === "hub-snoozed",
          v = calls.Vendor;
        const active =
          v.status === "Appointment booked" &&
          (client || (reminder && id === personalSection));
        const time = new Date(
          Date.parse(v.scheduled?.id + "Z") - 60000 * (client ? 60 : snoozed ? 10 : reminder || 0),
        );
        const items = active
          ? [
              {
                id: "Vendor",
                name: v.name,
                side: "vendor",
                heading: (client ? "Call reminder for " : "Video call with ") + v.name,
                detail: v.medium + " · " + v.scheduled.day + " at " + v.scheduled.time,
                client,
                when: time.toISOString().slice(11, 16),
              },
            ]
          : [];
        return (
          <AppointmentReminders
            key={id}
            variant={client ? "autopilot" : next ? "upcoming" : paused ? "snoozed" : "attention"}
            files={active ? [{ id: "sample-sale", property, items }] : []}
            onOpen={open}
            empty={
              client
                ? "No client reminders scheduled."
                : paused
                  ? "No snoozed reminders."
                  : "No appointment reminders."
            }
          />
        );
      }
    }
  }
  function surface() {
    if (reminderCards.includes(id)) {
      const moved = layout && id !== "hub-on-autopilot" && id !== personalSection &&
        reminder && calls.Vendor.status === "Appointment booked";
      return (
        <div className="rem">
          {content(id)}
          {moved ? content(personalSection) : null}
        </div>
      );
    }
    if (!layout || !diary || id === "hub-to-dos") return content(id);
    if (id === "hub-calendar" || id === "hub-daily-schedule") return content("hub-calendar");
    return (
      <div className="appointmentHub">
        {id === "hub-call-details" && content(id)}
        {content("hub-today-s-diary")}
        {content("hub-today-s-to-dos")}
      </div>
    );
  }
  return (
    <>
      {surface()}
      {message && !intro && <p role="status">{message}</p>}
      {panel && !intro && (
        <AppointmentDrawer
          call={call}
          recovery={recovery}
          changeRecipient={option === "Choose recipient" && side === "Vendor" && !issue && !call.history.length
            ? () => setIssue("recipient") : undefined}
          freshContact={resetBuyer && side === "Purchaser"}
          property={address}
          introduction={
            side === "Vendor"
              ? {
                  notes: sample.info.notesVendor?.text,
                  target: sample.info.moveVendor?.preferredCompletionDate,
                  timescale: sample.info.chainIntel?.expectedTimescale,
                }
              : {
                  notes: sample.info.notesPurchaser?.text,
                  target: sample.info.movePurchaser?.preferredCompletionDate,
                }
          }
          diary={diary}
          direct={call.manualLink ? { saving: false, canPick: true } : undefined}
          initialPanel={panel}
          today={today}
          allowBoth={!issue && option !== "Choose recipient" && !other.manualLink && ["Not invited", "Cancelled", "No-show"].includes(other.status)}
          slots={slots}
          reminder={reminder}
          canSnooze={reminder === 15 && !snoozed}
          onChange={change}
          onClose={() => show(null)}
          onIntro={() => notes(true)}
          joinContent={<p>Preview only. No meeting will open.</p>}
        />
      )}
      {intro && (
        <IntroCallDrawer
          data={sample.info}
          actions={sample.actions}
          appointment={<IntroAppointment call={call} slots={slots} onChange={change} />}
          onClose={() => notes(false)}
          onCompleted={() => {
            if (side === introParty) skipIntro(false);
            notes(false);
          }}
          focusSide={side.toLowerCase()}
          glass
        />
      )}
    </>
  );
}
