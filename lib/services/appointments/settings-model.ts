import { z } from "zod";
import { durations, validSchedule, type Schedule } from "./availability";
import type { Policy } from "./policy";

const length = z
  .number()
  .int()
  .refine((n) => durations.some((v) => v === n));
const period = z.strictObject({ from: z.int(), to: z.int() });
export const policyShape = z.strictObject({
  enabled: z.boolean(),
  showIntroduction: z.boolean(),
  trigger: z.enum(["manual", "creation", "handover", "introduction"]),
  recipients: z.enum(["vendor", "purchaser", "both"]),
  hostUserId: z.string().min(1).max(128).nullable(),
  durationMin: length,
  platform: z.enum(["manual", "teams", "zoom", "meet"]),
  allowPersonalDuration: z.boolean(),
  allowOverride: z.strictObject({ host: z.boolean(), duration: z.boolean(), platform: z.boolean() }),
  followUp: z.strictObject({ days: z.int(), count: z.int() }).nullable(),
  portal: z.boolean(),
  otherParty: z.enum(["private", "status", "date"]),
});
export type PolicySettings = z.infer<typeof policyShape>;
export const availabilityShape = z
  .strictObject({
    zone: z.literal("Europe/London"),
    personalDuration: length.nullable(),
    week: z
      .array(
        z
          .strictObject({
            start: z.int(),
            end: z.int(),
            breaks: z.array(period).max(1),
          })
          .nullable(),
      )
      .length(7),
    off: z.array(z.strictObject({ start: z.iso.date(), end: z.iso.date(), hours: period.optional() })),
    beforeMin: z.int(),
    afterMin: z.int(),
    dailyLimit: z.int(),
    noticeHours: z.int(),
    aheadDays: z.int(),
  })
  .refine(validSchedule);
export type Personal = Schedule & { personalDuration: number | null };
export const saveRequest = z.discriminatedUnion("section", [
  z.strictObject({
    section: z.literal("appointments"),
    policyVersion: z.int().nonnegative(),
    data: policyShape,
  }),
  z.strictObject({
    section: z.literal("availability"),
    policyVersion: z.int().nonnegative(),
    version: z.int().nonnegative(),
    data: availabilityShape,
  }),
]);

export const initialPolicy: Omit<Policy, "owner"> = {
  enabled: false,
  showIntroduction: false,
  trigger: "manual",
  recipients: "both",
  hostUserId: null,
  durationMin: 30,
  platform: "manual",
  allowPersonalDuration: false,
  allowOverride: { host: false, duration: false, platform: false },
  followUp: null,
  portal: false,
  otherParty: "private",
};
export const initialSchedule: Personal = {
  zone: "Europe/London",
  personalDuration: null,
  week: Array(7).fill(null),
  off: [],
  beforeMin: 0,
  afterMin: 15,
  dailyLimit: 5,
  noticeHours: 4,
  aheadDays: 28,
};
