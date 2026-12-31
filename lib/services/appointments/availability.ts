// Pure calculation. The caller supplies a verified host, trusted clock and a
// complete busy snapshot. No customer, calendar title or guest data in slots.
import { addDays, londonWallTimeToUtc, todayInLondon } from "../../todo/recurrence";

export const durations = [15, 20, 30, 45, 60] as const;
export function callLength(team: number, personal: number | null, allowPersonal: boolean, override?: number) {
  return override ?? (allowPersonal ? (personal ?? team) : team);
}

type Window = { from: number; to: number };
type WorkingDay = { start: number; end: number; breaks: Window[] };
type TimeOff = { start: string; end: string; hours?: Window };

export type Schedule = {
  zone: "Europe/London";
  week: (WorkingDay | null)[]; // Monday first
  off: TimeOff[];
  beforeMin: number;
  afterMin: number;
  dailyLimit: number;
  noticeHours: number;
  aheadDays: number;
};

export type Busy = { from: Date; to: Date };
export type Occupancy = Busy & { appointmentId: string; startsAt: Date };
export type CalendarSnapshot =
  { status: "internal" } | { status: "ready"; busy: Busy[] } | { status: "unavailable" | "checking" };

type Input = {
  schedule: Schedule;
  durationMin: number;
  now: Date;
  calendar: CalendarSnapshot;
  // Supply held, confirmed and releasing intervals, with their original
  // buffers. Exclude the verified appointment being moved at the trusted caller.
  occupied: Occupancy[];
};
type Reason = "unavailable" | "checking" | "off" | "closed" | "limit" | "notice" | "gap" | null;
type Slot = { startsAt: Date; endsAt: Date; time: string; end: string };
type Offer = { day: string; slots: Slot[]; remaining: number; reason: Reason };

const minute = 60000;
const clock = (n: number) =>
  String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0");
const validDate = (v: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;
const integer = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
const interval = (w: Window) => integer(w.from, 0, 1439) && integer(w.to, w.from + 1, 1440);
const overlaps = (w: Window, a: number, b: number) => a < w.to && b > w.from;
const instant = (t: Date) => t instanceof Date && Number.isFinite(t.getTime());
const range = (b: Busy) => instant(b.from) && instant(b.to) && b.from < b.to;

export function validSchedule(s: Schedule): boolean {
  return (
    s.zone === "Europe/London" &&
    [s.beforeMin, s.afterMin].every((n) => [0, 5, 10, 15, 20, 30, 45, 60].includes(n)) &&
    [0, 1, 2, 4, 8, 12, 24, 48, 72].includes(s.noticeHours) &&
    [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20].includes(s.dailyLimit) &&
    [3, 7, 14, 21, 28, 30, 60, 90].includes(s.aheadDays) &&
    s.week.length === 7 &&
    s.week.every(
      (d) =>
        d === null ||
        (interval({ from: d.start, to: d.end }) &&
          d.breaks.every(
            (b, i) => interval(b) && b.from > d.start && b.to < d.end && (!i || b.from >= d.breaks[i - 1].to),
          )),
    ) &&
    s.off.every(
      (o) =>
        validDate(o.start) &&
        validDate(o.end) &&
        o.end >= o.start &&
        (!o.hours || (o.start === o.end && interval(o.hours))),
    )
  );
}

// London midnight is unique. Compare consecutive local midnights, then derive
// the offset on each side of the UK clock change at 01:00 UTC. Both folds get
// distinct instants and labels. Never offer an interval across a clock jump.
function localDay(day: string) {
  const start = londonWallTimeToUtc(day, "00:00").getTime();
  const end = londonWallTimeToUtc(addDays(day, 1), "00:00").getTime();
  const change = Date.parse(day + "T01:00:00Z");
  const delta = (end - start) / minute - 1440;
  const segments =
    delta === 0
      ? [{ base: start, from: start, to: end, suffix: "" }]
      : [
          { base: start, from: start, to: change, suffix: delta > 0 ? " BST" : "" },
          { base: start + delta * minute, from: change, to: end, suffix: delta > 0 ? " GMT" : "" },
        ];
  return { start, end, segments };
}

export function availability(input: Input): Offer[] {
  const { schedule: s, durationMin, now, occupied, calendar } = input;
  if (
    !instant(now) ||
    !validSchedule(s) ||
    !durations.some((n) => n === durationMin) ||
    !occupied.every(
      (b) => range(b) && b.appointmentId && instant(b.startsAt) && b.from <= b.startsAt && b.startsAt < b.to,
    ) ||
    (calendar.status === "ready" && !calendar.busy.every(range))
  ) {
    throw new RangeError("Invalid appointment schedule or busy interval");
  }
  const today = todayInLondon(now);
  const earliest = now.getTime() + s.noticeHours * 60 * minute;
  const events = calendar.status === "ready" ? calendar.busy : [];
  return Array.from({ length: s.aheadDays + 1 }, (_, k): Offer => {
    const day = addDays(today, k);
    const { start, end, segments } = localDay(day);
    const work = s.week[(new Date(day).getUTCDay() + 6) % 7];
    const calls = occupied.filter((b) => b.startsAt.getTime() >= start && b.startsAt.getTime() < end);
    const remaining = Math.max(0, s.dailyLimit - new Set(calls.map((b) => b.appointmentId)).size);
    const slots: Slot[] = [];
    const result = (reason: Reason): Offer => ({ day, remaining, slots, reason });
    if (calendar.status !== "ready" && calendar.status !== "internal") {
      return result(calendar.status === "checking" ? "checking" : "unavailable");
    }
    if (!work) return result("closed");
    const off = s.off.filter((h) => day >= h.start && day <= h.end);
    if (off.some((h) => !h.hours)) return result("off");
    if (!remaining) return result("limit");
    const unavailable = [...events, ...occupied].filter(
      (b) => b.from.getTime() < end && b.to.getTime() > start,
    );
    let tooSoon = false;
    for (const segment of segments) {
      for (let at = work.start + s.beforeMin; at + durationMin + s.afterMin <= work.end; at += 15) {
        const a = at - s.beforeMin;
        const b = at + durationMin + s.afterMin;
        const from = segment.base + a * minute;
        const to = segment.base + b * minute;
        const time = segment.base + at * minute;
        if (
          from < segment.from ||
          to > segment.to ||
          (segment.to !== end && time + durationMin * minute >= segment.to)
        )
          continue;
        if (
          work.breaks.some((w) => overlaps(w, a, b)) ||
          off.some((h) => h.hours && overlaps(h.hours, a, b)) ||
          unavailable.some((x) => from < x.to.getTime() && to > x.from.getTime())
        )
          continue;
        if (time < earliest || time <= now.getTime()) {
          tooSoon = true;
          continue;
        }
        const label = (n: number) => clock(n) + (n >= 60 && n < 120 ? segment.suffix : "");
        slots.push({
          startsAt: new Date(time),
          endsAt: new Date(time + durationMin * minute),
          time: label(at),
          end: label(at + durationMin),
        });
      }
    }
    return result(slots.length ? null : tooSoon ? "notice" : "gap");
  });
}
