import { z } from "zod";
import { cleanEmail } from "@/lib/utils";

const ref = z.string().trim().min(1).max(180);
const name = z.string().trim().min(1).max(180).regex(/^[^\u0000-\u001f\u007f]+$/);
const contact = {
  phone: z.string().trim().max(48).regex(/^[+()\d.\- ]+$/).refine(v => v.replace(/\D/g, "").length >= 7).optional(),
  email: z.string().trim().max(254).refine(v => !!cleanEmail(v)).optional(),
};

// Keep booking choices nested and strict. In particular an unrecognised
// contact field must never turn into an approval to book without a firm.
export const directBooking = z.object({
  keyCollectionRequired: z.boolean().describe("True only when the visitor will collect keys from the branch."),
  desktop: z.boolean().optional().describe("PM6 only. No visit, event date or keys."),
  valuerName: name.optional().describe("PM6 only. The lender's valuer."),
  surveyLevel: z.enum(["level_2", "level_3"]).optional(),
  surveyor: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("saved"), firmRef: ref }).strict(),
    z.object({ kind: z.literal("quote"), quoteRef: ref, ...contact }).strict(),
    z.object({ kind: z.literal("outside"), name: name.optional(), ...contact }).strict(),
    z.object({ kind: z.literal("unknown") }).strict(),
  ]).optional().describe("PM9 only. Use preview_manage_booking with operation options for this buyer's quotes or saved firms."),
}).strict();
export type DirectBooking = z.infer<typeof directBooking>;
