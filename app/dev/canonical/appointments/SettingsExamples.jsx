"use client";
import { useState } from "react";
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
  duration: 30,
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
const pad = (n) => String(n).padStart(2, "0");
const hm = (n) => pad(Math.floor(n / 60)) + ":" + pad(n % 60);
const num = (t) => +t.split(":")[0] * 60 + +t.split(":")[1];
const iso = (d) => d.toISOString().slice(0, 10);
const date = (n) => new Date(Date.UTC(2027, 0, 12 + n, 12));
const fmt = (d) =>
  new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const now = iso(date(0));
function slots(s, k, prefs, blocked) {
  const d = date(k),
    id = iso(d),
    w = s.days[(d.getUTCDay() + 6) % 7],
    busy = [],
    out = [];
  let reason = "";
  if (!w.on) reason = "Outside your working week";
  if (k > s.ahead) reason = "Beyond your booking window";
  const add = (a, b, label) => busy.push({ a, b, label });
  if (w.pause && w.on) add(w.from, w.to, "Break");
  if (k === 1) add(870, 900, "TSP appointment");
  if ([1, 3, 7].includes(k))
    for (const j of prefs.read) if (!prefs.errors.includes(providerFor(j))) add(...periods[j], labels[j]);
  if (blocked()) reason = "New bookings paused";
  for (const h of s.off)
    if (id >= h.start && id <= h.end) add(h.all ? 0 : h.from, h.all ? 1440 : h.to, "Time off");
  const remaining = s.limit - (k === 1 ? 1 : 0);
  if (!remaining) reason = "Daily limit reached";
  if (!reason)
    for (let a = w.start + s.pre; a + s.duration + s.post <= w.end; a += 15) {
      if (a + 1440 * k < 540 + s.notice * 60) continue;
      if (
        !busy.some(
          (x) =>
            a - s.pre < x.b + (x.label === "TSP appointment" ? s.post : 0) &&
            a + s.duration + s.post > x.a - (x.label === "TSP appointment" ? s.pre : 0),
        )
      )
        out.push(a);
    }
  return {
    busy: busy.sort((a, b) => a.a - b.a),
    out,
    reason: reason || (!out.length ? "No times available" : ""),
    remaining,
  };
}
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
const cal = ["Outlook", "Google Calendar"],
  video = ["Zoom", "Microsoft Teams", "Google Meet"],
  providers = [...cal, ...video];
const labels = ["Outlook · Work", "Outlook · Viewings", "Google · Work", "Google · Personal"];
const periods = [
  [600, 690],
  [780, 840],
  [960, 1020],
  [540, 570],
];
const empty = () => ({ accounts: [], errors: [], read: [], dest: -1, video: "" });
const providerFor = (i) => cal[Math.floor(i / 2)];
export function SettingsExamples({ id, index, option, jump, layout = false }) {
  const owner = option === "Progression company" || option === "On handover";
  const organisation = owner ? "Harbour Progression" : host.agency;
  const [s, set] = useState(() => ({
    ...baseline,
    ...initial,
    on: option !== "Paused",
    when:
      option === "Manual"
        ? "Manual"
        : owner
          ? "On handover"
          : option === "On sale creation"
            ? option
            : "After introduction",
    who: option === "Vendor only" ? "Vendor" : option === "Purchaser only" ? "Purchaser" : "Both",
    days: initial.days.map((d, i) => ({
      ...d,
      on: d.on && option !== "No working days" && !(option === "Friday off" && i === 4),
    })),
    off: option === "Holiday" ? [{ all: true, start: "2027-01-13", end: "2027-01-15" }] : [],
    limit: ["One per day", "Daily limit reached"].includes(option) ? 1 : 5,
    duration: option === "Longer calls" ? 60 : 30,
    post: option === "No buffers" ? 0 : 15,
    share: option === "Status only" ? "Status only" : option === "Status and date" ? option : "Private",
    portal: option !== "Email only",
    chase: option !== "Off",
    max: option === "One reminder" ? "1" : "2",
    platform: ["Google Meet", "Microsoft Teams"].includes(option) ? option : "Zoom",
    hostOverride: option === "All allowed",
    durationOverride: option === "All allowed",
    platformOverride: option === "All allowed",
  }));
  const [day, setDay] = useState("2027-01-13"),
    [editing, show] = useState(false),
    [dirty, edit] = useState(option === "Edited"),
    [saved, save] = useState(option === "Saved"),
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
        : empty(),
    );
  const patch = (o) => {
    set({ ...s, ...o });
    act({});
    edit(true);
    save(false);
  };
  const common = { settings: s, onChange: patch, owner, organisation };
  const included = (party) => s.who === "Both" || s.who === party;
  const saleStep = (party) =>
    steps[party] ?? (included(party) && ["On sale creation", "On handover"].includes(s.when) ? 1 : 0);
  const blocked = () =>
    prefs.errors.some(
      (n) => prefs.read.map(providerFor).includes(n) || providerFor(prefs.dest) === n || prefs.video === n,
    );
  const { busy, reason, out, remaining } = slots(
    s,
    Math.round((Date.parse(day) - Date.parse(now)) / 86400000),
    prefs,
    blocked,
  );
  const dates = { times: out.map(hm), busy, reason, duration: s.duration };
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
  const [savedSettings, remember] = useState(s);
  const actions = (
    <SettingsActions
      label={id.startsWith("appointments-") ? "Try a sale" : "Preview times"}
      onPreview={() => {
        if (id.startsWith("appointments-")) {
          act({});
          show(true);
        } else if (layout) {
          document.querySelector(".appointment-settings .dateNav")?.scrollIntoView({ block: "center" });
        } else {
          jump("availability-what-clients-see");
        }
      }}
      dirty={dirty}
      saved={saved}
      onDiscard={() => {
        set(savedSettings);
        edit(false);
        save(false);
      }}
      onSave={() => {
        remember(s);
        edit(false);
        save(true);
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
            initialDay={option === "Edit Monday" ? 0 : null}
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
            initialOpen={option === "Add time off"}
            onChange={(off) => patch({ off })}
          />
        );
      case "availability-what-clients-see":
        return <AvailabilityPreview {...dates} day={day} now={now} remaining={remaining} onDate={setDay} />;
      case "availability-calendar-video":
        return (
          <CalendarSummary
            connected={!!prefs.accounts.length}
            summary={
              blocked()
                ? "Calendar access expired · New bookings paused"
                : prefs.read.length
                  ? "4 calendars checked · Zoom"
                  : "TSP schedule only · Manual links"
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
                onStep={(party) => act({ ...steps, [party]: saleStep(party) + 1 })}
                clients={Object.entries(people).map(([party, p]) => {
                  const step = saleStep(party);
                  if (!s.on) return { party, name: p.name, status: "Invitations paused" };
                  const manual = s.when === "Manual" || !included(party);
                  return {
                    party,
                    name: p.name,
                    status:
                      step === 2
                        ? "Appointment booked"
                        : step
                          ? "Awaiting booking"
                          : manual
                            ? "Ready to invite"
                            : "Waiting for introduction",
                    action:
                      step === 2
                        ? null
                        : step
                          ? "Simulate booking"
                          : manual
                            ? "Send invitation"
                            : "Complete introduction",
                    info: step === 1 && s.chase ? "Follow-ups every " + s.gap + " · Maximum " + s.max : "",
                  };
                })}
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
        <div className="appointmentContext">
          {id.startsWith("availability") ? (
            <>
              <div>
                {panel("availability-calendar-video")}
                {panel("availability-weekly-hours")}
                {panel("availability-time-off")}
              </div>
              <div>
                {panel("availability-booking-rules")}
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
              <div>
                {panel("appointments-video-appointments")}
                {panel("appointments-invitations")}
                {panel("appointments-follow-up-emails")}
              </div>
              <div>
                {panel("appointments-appointment-defaults")}
                {panel("appointments-client-portal")}
                {panel("appointments-staff-overrides")}
                {panel("appointments-sample-sale")}
              </div>
            </>
          )}
        </div>
      ) : (
        panel()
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
