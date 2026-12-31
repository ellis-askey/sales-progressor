"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { todayInLondon } from "@/lib/todo/recurrence";
import {
  latestAvailabilitySettings,
  previewAppointmentSettings,
  saveAppointmentSettings,
} from "@/app/actions/appointment-settings";
import { formValues, changeValues, displayBookings, toRequest, saleExamples } from "./settings-form";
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
} from "./Settings";

const dayLabel = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  month: "long",
  day: "numeric",
  timeZone: "UTC",
});

function explain(s, result, day) {
  if (!s.on) return "New bookings are paused.";
  if (s.platform === "Manual links") return "Staff book calls directly with a meeting link.";
  if (!result) return "We couldn’t check your calendar.";
  const offer = result.offers.find((d) => d.day === day);
  if (!offer) return "Outside your " + s.ahead + "-day booking window.";
  const reasons = {
    limit: "You’ve reached your daily limit.",
    off: "You’re off on this date.",
    closed: s.days.some((d) => d.on) ? "You don’t work this day." : "Turn on a working day to offer times.",
    notice: "You need " + s.notice + (s.notice === 1 ? " hour’s notice." : " hours’ notice."),
    gap: "No gap fits the call and its buffers.",
    unavailable: "We couldn’t check your calendar.",
  };
  return reasons[offer.reason] ?? "";
}

function PersonalPreview({ s, result, day, onDate, checking, onRetry, bookings, today, show, close }) {
  const reason = explain(s, result, day);
  const current = result?.offers.find((d) => d.day === day);
  const days = (result?.offers ?? [])
    .filter((d) => d.slots.length)
    .map((d) => {
      const label = dayLabel.format(Date.parse(d.day));
      return { date: d.day, label, slots: d.slots.map((slot) => ({ ...slot, day: label })) };
    });
  const selected = (days.find((d) => d.date >= day) ?? days.at(-1))?.date;
  const work = s.days[(new Date(day).getUTCDay() + 6) % 7];
  const busy = bookings
    .filter((b) => b.date === day)
    .map((b) => ({ label: "TSP appointment", a: b.from, b: b.to }));
  if (work.on && work.pause) busy.push({ label: "Break", a: work.from, b: work.to });
  for (const o of s.off) {
    if (o.start <= day && day <= o.end)
      busy.push({ label: "Time off", a: o.all ? 0 : o.from, b: o.all ? 1440 : o.to });
  }
  return (
    <>
      <AvailabilityPreview
        day={day}
        now={today}
        sample={false}
        onDate={onDate}
        duration={result?.duration ?? s.duration ?? parseInt(s.length, 10)}
        times={current?.slots.map((slot) => slot.time) ?? []}
        remaining={current?.remaining}
        checking={checking}
        busy={busy.sort((a, b) => a.a - b.a)}
        reason={reason}
        alternative={s.on && s.platform !== "Manual links" ? selected : undefined}
        onRetry={!result && !checking ? onRetry : undefined}
      />
      {show && (
        <ClientTimesPreview
          host={{ name: show, medium: s.platform, duration: result.duration }}
          days={days}
          selectedDay={selected}
          onClose={close}
        />
      )}
    </>
  );
}

export function AppointmentSettings({ data, name, availabilityPath }) {
  const router = useRouter();
  const feedback = useShellFeedback();
  const personal = data.section === "availability";
  const [record, setRecord] = useState(data);
  const [original, setOriginal] = useState(() => formValues(data));
  const [s, set] = useState(original);
  const [status, update] = useState("");
  const [open, show] = useState(false);
  const [steps, act] = useState({});
  const [day, onDate] = useState(data.today);
  const [retry, restart] = useState(0);
  const [preview, setPreview] = useState(null);
  const [changedTeam, setChangedTeam] = useState(null);
  const request = useMemo(() => toRequest(record, s), [record, s]);
  const busy = status === "saving";
  const stale = status === "stale";
  const dirty = s !== original;
  const checking = personal && !stale && (!preview || preview.request !== request || preview.retry !== retry);
  const result = checking ? null : preview?.value;
  const saving = useRef(false);

  useEffect(() => {
    if (!personal || !stale) return;
    let stopped = false;
    latestAvailabilitySettings()
      .then(({ value }) => {
        if (
          !stopped &&
          value?.version === record.version &&
          value.policy.durationMin !== record.policy.durationMin &&
          value.policy.platform === record.policy.platform &&
          value.policy.enabled === record.policy.enabled &&
          value.policy.allowPersonalDuration === record.policy.allowPersonalDuration
        )
          setChangedTeam(value);
      })
      .catch(() => {});
    return () => {
      stopped = true;
    };
  }, [personal, stale, record]);

  function reviewChanges() {
    if (!changedTeam) return window.location.reload();
    const next = formValues(changedTeam);
    setRecord(changedTeam);
    setOriginal(next);
    set(dirty ? { ...s, length: next.length } : next);
    setChangedTeam(null);
    update("");
  }

  useEffect(() => {
    if (!personal || stale || busy) return;
    let stopped = false;
    const timer = setTimeout(async () => {
      const response = await previewAppointmentSettings(request).catch(() => ({ error: "failed" }));
      if (stopped) return;
      if (response.error === "stale") update("stale");
      setPreview({ request, retry, value: response.value });
    }, 200);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [personal, request, retry, stale, busy]);

  function patch(changes) {
    set((draft) => changeValues(draft, changes));
    if (!stale) update("");
  }
  async function save() {
    if (saving.current || stale || !dirty) return;
    saving.current = true;
    update("saving");
    const handle = feedback.publish({ kind: "pending", title: "Saving settings" });
    try {
      const response = await saveAppointmentSettings(request);
      if (response.error) {
        handle.remove();
        update(response.error);
        return;
      }
      setRecord((previous) => ({ ...previous, ...response.value }));
      setOriginal(s);
      update("saved");
      handle.succeed("Settings saved");
    } catch {
      handle.remove();
      update("failed");
    } finally {
      saving.current = false;
    }
  }
  const actions = (
    <SettingsActions
      dirty={dirty}
      saved={status === "saved"}
      saving={busy}
      onSave={save}
      label={personal ? "Preview times" : "Try a sale"}
      onPreview={
        !personal || (result && s.on && s.platform !== "Manual links")
          ? () => {
              act({});
              show(true);
            }
          : undefined
      }
      onDiscard={() => {
        set(original);
        if (!stale) update("");
      }}
      error={
        ["failed", "invalid", "denied", "disabled"].includes(status)
          ? "We couldn’t save your changes. Your edits are still here."
          : ""
      }
      changeNotice={
        changedTeam
          ? "Your team changed the call length to " +
            changedTeam.policy.durationMin +
            " min. Your hours stay the same."
          : stale
            ? "Settings changed elsewhere. Reload to replace your draft with the latest settings."
            : ""
      }
      reviewLabel={changedTeam ? "Use new default" : "Reload settings"}
      onReview={stale ? reviewChanges : undefined}
    />
  );
  const common = { owner: data.progression, organisation: data.organisation, settings: s, onChange: patch };
  const bookings = displayBookings(result?.bookings ?? [], todayInLondon);
  const today = result?.today ?? data.today;
  const clients = saleExamples(s, { Vendor: "Sample seller", Purchaser: "Sample buyer" }, steps);
  return (
    <div className="appointmentSettingsPage">
      <div className="appointmentContext" aria-busy={busy}>
        {personal ? (
          <>
            <div inert={busy}>
              <CalendarSummary connected={data.calendarSummary?.connected ?? false} summary={data.calendarSummary?.summary ?? "TSP schedule only"}
                onOpen={data.calendarSummary ? () => router.push(data.calendarSummary.href) : undefined} />
              <WeeklyHours days={s.days} onChange={(days) => patch({ days })} />
              <TimeOff off={s.off} bookings={bookings} now={today} onChange={(off) => patch({ off })} />
            </div>
            <div>
              <div inert={busy}>
                <BookingRules rules={s} onChange={patch} />
              </div>
              <PersonalPreview
                s={s}
                result={result}
                day={day}
                onDate={onDate}
                checking={checking}
                onRetry={() => restart((n) => n + 1)}
                bookings={bookings}
                today={today}
                show={open && result ? name : undefined}
                close={() => show(false)}
              />
              {actions}
            </div>
          </>
        ) : (
          <>
            <div inert={busy}>
              <AppointmentPolicy {...common} />
              <InvitationRules {...common} />
              {s.platform !== "Manual links" && <FollowUpRules {...common} />}
            </div>
            <div>
              <div inert={busy}>
                <AppointmentDefaults
                  {...common}
                  hosts={[{ value: "assigned", label: "Assigned progressor" }, ...data.hosts]}
                  onAvailability={availabilityPath ? () => router.push(availabilityPath) : undefined}
                />
              </div>
              <div inert={busy}>
                <PortalVisibility {...common} />
              </div>
              <div inert={busy}>
                <StaffOverrides {...common} />
              </div>
              {actions}
            </div>
            {open && (
              <PolicyWalkthrough
                address="Sample sale"
                summary={data.organisation + " · " + s.platform + " · " + s.length}
                clients={clients}
                onClose={() => show(false)}
                onStep={(party, step) => act({ ...steps, [party]: step + 1 })}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}
