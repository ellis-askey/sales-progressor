import { z } from "zod";
import { claimHistory } from "./sale-import";

const ref = z.string().min(1).max(200);
const content = z.string().trim().min(1).max(4000);
const contactRefs = z.array(ref).min(1).max(40);
const entry = { activityRef: ref, version: ref };
export const reactions = ["👍", "❤️", "🎉", "👀", "🚀", "✅"] as const;
export const activityChange = z.object({
  saleRef: ref,
  change: z.discriminatedUnion("type", [
    z.object({ type: z.literal("fileMessagesRead"), side: z.enum(["buyer","seller"]), version: ref }).strict(),
    z.object({ type: z.literal("fileMessage"), side: z.enum(["buyer","seller"]), version: ref,
      content: z.string().trim().min(1).max(5000) }).strict(),
    z.object({ type: z.literal("surveyQuote"),
      contactRef: ref.describe("The current buyer's ref from get_sale_contacts. One TSP survey quote link by email.") }).strict(),
    z.object({ type: z.literal("claimHistory"), version: ref.describe("From get_sale_details view setup, claimHistory.version."),
      history: claimHistory.min(1).describe("Confirmed historical steps in prerequisite order. Never assume a report was confirmed.") }).strict(),
    z.object({ type: z.literal("relistSetup"), version: ref.describe("From get_sale_details view setup, relistSetup.version."),
      content: content.optional().describe("Setup note for professionals with file access, including the agency."),
      checkSellerOnward: z.literal(true).optional().describe("Put a manual chain setup reminder on the Hub.") }).strict(),
    z.object({ type: z.literal("propertyInformation"), version: ref }).strict(),
    z.object({ type: z.literal("areaSales"), months: z.number().int().min(1).max(60), version: ref }).strict(),
    z.object({ type: z.literal("chainJourneys"), version: ref }).strict(),
    z.object({ type: z.literal("dismissChainDecline"), version: ref }).strict(),
    z.object({ type: z.literal("chainResponse"), notificationRef: ref, version: ref,
      status: z.enum(["REMARKETING", "WAITING", "BREAK_CHAIN", "WITHDRAW"]),
      reviewDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).strict(),
    z.object({ type: z.literal("savedChainAgent"), nodeRef: ref, agentRef: ref }).strict(),
    z.object({ type: z.literal("chainTags"), nodeRef: ref, version: ref,
      tags: z.array(z.string().trim().min(1).max(40)).max(12) }).strict(),
    z.object({ type: z.literal("chainSearch"), nodeRef: ref, version: ref,
      searchStatus: z.string().max(60).nullable().optional(), searchBrief: z.string().trim().min(1).max(4000).nullable().optional(),
      partyName: z.string().trim().min(1).max(180).nullable().optional(),
      contactPhone: z.string().trim().regex(/^\+?[\d ()-]{7,24}$/).nullable().optional(),
      contactEmail: z.string().trim().max(254).email().nullable().optional() }).strict(),
    z.object({ type: z.literal("removeSolicitorNote"), nodeRef: ref, version: ref, side: z.enum(["buyer", "seller"]) }).strict(),
    z.object({ type: z.literal("hubItem"), action: z.enum(["snooze", "acknowledgeRelist", "clearSetupPrompt", "clearReconnectPrompt"]),
      version: ref.describe("Use the exact change on a current get_work_queue Hub item.") }).strict(),
    z.object({ type: z.literal("refreshSummary") }).strict(),
    z.object({ type: z.literal("note"), audience: z.enum(["file", "business"]), content }).strict(),
    z.object({ type: z.literal("log"), method: z.enum(["phone", "voicemail", "email", "sms", "post"]),
      direction: z.enum(["inbound", "outbound"]), contactRefs, content }).strict(),
    z.object({ type: z.literal("clientUpdate"), shareWithRefs: contactRefs,
      content: content.refine(text => !/[<>]/.test(text), "Use plain text for a client update.") }).strict(),
    z.object({ type: z.literal("shareLog"), method: z.enum(["phone", "voicemail", "email", "sms", "post"]),
      direction: z.enum(["inbound", "outbound"]), contactRefs, shareWithRefs: contactRefs,
      content: content.refine(text => !/[<>]/.test(text), "Use plain text for a shared update.") }).strict(),
    z.object({ type: z.literal("reply"), ...entry, content,
      notifyAuthorRef: ref.optional(), mentionRefs: z.array(ref).min(1).max(25).optional() }).strict(),
    z.object({ type: z.literal("edit"), ...entry, content }).strict(),
    z.object({ type: z.literal("remove"), ...entry }).strict(),
    z.object({ type: z.literal("reaction"), ...entry, emoji: z.enum(reactions), selected: z.boolean() }).strict(),
  ]),
}).strict();
export type ActivityChange = z.infer<typeof activityChange>;
