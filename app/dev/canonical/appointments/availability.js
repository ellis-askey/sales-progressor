// Fixed UK winter dates for Canonical only. Never read an account or a real calendar.
import { availability, callLength } from "@/lib/services/appointments/availability";
export const today = "2027-01-12";
export const bookings = [{ date: "2027-01-13", from: 870, to: 900 }];
export const calendars = ["Outlook", "Google Calendar"];
export const labels = ["Outlook · Work", "Outlook · Viewings", "Google · Work", "Google · Personal"];
export const providerFor = (i) => calendars[Math.floor(i / 2)];
const periods = [
  [600, 690],
  [780, 840],
  [960, 1020],
  [540, 570],
];
const at = (k) => new Date(Date.parse(today) + k * 86400000).toISOString().slice(0, 10);
const instant = (id, minute) => new Date(Date.parse(id) + minute * 60000);
const occupied = bookings.map(({ date, from, to }) => ({
  appointmentId: "sample-call",
  startsAt: instant(date, from),
  from: instant(date, from),
  to: instant(date, to + 15),
}));
const display = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

export function sampleSchedule(s, day, prefs, state) {
  const duration = callLength(parseInt(s.length, 10), s.duration, s.personalDuration);
  const expired = prefs.errors.some(
    (n) => prefs.read.map(providerFor).includes(n) || providerFor(prefs.dest) === n || prefs.video === n,
  );
  const unavailable = !s.on
    ? "New bookings are paused."
    : s.platform === "Manual links"
      ? "Staff book calls directly with a meeting link."
      : expired
        ? "Reconnect your calendar to offer times."
        : "";
  const external = [1, 3, 7].flatMap((k) =>
    prefs.read.map((j) => {
      const [a, b] = periods[j];
      return { date: at(k), a, b, label: labels[j] };
    }),
  );
  const calendar =
    unavailable || state === "failed"
      ? { status: "unavailable" }
      : state === "retry" || state === "checking"
        ? { status: "checking" }
        : !prefs.read.length
          ? { status: "internal" }
          : {
              status: "ready",
              busy: external.map(({ date: id, a, b }) => ({ from: instant(id, a), to: instant(id, b) })),
            };
  const offers = availability({
    now: instant(today, 540),
    durationMin: duration,
    occupied,
    calendar,
    schedule: {
      zone: "Europe/London",
      week: s.days.map((w) =>
        w.on
          ? {
              start: w.start,
              end: w.end,
              breaks: w.pause ? [{ from: w.from, to: w.to }] : [],
            }
          : null,
      ),
      off: s.off.map(({ start, end, all, from, to }) => ({
        start,
        end,
        hours: all ? undefined : { from, to },
      })),
      beforeMin: s.pre,
      afterMin: s.post,
      dailyLimit: s.limit,
      noticeHours: s.notice,
      aheadDays: s.ahead,
    },
  });
  const days = offers
    .filter((o) => o.slots.length)
    .map(({ day: date, slots }) => {
      const label = display.format(Date.parse(date));
      return {
        date,
        label,
        slots: slots.map(({ time, end }) => ({ id: date + "T" + time, day: label, time, end })),
      };
    });
  const currentDay = offers.find((o) => o.day === day);
  const busy = [];
  const w = s.days[(new Date(day).getUTCDay() + 6) % 7];
  if (currentDay && !["unavailable", "checking"].includes(currentDay.reason)) {
    if (w.on && w.pause) busy.push({ a: w.from, b: w.to, label: "Break" });
    for (const b of bookings) {
      if (day === b.date) busy.push({ a: b.from, b: b.to, label: "TSP appointment" });
    }
    busy.push(...external.filter((e) => e.date === day));
    for (const h of s.off) {
      if (day >= h.start && day <= h.end) {
        busy.push({ a: h.all ? 0 : h.from, b: h.all ? 1440 : h.to, label: "Time off" });
      }
    }
    busy.sort((a, b) => a.a - b.a);
  }
  const reasons = {
    checking: "Checking calendar",
    unavailable: "We couldn’t check your calendar.",
    closed: s.days.some((d) => d.on) ? "You don’t work this day." : "Turn on a working day to offer times.",
    off: "You’re off on this date.",
    limit: "You’ve reached your daily limit.",
    gap: "No gap fits the call and its buffers.",
    notice: "You need " + s.notice + (s.notice === 1 ? " hour’s notice." : " hours’ notice."),
  };
  const current = {
    busy,
    duration,
    remaining: currentDay?.remaining,
    times: currentDay?.slots.map((x) => x.time) ?? [],
    reason:
      unavailable ||
      (currentDay ? (reasons[currentDay.reason] ?? "") : "Outside your " + s.ahead + "-day booking window."),
  };
  const next = days.find((d) => d.date >= day) ?? days.at(-1);
  return { current, days, selected: next?.date, duration };
}
