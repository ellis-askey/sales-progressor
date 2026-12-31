import { z } from "zod";

const expected = {
  saleRef: z.string().trim().min(1).max(200),
  change: z.discriminatedUnion("operation", [
    z.object({ operation: z.literal("set"), date: z.string().date() }).strict(),
    z.object({ operation: z.literal("revise"), date: z.string().date(), bothPartiesInformed: z.literal(true) }).strict(),
    z.object({ operation: z.literal("clear") }).strict(),
    z.object({ operation: z.literal("recalculate") }).strict(),
    z.object({ operation: z.literal("snooze"), until: z.string().date().optional() }).strict(),
  ]),
};
export const planAction = z.object(expected).strict();
export type ExchangePlanAction = z.infer<typeof planAction>;
