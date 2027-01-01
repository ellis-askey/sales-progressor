import { z } from "zod";

// Same rollout as New sale and /api/agent/sale-intake. Earlier drafts
// are a separate creator-only view, never available as ordinary sales.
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
const earlier = {draftRef:draftRef.refine(v=>v.startsWith("legacy-")),version:z.string().regex(/^[A-Za-z0-9_-]{43}$/)};
export const draftChange = z.discriminatedUnion("operation", [
  z.object({operation:z.literal("earlierProperty"),...earlier,address:text.min(1).optional(),pricePounds:details.pricePounds,
    funding:details.funding,tenure:details.tenure}).strict(),
  z.object({operation:z.literal("earlierPerson"),...earlier,side:z.enum(["buyer","seller"]),
    contactRef:z.string().min(1).max(150).optional().describe("Use the existing person's contactRef. Omit only for a new person."),
    name:text.min(1).optional(),companyName:text.optional(),phone:text.optional(),
    email:z.union([z.string().trim().max(254).email(),z.literal("")]).optional()}).strict(),
  z.object({operation:z.literal("discardEarlier"),...earlier}).strict(),
  z.object({ operation: z.literal("start"), clientRef: z.string().min(1).max(100).optional()
    .describe("Required for progression businesses. Omit for your own agency."),
    ...details, street: text.min(1) }).strict(),
  z.object({ operation: z.literal("property"), ...target, ...details }).strict(),
  z.object({ operation: z.literal("person"), ...target, person: slot }).strict(),
  z.object({ operation: z.literal("propertyInformation"), ...target }).strict(),
  z.object({ operation:z.literal("confirmMemoDetail"), ...target, field:text.min(1), value:text.min(1) }).strict(),
  z.object({ operation: z.literal("discard"), ...target }).strict(),
]);
export type DraftChange = z.infer<typeof draftChange>;
export type DraftResult = { draftRef: string; revision: number } | { discarded: true } |
  {draftRef:string;source:"earlier";version:string};
