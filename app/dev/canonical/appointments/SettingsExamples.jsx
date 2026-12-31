"use client";
import { useState, useEffect, useMemo } from "react";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { changeValues, saleExamples } from "@/components/appointments/settings-form";
import {
  today as now,
  bookings,
  sampleSchedule,
  calendars as cal,
  labels,
  providerFor,
} from "./availability";
import {
  WeeklyHours,
  BookingRules,
  TimeOff,
  AvailabilityPreview,
  CalendarSummary,
  SettingsActions,
  AppointmentPolicy,
  InvitationRules,
  FollowUpRules,
  AppointmentDefaults,
  PortalVisibility,
  StaffOverrides,
  PolicyWalkthrough,
  ClientTimesPreview,
  ProviderSettings,
  ConnectionPreview,
  ProviderEditor,
} from "@/components/appointments/Settings";
import { ConnectionsMatrix } from "@/components/account/ConnectionsMatrix";
import { AddressCard } from "@/components/verified-emails/AddressCard";
import { Button } from "@/components/arc/button/button";
import { host, people, address } from "./fixtures";

function SampleAddress() {
  const [message, report] = useState("");
  const [removed, remove] = useState(false);
  if (removed) return <p role="status">Sample address removed. Reset to restore it.</p>;
  return (
    <>
      <AddressCard
        record={{
          id: "sample-sender",
          status: "verified",
          email: "alex@example.invalid",
          verifiedAt: new Date("2027-01-06"),
          lastUsedAt: new Date("2027-01-08"),
        }}
        onRevoke={() => remove(true)}
        preview={{ onTest: () => report("Preview only. No email sent.") }}
      />
      {message && <p role="status">{message}</p>}
    </>
  );
}
const names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const initial = {
  days: names.map((n, i) => ({
    on: i < 5,
    start: 540,
    end: i === 4 ? 960 : 1020,
    pause: true,
    from: 750,
    to: 810,
  })),
  duration: null,
  pre: 0,
  post: 15,
  limit: 5,
  notice: 4,
  ahead: 28,
  off: [],
  provider: "",
  check: true,
  write: true,
};
const baseline = {
  on: true,
  when: "After introduction",
  who: "Both",
  host: "Assigned progressor",
  length: "30 min",
  platform: "Zoom",
  chase: true,
  gap: "3 days",
  max: "2",
  portal: true,
  share: "Private",
  durationOverride: false,
  platformOverride: false,
  hostOverride: false,
};
const empty = () => ({ accounts: [], errors: [], read: [], dest: -1, video: "" });
export function SettingsExamples({ id, index, option, jump, layout = false }) {
  const owner = option === "Progression company" || option === "On handover";
  const organisation = owner ? "Harbour Progression" : host.agency;
  const setup = option === "First setup";
  const direct =
    option === "Manual links" ||
    option === "Direct bookings only" ||
    (option === "Manual" && id === "availability-calendar-video");
  const edited = ["Edited", "Saving", "Save failed", "Team default changed", "Edited elsewhere"].includes(
    option,
  );
  const perInvite = option === "All allowed" || option === "Per invitation only";
  const [check, setCheck] = useState(
    option === "Calendar unavailable" ? "failed" : option === "Checking calendar" ? "checking" : "ready",
  );
  const [s, set] = useState(() => ({
    ...baseline,
    ...initial,
    firstSetup: setup,
    on: !["Paused", "First setup", "Introduction only", "Bookings paused"].includes(option),
    showIntro: !setup && option !== "Video only",
    when:
      option === "Manual" || setup || direct
        ? "Manual"
        : owner
          ? "On handover"
          : option === "On sale creation"
            ? option
            : "After introduction",
    who: option === "Vendor only" ? "Vendor" : option === "Purchaser only" ? "Purchaser" : "Both",
    days: initial.days.map((d, i) => ({
      ...d,
      ...(option === "No times fit" && i === 2 ? { end: 575, pause: false } : {}),
      on: d.on && option !== "No working days" && !(option === "Friday off" && i === 4),
    })),
    off: option === "Holiday" ? [{ all: true, start: "2027-01-13", end: "2027-01-15" }] : [],
    limit: ["One per day", "Daily limit reached"].includes(option) ? 1 : 5,
    personalDuration: id.startsWith("availability")
      ? option !== "Set by team"
      : ["All allowed", "Personal length only"].includes(option),
    duration: option === "Longer calls" ? 60 : option === "Personal length" ? 45 : null,
    post: option === "No buffers" ? 0 : edited ? 30 : 15,
    pre: option === "Break and buffers" ? 15 : 0,
    notice: option === "Minimum notice" ? 24 : 4,
    ahead: option === "Beyond booking window" ? 7 : 28,
    share: option === "Status only" || option === "Status and date" ? option : "Private",
    portal: !setup && option !== "Email only",
    chase: !setup && !direct && option !== "Off",
    max: option === "One reminder" ? "1" : "2",
    platform: direct ? "Manual links" : ["Google Meet", "Microsoft Teams"].includes(option) ? option : "Zoom",
    hostOverride: perInvite,
    durationOverride: perInvite,
    platformOverride: perInvite,
  }));
  const [day, setDay] = useState(
      option === "Minimum notice" ? now : option === "Beyond booking window" ? "2027-01-20" : "2027-01-13",
    ),
    [editing, show] = useState(false),
    [dirty, edit] = useState(edited),
    [status, save] = useState(option),
    [steps, act] = useState({});
  const [provider, open] = useState(""),
    [prefs, put] = useState(() =>
      [
        "Connected",
        "Calendars & video",
        "Zoom",
        "Manage",
        "Access expired",
        "Expired",
        "Unused service expired",
        "Multiple calendars",
        "Checking calendar",
        "Calendar unavailable",
      ].includes(option)
        ? {
            accounts: ["Outlook", "Google Calendar", "Microsoft Teams", "Zoom"],
            errors:
              option === "Unused service expired" || (option === "Expired" && id.endsWith("meetings"))
                ? ["Microsoft Teams"]
                : ["Expired", "Access expired"].includes(option)
                  ? ["Outlook"]
                  : [],
            read: [0, 1, 2, 3],
            dest: 0,
            video: "Zoom",
          }
        : id.startsWith("availability") && !direct
          ? { ...empty(), accounts: ["Zoom"], video: "Zoom" }
          : empty(),
    );
  const patch = (o) => {
    if (saving) return;
    set(changeValues(s, o));
    act({});
    edit(true);
    if (!changed && !stale) save("");
  };
  const common = { settings: s, onChange: patch, owner, organisation };
  const blocked = () =>
    prefs.errors.some(
      (n) => prefs.read.map(providerFor).includes(n) || providerFor(prefs.dest) === n || prefs.video === n,
    );
  const schedule = useMemo(() => sampleSchedule(s, day, prefs, check), [s, day, prefs, check]);
  const dates = schedule.current;
  const calendars = labels.map((name, i) => ({
    name,
    id: String(i),
    checked: prefs.read.includes(i),
    provider: providerFor(i),
    writable: i !== 1,
  }));
  const providerProps = {
    ...prefs,
    calendars,
    destination: prefs.dest < 0 ? "" : String(prefs.dest),
    meeting: prefs.video,
    onOpen: open,
    onChange: (v) =>
      put({
        ...prefs,
        ...("meeting" in v ? { video: v.meeting } : { dest: v.destination === "" ? -1 : +v.destination }),
      }),
  };
  const launcher = (title, action) => (
    <Button variant="secondary" onClick={action}>
      {title}
    </Button>
  );
  const [savedSettings, remember] = useState(() => (dirty ? { ...s, post: 15 } : s));
  const [preview, showPreview] = useState(false);
  const [pending, setPending] = useState(false);
  const { publish } = useShellFeedback();
  const saving = pending || status === "Saving";
  const changed = status === "Team default changed";
  const stale = status === "Edited elsewhere";
  useEffect(() => {
    if (!pending) return;
    const handle = publish({ kind: "pending", title: "Saving settings" });
    let completed = false;
    const timer = setTimeout(() => {
      completed = true;
      remember(s);
      edit(false);
      save("Saved");
      setPending(false);
      handle.succeed("Settings saved");
    }, 700);
    return () => {
      clearTimeout(timer);
      if (!completed) handle.remove();
    };
  }, [pending, publish, s]);
  useEffect(() => {
    if (check !== "retry") return;
    const timer = setTimeout(() => setCheck("ready"), 800);
    return () => clearTimeout(timer);
  }, [check]);
  const policy = id.startsWith("appointments-");
  const actions = (
    <SettingsActions
      label={policy ? "Try a sale" : "Preview times"}
      onPreview={() => {
        if (policy) {
          act({});
          show(true);
        } else showPreview(true);
      }}
      dirty={dirty}
      saving={saving}
      saved={status === "Saved"}
      error={status === "Save failed" ? "We couldn’t save your changes. Your edits are still here." : ""}
      changeNotice={
        stale
          ? "Settings changed elsewhere. Reload to replace your draft with the latest settings."
          : changed
            ? "Your team changed the call length to 45 min. Your hours stay the same."
            : ""
      }
      reviewLabel={stale ? "Reload settings" : "Use new default"}
      onReview={
        stale
          ? () => {
              set(savedSettings);
              edit(false);
              save("");
            }
          : changed
            ? () => {
                remember({ ...savedSettings, length: "45 min" });
                set({ ...s, length: "45 min", duration: null });
                save("");
              }
            : undefined
      }
      onDiscard={() => {
        set(changed ? { ...savedSettings, length: "45 min" } : savedSettings);
        edit(false);
        save("");
      }}
      onSave={() => {
        save("");
        setPending(true);
      }}
    />
  );
  function panel(idToRender = id) {
    const id = idToRender;
    switch (id) {
      case "availability-weekly-hours":
        return (
          <WeeklyHours
            days={s.days}
            initialDay={
              option === "Edit Monday"
                ? 0
                : ["Break outside hours", "End before start"].includes(option)
                  ? 2
                  : null
            }
            initialDraft={
              option === "Break outside hours"
                ? { to: 1050 }
                : option === "End before start"
                  ? { end: 510 }
                  : undefined
            }
            onChange={(days) => patch({ days })}
          />
        );
      case "availability-booking-rules":
        return <BookingRules rules={s} onChange={patch} />;
      case "availability-time-off":
        return (
          <TimeOff
            off={s.off}
            now={now}
            bookings={bookings}
            initialOpen={["Add time off", "Part of a day", "Overlaps a booking", "Invalid times"].includes(
              option,
            )}
            initialDraft={
              option === "Add time off"
                ? undefined
                : {
                    all: false,
                    start: "2027-01-13",
                    end: "2027-01-13",
                    from: option === "Overlaps a booking" ? 840 : 600,
                    to: option === "Overlaps a booking" ? 960 : option === "Invalid times" ? 540 : 720,
                  }
            }
            onChange={(off) => patch({ off })}
          />
        );
      case "availability-what-clients-see":
        return (
          <AvailabilityPreview
            {...dates}
            day={day}
            now={now}
            onDate={setDay}
            alternative={schedule.selected}
            checking={["checking", "retry"].includes(check)}
            onRetry={check === "failed" ? () => setCheck("retry") : undefined}
            onPreview={!layout ? () => showPreview(true) : undefined}
          />
        );
      case "availability-calendar-video":
        return (
          <CalendarSummary
            connected={!!prefs.accounts.length}
            summary={
              blocked()
                ? "Calendar access expired · New bookings paused"
                : prefs.read.length
                  ? "4 calendars checked · Zoom"
                  : "TSP schedule only · " + (prefs.video || "Manual links")
            }
            onOpen={() => jump("connections-calendars")}
          />
        );
      case "availability-save-changes":
        return actions;
      case "appointments-video-appointments":
        return <AppointmentPolicy {...common} />;
      case "appointments-invitations":
        return <InvitationRules {...common} />;
      case "appointments-follow-up-emails":
        return <FollowUpRules {...common} />;
      case "appointments-appointment-defaults":
        return (
          <AppointmentDefaults
            {...common}
            hosts={["Assigned progressor", "Alex Morgan", "Jamie Reed"]}
            onAvailability={() => jump("availability-weekly-hours")}
          />
        );
      case "appointments-client-portal":
        return <PortalVisibility {...common} />;
      case "appointments-staff-overrides":
        return <StaffOverrides {...common} />;
      case "appointments-sample-sale":
        return (
          <>
            {actions}
            {editing && (
              <PolicyWalkthrough
                address={address}
                summary={organisation + " · " + s.platform + " · " + s.length}
                onClose={() => show(false)}
                onStep={(party, step) => act({ ...steps, [party]: step + 1 })}
                clients={saleExamples(
                  s,
                  { Vendor: people.Vendor.name, Purchaser: people.Purchaser.name },
                  steps,
                )}
              />
            )}
          </>
        );
      case "connections-calendars":
      case "connections-video-meetings":
        return !layout && ["Connect Outlook", "Connect Zoom", "Manage"].includes(option) ? (
          launcher(option === "Manage" ? "Manage Outlook" : option, () =>
            open(option === "Connect Zoom" ? "Zoom" : "Outlook"),
          )
        ) : (
          <ProviderSettings {...providerProps} kind={id.endsWith("calendars") ? "calendar" : "video"} />
        );
      case "connections-booking-preview":
        return (
          <ConnectionPreview
            {...dates}
            meeting={prefs.video}
            savedTo={labels[prefs.dest]}
            dateLabel="Wednesday 13 January"
            onAvailability={() => jump("availability-weekly-hours")}
          />
        );
      case "connections-email-whatsapp":
        return (
          <ConnectionsMatrix
            domainVerified
            demo={{ outlookOn: true, imapOn: false, imapSends: false, imapReadIssue: false, waOn: true }}
          />
        );
      case "connections-sending-addresses":
        return <SampleAddress />;
    }
  }
  function apply({ read = [], write, auto }, remove = false) {
    const ids = read.map(Number),
      calendar = cal.includes(provider);
    const dest = providerFor(prefs.dest) === provider ? -1 : prefs.dest;
    put({
      ...prefs,
      accounts: remove
        ? prefs.accounts.filter((n) => n !== provider)
        : [...new Set([...prefs.accounts, provider])],
      errors: prefs.errors.filter((n) => n !== provider),
      read: [...prefs.read.filter((i) => providerFor(i) !== provider), ...ids],
      dest: calendar && write ? cal.indexOf(provider) * 2 : dest,
      video: auto && !calendar ? provider : prefs.video === provider ? "" : prefs.video,
    });
    open("");
  }
  return (
    <>
      {layout ? (
        <div className="appointmentContext" aria-busy={saving}>
          {id.startsWith("availability") ? (
            <>
              <div inert={saving}>
                {panel("availability-calendar-video")}
                {panel("availability-weekly-hours")}
                {panel("availability-time-off")}
              </div>
              <div>
                <div inert={saving}>{panel("availability-booking-rules")}</div>
                {panel("availability-what-clients-see")}
                {actions}
              </div>
            </>
          ) : id.startsWith("connections") ? (
            <>
              <div>
                {panel("connections-calendars")}
                {panel("connections-video-meetings")}
              </div>
              <div>
                {panel("connections-booking-preview")}
                {panel("connections-sending-addresses")}
              </div>
              <div className="appointmentMatrix">{panel("connections-email-whatsapp")}</div>
            </>
          ) : (
            <>
              <div inert={saving}>
                {panel("appointments-video-appointments")}
                {panel("appointments-invitations")}
                {s.platform !== "Manual links" && panel("appointments-follow-up-emails")}
              </div>
              <div>
                <div inert={saving}>{panel("appointments-appointment-defaults")}</div>
                <div inert={saving}>{panel("appointments-client-portal")}</div>
                <div inert={saving}>{panel("appointments-staff-overrides")}</div>
                {panel("appointments-sample-sale")}
              </div>
            </>
          )}
        </div>
      ) : (
        panel()
      )}
      {preview && (
        <ClientTimesPreview
          host={{ ...host, medium: s.platform, duration: schedule.duration }}
          accent="#147557"
          days={schedule.days}
          selectedDay={schedule.selected}
          onClose={() => showPreview(false)}
        />
      )}
      {provider && (
        <ProviderEditor
          name={provider}
          mode={
            prefs.errors.includes(provider)
              ? "Reconnect"
              : prefs.accounts.includes(provider)
                ? "Manage"
                : "Connect"
          }
          automatic={!prefs.video || prefs.video === provider}
          saveHere={prefs.dest < 0 || providerFor(prefs.dest) === provider}
          account="alex@example.invalid"
          identity={host.name}
          calendars={calendars.filter((c) => c.provider === provider)}
          onApply={apply}
          onDisconnect={() => apply({}, true)}
          onClose={() => open("")}
        />
      )}
    </>
  );
}
