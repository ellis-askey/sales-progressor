"use client";
import { Input } from "@/components/arc/input/input";
import { OutlookLogo } from "@/components/account/provider-logos";
import {
  CalendarBlank,
  Clock,
  SunHorizon,
  CaretRight,
  CaretLeft,
  X,
  Plus,
  SlidersHorizontal,
  PlugsConnected,
  Eye,
  VideoCamera,
  PaperPlaneTilt,
  UsersThree,
  Bell,
  DeviceMobile,
  GoogleLogo,
} from "@phosphor-icons/react";
import "./settings.css";
import css from "./appointment.module.css";
import { useState } from "react";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { AccountCard } from "@/components/account/chrome/AccountCard";
import { usePortalTheme } from "@/lib/agent/use-portal-theme";
import { Switch as GlassSwitch } from "@/components/futureglass/liquid-glass/controls/Switch";
import { GlassTabs } from "@/components/futureglass/liquid-glass/glass-tabs";
import { Collapse } from "@/components/ui/Collapse";
import { Checkbox } from "@/components/ui/Checkbox";
import { DateField } from "@/components/ui/DateField";
import { FutureGlassSelect } from "@/components/ui/Select";
import { Button } from "@/components/arc/button/button";
const names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const pad = (n) => String(n).padStart(2, "0");
const hm = (n) => pad(Math.floor(n / 60)) + ":" + pad(n % 60);
const num = (t) => +t.split(":")[0] * 60 + +t.split(":")[1];
const iso = (d) => d.toISOString().slice(0, 10);
const fmt = (d) =>
  new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
function Choice({ name, options, value, change }) {
  return (
    <FutureGlassSelect
      density="compact"
      fullWidth
      className="bookingChoice"
      label={name}
      value={String(value)}
      options={options.map((x) => (typeof x === "string" ? { value: x, label: x } : x))}
      onChange={change}
    />
  );
}
function Toggle({ ariaLabel, checked, onChange }) {
  const { isNight } = usePortalTheme();
  return (
    <GlassSwitch
      label=""
      size="sm"
      theme={isNight ? "dark" : "light"}
      ariaLabel={ariaLabel}
      checked={checked}
      onChange={onChange}
    />
  );
}
function Switch({ name, checked, change }) {
  return (
    <div className="choice5">
      {name}
      <Toggle ariaLabel={name} checked={checked} onChange={change} />
    </div>
  );
}
function Time({ label, value, onChange }) {
  return (
    <Input
      className={css.field}
      label={label}
      type="time"
      value={hm(value)}
      onChange={(e) => e.target.value && onChange(num(e.target.value))}
    />
  );
}
function Pair({ o, a, b, set }) {
  return (
    <div
      className="pair"
      role="group"
      aria-label={a === "from" && "pause" in o ? "Break times" : "Time range"}
    >
      <Time label="Start time" value={o[a]} onChange={(v) => set({ [a]: v })} />
      <Time label="End time" value={o[b]} onChange={(v) => set({ [b]: v })} />
    </div>
  );
}
function Surface({ children }) {
  return <div className="appointment-settings">{children}</div>;
}
// AccountCard has a fixed white background even when its text follows night mode.
// Use its style slot only at night, without changing other account screens.
function Card(props) {
  const { isNight } = usePortalTheme();
  const nightSurface = {
    background: "var(--agent-surface-glass)",
    borderColor: "var(--agent-glass-border)",
  };
  return <AccountCard {...props} style={isNight ? nightSurface : undefined} />;
}
function Editor({ title, children, close }) {
  return (
    <GlassDrawer open futureGlassForm title={title} width={460} onClose={close}>
      <Surface>
        <div className="inside">{children}</div>
      </Surface>
    </GlassDrawer>
  );
}
export function WeeklyHours({ days, onChange, initialDay = null, onDismiss }) {
  const [day, setDay] = useState(initialDay),
    [draft, D] = useState(days[initialDay ?? 0]);
  const edit = (o) => D((v) => ({ ...v, ...o }));
  const updateDay = (i, values, all = false) =>
    onChange(days.map((w, j) => (i === j || (all && w.on) ? { ...w, ...values } : w)));
  function close() {
    setDay(null);
    onDismiss?.();
  }
  const error =
    draft.start >= draft.end
      ? "Choose an end time after the start."
      : draft.pause && (draft.from <= draft.start || draft.to >= draft.end || draft.to <= draft.from)
        ? "Keep the break within working hours."
        : "";
  return (
    <Surface>
      <Card
        title="Weekly hours"
        icon={<Clock />}
        headerAction={<span className="tz">London</span>}
        bodyStyle={{ marginTop: 12 }}
      >
        {names.map((n, i) => {
          const w = days[i],
            expanded = day === i && w.on;
          return (
            <div key={n} className="workDay">
              <div className="dayA">
                <Toggle
                  ariaLabel={n}
                  checked={w.on}
                  onChange={(on) => {
                    if (!on && expanded) close();
                    updateDay(i, { on });
                  }}
                />
                <button
                  type="button"
                  aria-expanded={expanded}
                  disabled={!w.on}
                  onClick={() => {
                    if (expanded) close();
                    else {
                      setDay(i);
                      D(w);
                    }
                  }}
                >
                  <b>{n}</b>
                  {w.on ? (
                    <>
                      <span>
                        {hm(w.start)} – {hm(w.end)}
                        {w.pause && (
                          <small>
                            Break {hm(w.from)} – {hm(w.to)}
                          </small>
                        )}
                      </span>
                      <CaretRight />
                    </>
                  ) : (
                    <span>Off</span>
                  )}
                </button>
              </div>
              <Collapse open={expanded}>
                <div inert={!expanded} aria-hidden={!expanded} className="dayEdit">
                  <strong>Working hours</strong>
                  <Pair o={draft} a="start" b="end" set={edit} />
                  <Switch name="Break" checked={draft.pause} change={(pause) => edit({ pause })} />
                  <Collapse open={draft.pause}>
                    <div inert={!draft.pause} aria-hidden={!draft.pause}>
                      <Pair o={draft} a="from" b="to" set={edit} />
                    </div>
                  </Collapse>
                  <Checkbox
                    label="Apply to all working days"
                    checked={!!draft.all}
                    onChange={(all) => edit({ all })}
                  />
                  {expanded && error && <p role="alert">{error}</p>}
                  <div className="actionsA">
                    <Button variant="ghost" size="sm" onClick={close}>
                      Cancel
                    </Button>
                    <Button
                      variant="accountPrimary"
                      size="sm"
                      disabled={!!error}
                      onClick={() => {
                        const { all, ...fields } = draft;
                        updateDay(i, fields, all);
                        close();
                      }}
                    >
                      Apply hours
                    </Button>
                  </div>
                </div>
              </Collapse>
            </div>
          );
        })}
      </Card>
    </Surface>
  );
}
export function TimeOff({ off, now, onChange, initialOpen = false, onDismiss }) {
  const [open, show] = useState(initialOpen);
  const fresh = () => ({ start: now, end: now, all: true, from: 540, to: 720 });
  const [draft, D] = useState(fresh);
  const edit = (o) => D((v) => ({ ...v, ...o }));
  const close = () => {
    show(false);
    onDismiss?.();
  };
  const error =
    !draft.start ||
    !draft.end ||
    draft.start < now ||
    draft.end < draft.start ||
    (!draft.all && draft.from >= draft.to)
      ? "Check the dates and times."
      : "";
  return (
    <Surface>
      <Card
        title="Time off"
        icon={<SunHorizon />}
        headerAction={
          <Button
            size="sm"
            variant="secondary"
            aria-expanded={open}
            onClick={() => {
              if (open) close();
              else {
                D(fresh());
                show(true);
              }
            }}
          >
            {open ? <X /> : <Plus />}
            {open ? "Close" : "Add"}
          </Button>
        }
      >
        {!off.length && !open && <p className="muted">No time off planned.</p>}
        {off.map((o, j) => (
          <div className="rowA agent-reveal-in" key={j}>
            <span>
              {fmt(o.start)}
              {o.end !== o.start ? " – " + fmt(o.end) : ""} ·{" "}
              {o.all ? "All day" : hm(o.from) + " – " + hm(o.to)}
            </span>
            <button
              type="button"
              className="agent-icon-btn agent-icon-btn-md"
              aria-label={"Remove time off on " + fmt(o.start)}
              onClick={() => onChange(off.filter((_, p) => p !== j))}
            >
              <X />
            </button>
          </div>
        ))}
        <Collapse open={open}>
          <div inert={!open} aria-hidden={!open} className="dayEdit">
            <Switch name="All day" checked={draft.all} change={(all) => edit({ all, end: draft.start })} />
            <div className="datePair">
              <label>
                From
                <DateField
                  className="agent-input"
                  min={now}
                  value={draft.start}
                  onChange={(e) =>
                    edit({
                      start: e.target.value,
                      end: !draft.all || draft.end < e.target.value ? e.target.value : draft.end,
                    })
                  }
                />
              </label>
              {draft.all && (
                <label>
                  Through
                  <DateField
                    className="agent-input"
                    min={draft.start}
                    value={draft.end}
                    onChange={(e) => edit({ end: e.target.value })}
                  />
                </label>
              )}
            </div>
            {!draft.all && <Pair o={draft} a="from" b="to" set={edit} />}
            <p className="muted">Existing appointments stay booked.</p>
            {error && <p role="alert">{error}</p>}
            <div className="actionsA">
              <Button size="sm" variant="ghost" onClick={close}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant="accountPrimary"
                disabled={!!error}
                onClick={() => {
                  onChange([...off, draft]);
                  close();
                }}
              >
                Add time off
              </Button>
            </div>
          </div>
        </Collapse>
      </Card>
    </Surface>
  );
}
export function BookingRules({ rules: s, onChange: patch }) {
  return (
    <Surface>
      <Card title="Booking rules" icon={<SlidersHorizontal />} bodyStyle={{ marginTop: 10 }}>
        {Object.entries({
          duration: ["Call length", [15, 20, 30, 45, 60, 90]],
          pre: ["Buffer before", [0, 5, 10, 15, 20, 30, 45, 60]],
          post: ["Buffer after", [0, 5, 10, 15, 20, 30, 45, 60]],
          notice: ["Minimum notice", [0, 1, 2, 4, 8, 12, 24, 48, 72]],
          limit: ["Daily limit", [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20]],
          ahead: ["Book ahead", [3, 7, 14, 21, 28, 30, 60, 90]],
        }).map(([key, [label, vals]]) => (
          <Choice
            key={key}
            name={label}
            value={s[key]}
            change={(v) => patch({ [key]: Number(v) })}
            options={vals.map((v) => ({
              value: String(v),
              label: !v
                ? "None"
                : v +
                  (key === "limit"
                    ? v === 1
                      ? " call"
                      : " calls"
                    : key === "ahead"
                      ? " days"
                      : key === "notice"
                        ? v === 1
                          ? " hour"
                          : " hours"
                        : " min"),
            }))}
          />
        ))}
      </Card>
    </Surface>
  );
}
export function CalendarSummary({ connected, summary, onOpen }) {
  return (
    <Surface>
      <Card
        title="Calendar & video"
        icon={<PlugsConnected />}
        headerAction={
          <Button size="sm" variant="secondary" onClick={() => onOpen()}>
            {connected ? "Manage" : "Connect"}
          </Button>
        }
        bodyStyle={{ marginTop: 10 }}
      >
        <div className="muted">{summary}</div>
      </Card>
    </Surface>
  );
}
export function AvailabilityPreview({ day, now, onDate, duration, times, reason, remaining, busy = [] }) {
  return (
    <Surface>
      <Card icon={<Eye />} title="What clients see" headerAction={<span className="sample">Sample</span>}>
        <div className="dateNav">
          <button
            type="button"
            className="agent-icon-btn agent-icon-btn-md"
            aria-label="Previous day"
            disabled={day <= now}
            onClick={() => onDate(iso(new Date(Date.parse(day) - 86400000)))}
          >
            <CaretLeft />
          </button>
          <DateField
            aria-label="Preview date"
            className="agent-input"
            min={now}
            value={day}
            onChange={(e) => e.target.value >= now && onDate(e.target.value)}
          />
          <button
            type="button"
            className="agent-icon-btn agent-icon-btn-md"
            aria-label="Next day"
            onClick={() => onDate(iso(new Date(Date.parse(day) + 86400000)))}
          >
            <CaretRight />
          </button>
        </div>
        <div aria-live="polite" key={day} className="agent-reveal-in">
          {reason ? (
            <p className="none">{reason}</p>
          ) : (
            <div className="times">
              {times.map((a) => (
                <span key={a}>{a}</span>
              ))}
            </div>
          )}
          <div className="muted centre">
            {duration} min · UK time
            {!reason ? " · " + remaining + " " + (remaining === 1 ? "booking" : "bookings") + " left" : ""}
          </div>
        </div>
        {!!busy.length && (
          <div className="private">
            <b>Only you see these blocks</b>
            {busy.map((x, i) => (
              <div key={i}>
                <span>{x.label}</span>
                <span>{x.b === 1440 ? "All day" : hm(x.a) + " – " + hm(x.b)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </Surface>
  );
}
export function SettingsActions({ onPreview, onDiscard, onSave, dirty, saved, label = "Preview times" }) {
  return (
    <Surface>
      <div className="actionsA">
        <Button variant="secondary" size="sm" onClick={onPreview}>
          {label}
        </Button>
        {dirty && (
          <Button variant="ghost" size="sm" onClick={onDiscard}>
            Discard
          </Button>
        )}
        <Button size="sm" disabled={!dirty} variant="accountPrimary" onClick={onSave}>
          {saved ? "Saved" : "Save changes"}
        </Button>
      </div>
    </Surface>
  );
}
function controls(s, patch) {
  return {
    choice: (name, key, options) => (
      <Choice name={name} value={s[key]} options={options} change={(v) => patch({ [key]: v })} />
    ),
    toggle: (name, key) => <Switch name={name} checked={s[key]} change={(v) => patch({ [key]: v })} />,
  };
}
export function AppointmentPolicy({ settings: s, onChange: patch, owner, organisation }) {
  return (
    <Surface>
      <Card
        title="Video appointments"
        icon={<VideoCamera />}
        subtitle={
          !s.on
            ? "New invitations and follow-ups are paused. Existing bookings stay in place."
            : owner
              ? organisation + " manages invitations after handover."
              : organisation +
                " manages invitations for its own sales. Outsourced sales follow the progression company’s settings."
        }
        headerAction={
          <Toggle checked={s.on} ariaLabel="Video appointments" onChange={(on) => patch({ on })} />
        }
      />
    </Surface>
  );
}
export function InvitationRules({ settings: s, onChange: patch, owner }) {
  const manual = s.when === "Manual";

  return (
    <Surface>
      <Card title="Invitations" icon={<PaperPlaneTilt />}>
        <Choice
          name="Send invitations"
          options={["Manual", owner ? "On handover" : "On sale creation", "After introduction"]}
          value={s.when}
          change={(when) => patch({ when })}
        />
        <p key={s.when} className="hint5 agent-reveal-in">
          {manual
            ? "You choose when to send each invitation."
            : s.when === "After introduction"
              ? "Send when you mark that client’s introduction complete."
              : owner
                ? "Send when your team accepts the sale."
                : "Send as soon as the sale is created."}
        </p>
        <p className="who5">{manual ? "Default recipients" : "Invite automatically"}</p>
        <GlassTabs
          futureGlass
          size="sm"
          aria-label="Invitation recipients"
          className="recipientTabs"
          options={["Purchaser", "Vendor", "Both"].map((value) => ({ value, label: value }))}
          value={s.who}
          onValueChange={(who) => patch({ who })}
        />
        <Collapse open={s.who === "Both"}>
          <p className="hint5" aria-hidden={s.who !== "Both"}>
            Each client gets a separate booking link.
          </p>
        </Collapse>
      </Card>
    </Surface>
  );
}
export function FollowUpRules({ settings: s, onChange: patch }) {
  const times = Array.from({ length: Number(s.max) }, (_, i) => (i + 1) * parseInt(s.gap));
  const { choice } = controls(s, patch);
  return (
    <Surface>
      <Card
        title="Follow-up emails"
        icon={<Bell />}
        headerAction={
          <Toggle ariaLabel="Follow-up emails" checked={s.chase} onChange={(chase) => patch({ chase })} />
        }
        bodyStyle={{ marginTop: 6 }}
      >
        <Collapse open={s.chase}>
          <div inert={!s.chase} aria-hidden={!s.chase}>
            {choice("Send every", "gap", ["1 day", "2 days", "3 days", "5 days", "7 days"])}
            {choice("Maximum emails", "max", ["1", "2", "3", "4"])}
            <div className="track5 agent-reveal-in" key={times.join("-")}>
              <span>Invite</span>
              {times.map((day) => (
                <span key={day}>Day {day}</span>
              ))}
            </div>
            <p className="hint5">Stops when the client books or the invitation is withdrawn.</p>
          </div>
        </Collapse>
        {!s.chase && <p className="hint5 agent-reveal-in">No reminders for unanswered invitations.</p>}
      </Card>
    </Surface>
  );
}
export function AppointmentDefaults({ settings: s, onChange: patch, hosts, onAvailability }) {
  const { choice } = controls(s, patch);
  return (
    <Surface>
      <Card title="Appointment defaults" icon={<Clock />} bodyStyle={{ marginTop: 8 }}>
        {choice("Host", "host", hosts)}
        {choice("Duration", "length", ["15 min", "20 min", "30 min", "45 min", "60 min"])}
        {choice("Video platform", "platform", ["Zoom", "Microsoft Teams", "Google Meet"])}
        <Button className="link6" variant="ghost" size="sm" onClick={onAvailability}>
          Personal availability <CaretRight />
        </Button>
      </Card>
    </Surface>
  );
}
export function PortalVisibility({ settings: s, onChange: patch }) {
  const { choice, toggle } = controls(s, patch);
  return (
    <Surface>
      <Card title="Client portal" icon={<DeviceMobile />} bodyStyle={{ marginTop: 8 }}>
        {toggle("Show own appointment", "portal")}
        {s.portal ? (
          <>
            {choice("Other party sees", "share", ["Private", "Status only", "Status and date"])}
            <p className="hint5">Meeting links, contact details and questions stay private.</p>
          </>
        ) : (
          <p className="hint5">Clients manage their booking through their email link.</p>
        )}
      </Card>
    </Surface>
  );
}
export function StaffOverrides({ settings: s, onChange: patch }) {
  const { choice, toggle } = controls(s, patch);
  return (
    <Surface>
      <Card title="Staff overrides" icon={<UsersThree />} bodyStyle={{ marginTop: 8 }}>
        <p className="hint5">Choose what staff can change for each invitation.</p>
        {toggle("Host", "hostOverride")}
        {toggle("Duration", "durationOverride")}
        {toggle("Video platform", "platformOverride")}
      </Card>
    </Surface>
  );
}

const cal = ["Outlook", "Google Calendar"],
  video = ["Zoom", "Microsoft Teams", "Google Meet"],
  providers = [...cal, ...video];
function Mark({ name }) {
  const j = providers.indexOf(name);
  return (
    <span className={"mark6 m" + j}>
      {
        [
          <OutlookLogo size={30} />,
          <GoogleLogo weight="bold" />,
          <VideoCamera weight="fill" />,
          <UsersThree weight="fill" />,
          <VideoCamera weight="fill" />,
        ][j]
      }
    </span>
  );
}
export function ProviderSettings({
  kind,
  accounts,
  errors,
  calendars,
  destination,
  meeting,
  onChange,
  onOpen,
}) {
  const has = (n) => accounts.includes(n),
    bad = (n) => errors.includes(n);
  const rows = (list) =>
    list.map((n) => {
      const active = has(n),
        err = bad(n),
        i = cal.indexOf(n),
        count = calendars.filter((c) => c.provider === n && c.checked).length;
      const saves = calendars.some((c) => c.provider === n && c.id === destination);
      const status = err
        ? "Reconnect needed"
        : !active
          ? "Not connected"
          : i < 0
            ? meeting === n
              ? "Automatic links"
              : "Connected"
            : count
              ? count + " checked" + (saves ? " · Saves here" : "")
              : saves
                ? "Saves bookings"
                : "Connected";
      return (
        <div className="service6" key={n}>
          <Mark name={n} />
          <div>
            <b>{n}</b>
            <small className={err ? "amber6" : active ? "green6" : ""}>{status}</small>
          </div>
          <Button
            aria-label={(err ? "Reconnect" : active ? "Manage" : "Connect") + " " + n}
            variant="secondary"
            size="sm"
            onClick={() => onOpen(n)}
          >
            {err ? "Reconnect" : active ? "Manage" : "Connect"}
          </Button>
        </div>
      );
    });
  return (
    <Surface>
      {kind === "calendar" ? (
        <>
          {" "}
          <Card
            title="Calendars"
            icon={<CalendarBlank />}
            subtitle="Check multiple calendars for clashes and choose one for new bookings."
            bodyStyle={{ marginTop: 6 }}
          >
            {rows(cal)}
            {cal.some(has) && (
              <Choice
                name="Save bookings to"
                value={destination || "none"}
                change={(v) => onChange({ destination: v === "none" ? "" : v })}
                options={[
                  { value: "none", label: "TSP only" },
                  ...calendars
                    .filter((c) => has(c.provider) && c.writable)
                    .map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
            )}
          </Card>
        </>
      ) : (
        <>
          {" "}
          <Card
            title="Video meetings"
            icon={<VideoCamera />}
            subtitle="Choose how clients receive their joining link."
            bodyStyle={{ marginTop: 6 }}
          >
            {rows(video)}
            <Choice
              name="Joining links"
              value={meeting || "manual"}
              change={(v) => onChange({ meeting: v === "manual" ? "" : v })}
              options={[
                { value: "manual", label: "Add manually" },
                ...video.filter(has).map((n) => ({ value: n, label: n })),
              ]}
            />
          </Card>
        </>
      )}
    </Surface>
  );
}
export function ProviderEditor({
  name,
  mode,
  calendars,
  account,
  identity,
  automatic,
  saveHere,
  onApply,
  onDisconnect,
  onClose,
}) {
  const calendar = cal.includes(name);
  const [read, select] = useState(calendars.filter((c) => c.checked).map((c) => c.id)),
    [write, W] = useState(saveHere),
    [auto, A] = useState(automatic),
    [remove, confirm] = useState(false);
  return (
    <Editor title={name} close={onClose}>
      {remove ? (
        <>
          <b>Disconnect {name}?</b>
          <p>Existing calls stay booked.</p>
          <Button variant="danger" onClick={onDisconnect}>
            Confirm disconnect
          </Button>
          <Button variant="secondary" onClick={() => confirm(false)}>
            Go back
          </Button>
        </>
      ) : (
        <>
          <div className="service6">
            <Mark name={name} />
            <div>
              <b>{identity}</b>
              <small>{account}</small>
            </div>
          </div>
          {mode === "Reconnect" && (
            <p className="amber6">Access expired. Reconnect to restore your settings.</p>
          )}
          {calendar ? (
            <>
              <b>Check for busy times</b>
              {calendars.map((c) => (
                <Switch
                  key={c.id}
                  name={c.name}
                  checked={read.includes(c.id)}
                  change={(v) => select(v ? [...read, c.id] : read.filter((x) => x !== c.id))}
                />
              ))}
              <Switch name="Save new bookings here" checked={write} change={W} />
            </>
          ) : (
            <Switch name="Create joining links automatically" checked={auto} change={A} />
          )}
          <div className="access6">
            <b>Proposed access</b>
            <p>
              {calendar
                ? (read.length ? "Check selected calendars for busy times. " : "") +
                  (write ? "Create, update and remove TSP events." : "") +
                  (!read.length && !write ? "No calendar checks or changes." : "")
                : auto
                  ? "Create and manage video meetings for TSP calls."
                  : "Joining links will be added manually."}
            </p>
          </div>
          <Button variant="accountPrimary" onClick={() => onApply({ read, write, auto })}>
            {mode === "Manage" ? "Apply changes" : mode}
          </Button>
          {mode !== "Connect" && (
            <Button variant="ghost" onClick={() => confirm(true)}>
              Disconnect
            </Button>
          )}
        </>
      )}
    </Editor>
  );
}
export function ConnectionPreview({
  dateLabel,
  times,
  reason,
  busy,
  savedTo,
  meeting,
  duration,
  onAvailability,
}) {
  return (
    <Surface>
      <Card title="Booking preview" icon={<Eye />} headerAction={<span className="sample">Sample</span>}>
        <div className="summary6">
          <b>{dateLabel}</b>
          <span>{duration} min · UK time</span>
        </div>
        <div aria-live="polite">
          {reason ? (
            <p className="none">{reason}</p>
          ) : (
            <div className="times">
              {times.map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
          )}
        </div>
        <div className="private">
          <b>Busy times · Only visible to you</b>
          {busy.map((v, i) => (
            <div key={i}>
              <span>{v.label}</span>
              <span>{v.b === 1440 ? "All day" : hm(v.a) + " – " + hm(v.b)}</span>
            </div>
          ))}
        </div>
        <div className="private">
          <div>
            <span>Saved to</span>
            <b>{savedTo || "TSP only"}</b>
          </div>
          <div>
            <span>Joining link</span>
            <b>{meeting || "Manual"}</b>
          </div>
        </div>
        <Button className="link6" variant="ghost" size="sm" onClick={onAvailability}>
          Personal availability <CaretRight />
        </Button>
      </Card>
    </Surface>
  );
}
export function PolicyWalkthrough({ address, summary, clients, onStep, onClose }) {
  return (
    <Editor title={address} close={onClose}>
      <strong>{summary}</strong>
      {clients.map((client) => (
        <section className="person5" key={client.party}>
          <div className="rowA">
            <b>{client.name}</b>
            <span>{client.party}</span>
          </div>
          <p>{client.status}</p>
          <p className="hint5">{client.info}</p>
          {client.action && (
            <Button size="sm" variant="secondary" onClick={() => onStep(client.party)}>
              {client.action}
            </Button>
          )}
        </section>
      ))}
    </Editor>
  );
}
