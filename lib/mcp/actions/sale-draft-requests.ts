import { z } from "zod";

// Same rollout as New Sale and /api/agent/sale-intake. The former
// PropertyTransaction drafts never become visible to the assistant.
export const saleDraftsEnabled = () => process.env.ADD_SALE_GLASS !== "false" &&
  (process.env.VERCEL_ENV !== "production" || process.env.ADD_SALE_GLASS === "true");
export const draftRef = z.string().regex(/^(?:[a-f0-9-]{36}|legacy-[a-z0-9]{15,40})$/);
const revision = z.number().int().positive().max(2147483646);
const text = z.string().trim().max(350);
const pricePounds = z.string().trim().regex(/^(?:\d{1,10}(?:\.\d{1,2})?)?$/)
  .describe("Pounds, with no commas or currency symbol. For example 210000.50.");
const details = {
  street: text.optional(), town: text.optional(), postcode: text.optional(), pricePounds: pricePounds.optional(),
  tenure: z.enum(["", "Freehold", "Leasehold"]).optional(),
  funding: z.enum(["", "Cash", "Mortgage", "Cash from a sale"]).optional(),
};
const slot = z.object({
  side: z.enum(["buyer", "seller"]), position: z.number().int().min(1).max(4),
  name: text.optional(), phone: text.optional(), email: text.optional(),
  company: z.boolean().optional(), representative: text.optional(),
}).strict();
const target = { draftRef, revision };
export const draftMemo = z.object(target).strict();
export type DraftMemo = z.infer<typeof draftMemo>;
export const draftChange = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("start"), clientRef: z.string().min(1).max(100).optional()
    .describe("Required for progression businesses. Omit for your own agency."),
    ...details, street: text.min(1) }).strict(),
  z.object({ operation: z.literal("property"), ...target, ...details }).strict(),
  z.object({ operation: z.literal("person"), ...target, person: slot }).strict(),
  z.object({ operation: z.literal("propertyInformation"), ...target }).strict(),
  z.object({ operation: z.literal("discard"), ...target }).strict(),
]);
export type DraftChange = z.infer<typeof draftChange>;
export type DraftResult = { draftRef: string; revision: number } | { discarded: true };
