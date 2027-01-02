/** @jest-environment node */
import {
  availability,
  validSchedule,
  type Schedule,
  type Occupancy,
} from "@/lib/services/appointments/availability";
import { resolvePolicy, validPolicy, type Policy } from "@/lib/services/appointments/policy";

const hours = { start: 540, end: 1020, breaks: [{ from: 750, to: 810 }] };
const schedule: Schedule = {
  zone: "Europe/London",
  week: Array(7).fill(hours),
  off: [],
  beforeMin: 0,
  afterMin: 15,
  dailyLimit: 5,
  noticeHours: 4,
  aheadDays: 7,
};
const now = new Date("2027-01-12T09:00:00Z");
const base = { schedule, durationMin: 30, now, occupied: [], calendar: { status: "internal" } } as const;
function offer(changes: Partial<Parameters<typeof availability>[0]> = {}) {
  return availability({ ...base, occupied: [], ...changes });
}
const call: Occupancy = {
  appointmentId: "call",
  startsAt: new Date("2027-01-13T14:30:00Z"),
  from: new Date("2027-01-13T14:15:00Z"),
  to: new Date("2027-01-13T15:15:00Z"),
};

it("uses the host’s local date, including midnight in summer, with an inclusive horizon", () => {
  const days = offer({ now: new Date("2027-06-01T23:30:00Z") });
  expect(days).toHaveLength(8);
  expect(days[0].day).toBe("2027-06-02");
  expect(days[0].slots[0].startsAt.toISOString()).toBe("2027-06-02T08:00:00.000Z");
  expect(days[7].day).toBe("2027-06-09");
});
it("respects the exact notice boundary and protects both sides of a break", () => {
  expect(offer()[0].slots[0].time).toBe("13:30");
  const times = offer({ schedule: { ...schedule, beforeMin: 15 } })[1].slots.map((x) => x.time);
  expect(times).toContain("11:45");
  expect(times).not.toContain("12:00");
  expect(times).not.toContain("13:30");
  expect(times).toContain("13:45");
  expect(times.at(-1)).toBe("16:15");
  const exact = offer({ schedule: { ...schedule, noticeHours: 2 } })[0].slots[0];
  expect(exact.time).toBe("11:00");
});
it("protects held and confirmed intervals but counts the same appointment only once during a move", () => {
  const day = offer({ occupied: [call, { ...call, to: new Date("2027-01-13T16:30:00Z") }] })[1];
  expect(day.remaining).toBe(4);
  expect(day.slots.at(-1)?.time).toBe("13:30");
  expect(offer({ occupied: [call], schedule: { ...schedule, dailyLimit: 1 } })[1].reason).toBe("limit");
  const times = offer({ occupied: [call] })[1].slots.map((s) => s.time);
  expect(times).toContain("15:15");
  expect(times).not.toContain("15:00");
});
it("handles an overnight external event and fails closed if a calendar cannot be checked", () => {
  const busy = [{ from: new Date("2027-01-12T23:50:00Z"), to: new Date("2027-01-13T09:59:00Z") }];
  expect(offer({ calendar: { status: "ready", busy } })[1].slots[0].time).toBe("10:00");
  expect(offer({ calendar: { status: "unavailable" } }).every((d) => !d.slots.length)).toBe(true);
  expect(offer({ calendar: { status: "checking" } })[0].reason).toBe("checking");
  expect(() => offer({ calendar: { status: "ready", busy: [{ from: now, to: now }] } })).toThrow();
});
it("blocks whole holidays inclusively and just the buffered times that hit partial leave", () => {
  const off = [
    { start: "2027-01-13", end: "2027-01-15" },
    { start: "2027-01-16", end: "2027-01-16", hours: { from: 540, to: 660 } },
  ];
  const days = offer({ schedule: { ...schedule, off } });
  expect(days.slice(1, 4).map((x) => x.reason)).toEqual(["off", "off", "off"]);
  expect(days[4].slots[0].time).toBe("11:00");
});
it("rejects invalid schedules and unsupported lengths before generating times", () => {
  expect(validSchedule({ ...schedule, week: [] })).toBe(false);
  expect(validSchedule({ ...schedule, week: Array(7).fill({ ...hours, end: 740 }) })).toBe(false);
  expect(validSchedule({ ...schedule, off: [{ start: "2027-02-30", end: "2027-03-02" }] })).toBe(false);
  expect(() => offer({ durationMin: 90 })).toThrow();
  expect(offer({ schedule: { ...schedule, week: Array(7).fill(null) } })[1].reason).toBe("closed");
});
function transition(date: string) {
  return offer({
    now: new Date(date + "T10:00:00Z"),
    schedule: { ...schedule, week: Array(7).fill({ start: 0, end: 240, breaks: [] }), afterMin: 0 },
  })[1].slots;
}
it("never offers the missing spring hour or a call straddling the change", () => {
  const slots = transition("2027-03-27");
  expect(slots.some((s) => s.time.startsWith("01"))).toBe(false);
  expect(slots.find((s) => s.time === "02:00")?.startsAt.toISOString()).toBe("2027-03-28T01:00:00.000Z");
  expect(slots.some((s) => s.time === "00:45")).toBe(false);
});
it("labels repeated autumn times separately and retains distinct real instants", () => {
  const repeated = transition("2027-10-30").filter((s) => s.time.startsWith("01:00"));
  expect(repeated.map((s) => s.time)).toEqual(["01:00 BST", "01:00 GMT"]);
  expect(repeated[1].startsAt.getTime() - repeated[0].startsAt.getTime()).toBe(3600000);
});

const agency = { operator: "agency", operatorAgencyId: "a", operatorBusinessId: null } as const;
const business = { operator: "independent", operatorAgencyId: null, operatorBusinessId: "b" } as const;
const binding = {
  ...agency,
  transactionId: "sale",
  side: "vendor",
  buyerRoundId: null,
  hostUserId: "h",
  kind: "follow_up_video",
} as const;
const policy: Policy = {
  owner: agency,
  showIntroduction: false,
  enabled: true,
  trigger: "manual",
  recipients: "both",
  hostUserId: null,
  platform: "teams",
  durationMin: 30,
  allowPersonalDuration: true,
  allowOverride: { host: false, duration: true, platform: false },
  followUp: null,
  portal: false,
  otherParty: "private",
};
const host = {
  userId: "h",
  personalDuration: 45,
  lengths: [30, 45, 60],
  providers: { teams: [20, 30, 45], manual: [30, 45] },
};
const request = { policy, binding, hosts: [host], mode: "invitation" as const };

it("has no implicit activation and never borrows another operating team's policy", () => {
  expect(resolvePolicy({ ...request, policy: null }).problem).toBe("disabled");
  expect(resolvePolicy({ ...request, policy: { ...policy, enabled: false } }).problem).toBe("disabled");
  expect(resolvePolicy({ ...request, binding: { ...binding, ...business } }).problem).toBe("disabled");
  expect(validPolicy({ ...policy, owner: business, trigger: "creation" }, business)).toBe(false);
  expect(validPolicy({ ...policy, owner: business, trigger: "handover" }, business)).toBe(true);
  expect(validPolicy({ ...policy, trigger: "handover" }, agency)).toBe(false);
  expect(validPolicy({ ...policy, otherParty: "date" }, agency)).toBe(false);
});
it("applies allowed invitation, host and team duration in order within both capability lists", () => {
  expect(resolvePolicy(request)).toMatchObject({ durationMin: 45, lengths: [30, 45] });
  expect(resolvePolicy({ ...request, policy: { ...policy, allowPersonalDuration: false } }).durationMin).toBe(
    30,
  );
  expect(resolvePolicy({ ...request, override: { durationMin: 30 } }).durationMin).toBe(30);
  expect(resolvePolicy({ ...request, override: { durationMin: 60 } }).problem).toBe("duration");
  expect(resolvePolicy({ ...request, override: { platform: "meet" } }).problem).toBe("denied");
  expect(resolvePolicy({ ...request, override: { hostUserId: "x" } }).problem).toBe("denied");
  expect(resolvePolicy({ ...request, hosts: [] }).problem).toBe("host");
});
it("manual meeting links are direct only", () => {
  const manual: Policy = { ...policy, platform: "manual" };
  expect(resolvePolicy({ ...request, policy: manual }).problem).toBe("direct_only");
  expect(resolvePolicy({ ...request, policy: manual, mode: "direct" }).durationMin).toBe(45);
  expect(validPolicy({ ...manual, trigger: "introduction" }, agency)).toBe(false);
});
