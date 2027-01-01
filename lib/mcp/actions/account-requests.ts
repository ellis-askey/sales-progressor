import { z } from "zod";
import { SIGN_OFF_CHOICES } from "@/lib/email/sign-off";
import type { DraftChange, DraftResult } from "./sale-draft-requests";
import { MAX_WELCOME_CALL_POINTS } from "@/lib/intro-call/script";

const id = z.string().min(1).max(128);
const name = z.string().trim().min(1).max(120);
const message = z.string().trim().min(1).max(8000);
const welcomeCall = z.object({
  operation: z.literal("welcomeCall"),
  points: z.array(z.object({ title: z.string().trim().max(120), body: z.string().trim().max(600),
    note: z.string().trim().max(600) }).strict().refine(point => !!(point.title || point.body), "Include a title or wording"))
    .min(1).max(MAX_WELCOME_CALL_POINTS).nullable().describe("Ordered talking points. Use empty strings for unused fields and null for the whole list to reset."),
}).strict();

const saveTemplate = z.object({
  operation: z.literal("saveTemplate"), templateRef: id.optional(), name,
  description: z.string().trim().max(2000).nullable().optional(),
  subject: z.string().trim().max(500).regex(/^[^\r\n]*$/).nullable().optional(),
  message: z.string().trim().min(1).max(20000).optional().describe("Required for a new template. Plain text with optional {{buyer_name}} or other supported variables. Omit on edit to preserve formatting."),
}).strict();
const duplicateTemplate = z.object({ operation: z.literal("duplicateTemplate"), templateRef: id }).strict();
const removeTemplate = z.object({ operation: z.literal("removeTemplate"), templateRef: id }).strict();
const templateVisibility = z.object({ operation: z.literal("templateVisibility"), templateRef: id,
  visibility: z.enum(["personal", "company"]) }).strict();
export type TemplateChange = z.infer<typeof saveTemplate | typeof removeTemplate | typeof duplicateTemplate | typeof templateVisibility>;
export function isTemplateChange(change: PersonalChange | BusinessChange): change is TemplateChange {
  return ["saveTemplate", "duplicateTemplate", "removeTemplate", "templateVisibility"].includes(change.operation);
}

const taskTitle = z.string().trim().min(1).max(400);
const taskNote = z.string().trim().min(1).max(4000);
const taskDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Today or later in the UK, YYYY-MM-DD.");
const updateDay = taskDay.describe("Today or later in the UK, or the exact previousDueDate when restoring with restoreDateRef.");
const restoreDateRef = id.optional().describe("Only to undo a date change. Use the last saved restoreDateRef, version and previousDueDate as dueDate. No other edits.");
export const privateTask = z.object({
  operation: z.literal("personalTask"),
  task: z.discriminatedUnion("type", [
    z.object({ type: z.literal("create"), title: taskTitle, notes: taskNote.optional(), dueDate: taskDay.optional() }).strict(),
    z.object({ type: z.literal("update"), taskRef: id, version: z.string().datetime(), title: taskTitle.optional(),
      notes: taskNote.nullable().optional(), dueDate: updateDay.nullable().optional(), restoreDateRef,
      status: z.enum(["open", "done"]).optional(), progress: taskNote.nullable().optional() }).strict(),
  ]),
}).strict();
export type PrivateTaskChange = z.infer<typeof privateTask>;

// A linked request follows the file. A general request stays with a named
// progressor. Never accept a raw alert payload or a user-selected sender.
const assignment = { taskRef: id, version: z.string().datetime() };
export const handover = z.discriminatedUnion("type", [
  z.object({ type: z.literal("request"), recipientRef: id, title: taskTitle,
    notes: taskNote.optional(), dueDate: taskDay.optional() }).strict(),
  z.object({ type: z.literal("nudge"), ...assignment, recipientRef: id }).strict(),
  z.object({ type: z.literal("update"), ...assignment, title: taskTitle.optional(),
    notes: taskNote.nullable().optional(), dueDate: updateDay.nullable().optional(), restoreDateRef,
    status: z.enum(["open","done"]).optional(), progress: taskNote.nullable().optional() }).strict(),
]);
const teamNote = z.object({ type: z.literal("teamNote"), message: taskTitle,
  version: id.describe("Current teamNote.version from get_personal_settings section taskRequests.") }).strict();
export type TeamNote = z.infer<typeof teamNote>;
export const taskRequest = z.object({ operation: z.literal("taskRequest"), handover: handover.or(teamNote) }).strict();
export type Handover = z.infer<typeof handover>;

export const syncInbox = z.object({
  operation: z.literal("syncInbox"),
  provider: z.enum(["outlook","imap"]).describe("Choose the list the mailbox appears in, even if IMAP has a provider name."),
  syncRef: id.describe("Fresh reference for one personal filing inbox from mailboxStatus. Ask which inbox if unclear."),
}).strict();
export type SyncInbox = z.infer<typeof syncInbox>;
export const disconnectInbox = z.object({
  operation: z.literal("disconnectInbox"),
  provider: z.enum(["outlook", "imap"]),
  disconnectRef: id.describe("One personal mailbox from mailboxStatus. Removes the connection. To stop only sending, use stopSending."),
}).strict();
export type DisconnectInbox = z.infer<typeof disconnectInbox>;
export const stopSending = z.object({
  operation: z.literal("stopSending"),
  syncRef: id.describe("One currently sending personal IMAP inbox from mailboxStatus. Leave sign-in and setup in TSP."),
}).strict();
export type StopSending = z.infer<typeof stopSending>;
export const profilePhotoRemoval = z.object({
  operation: z.literal("removeProfilePhoto"),
  version: id.describe("Current photo version from your own profile. Never provide an image, URL or user ID."),
}).strict();
export const senderAction = z.object({
  operation: z.literal("personalSender"),
  choice: z.enum(["test", "remove"]),
  addressRef: id.describe("Your own current sendingAddresses entry. Never submit an address, password, link or code."),
  version: id,
}).strict();
export type SenderAction = z.infer<typeof senderAction>;
export const unfiledMail = z.object({
  operation: z.literal("unfiledMail"),
  choice: z.discriminatedUnion("type", [
    z.object({ type: z.literal("file"), saleRef: id }).strict(),
    z.object({ type: z.literal("dismiss") }).strict(),
  ]),
  messageRefs: z.array(id).min(1).max(30).describe("One message or all messages in one Needs filing conversation, newest first."),
}).strict();
export type UnfiledMail = z.infer<typeof unfiledMail>;

const signatureOption = z.discriminatedUnion("type", [
  z.object({ type: z.literal("signOff"), phrase: z.enum(SIGN_OFF_CHOICES) }).strict(),
  z.object({ type: z.literal("select"), mode: z.enum(["BASIC", "IMAGE", "CUSTOM"]) }).strict(),
  z.object({ type: z.literal("text"), text: z.string().trim().min(1).max(1600).regex(/^[^<>]+$/) }).strict(),
  z.object({ type: z.literal("format"), source: z.enum(["outlook", "gmail", "wisestamp", "exclaimer", "other"]) }).strict(),
  z.object({ type: z.literal("sendTest") }).strict(),
]);
export const signature = z.object({ operation: z.literal("signature"), option: signatureOption }).strict();
export const clientSignature = z.object({
  operation: z.literal("clientSignature"), clientRef: id, option: signatureOption,
}).strict();
export type SignatureChange = z.infer<typeof signature> | z.infer<typeof clientSignature>;

export const personalChange = z.discriminatedUnion("operation", [
  signature,
  z.object({ operation: z.literal("resetWritingStyle") }).strict(),
  privateTask, taskRequest, unfiledMail, syncInbox, disconnectInbox, stopSending, senderAction, profilePhotoRemoval,
  welcomeCall, saveTemplate, duplicateTemplate, removeTemplate,
  z.object({ operation: z.literal("weatherPostcode"), postcode: z.string().trim().max(32).nullable()
    .describe("Your UK postcode. Use null to clear this Hub setting.") }).strict(),
  z.object({ operation: z.literal("markUpdatesSeen") }).strict(),
  z.object({ operation: z.literal("markBellRead"), reviewRef: z.string().min(1).max(128)
    .describe("Use clear.reviewRef from your latest get_notifications result. Covers the entire unread bell.") }).strict(),
  z.object({ operation: z.literal("profile"), field: z.enum(["name", "phone", "directMobile", "jobTitle"]),
    value: z.string().trim().max(200) }).strict(),
  z.object({ operation: z.literal("careFrequency"), workingDays: z.number().int().min(1).max(90) }).strict(),
  z.object({ operation: z.literal("emailAlert"), key: z.enum(["morningDigest", "weeklyBrief", "clientConfirmationEmails",
    "chainEmails", "appointmentReminders"]), enabled: z.boolean() }).strict(),
  // Only the seven switches in MobilePushSection. Never change the hidden relist override.
  z.object({ operation: z.literal("phoneAlert"), key: z.enum(["clientConfirmation", "clientChaseNote", "chaseEscalation",
    "fileAssigned", "exchangeApproaching", "mortgageOfferExpiring", "chainEvent"]), enabled: z.boolean() }).strict(),
  z.object({ operation: z.literal("retentionEmails"), enabled: z.boolean() }).strict(),
]);
const pence = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const clientTerms = z.discriminatedUnion("type", [
  z.object({ type: z.literal("flat"), pence }).strict(),
  z.object({ type: z.literal("percent"), bps: z.number().int().min(0).max(10000).describe("100 basis points is 1%.") }).strict(),
  z.object({ type: z.literal("tenure"), freeholdPence: pence, leaseholdPence: pence }).strict(),
  z.object({ type: z.literal("tiered"), bands: z.array(z.object({ uptoPence: pence.nullable(), pence }).strict())
    .min(1).describe("Ascending inclusive price limits in pence. Only the last limit may be null.") }).strict(),
]);
const clientEmail = z.string().trim().toLowerCase().max(255).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
const optionalFee = pence.min(1).optional().describe("Flat fee per sale in whole pence. Omit for no agreed fee yet.");
const onboarding = [
  z.object({ operation: z.literal("networkResponse"), requestRef: id, decision: z.enum(["accept", "decline"]) }).strict(),
  z.object({ operation: z.literal("addClient"), agencyName: name, agentName: name.max(100), agentEmail: clientEmail, feePence: optionalFee }).strict(),
  z.object({ operation: z.literal("requestClient"), email: clientEmail, feePence: optionalFee }).strict(),
  z.object({ operation: z.literal("withdrawClientRequest"), requestRef: id }).strict(),
] as const;
export type ClientOnboarding = z.infer<(typeof onboarding)[number]>;
export function isClientOnboarding(change: BusinessChange): change is ClientOnboarding {
  return change.operation === "networkResponse" || change.operation === "addClient" || change.operation === "requestClient" || change.operation === "withdrawClientRequest";
}

const clientActions = [
  ...onboarding,
  z.object({ operation: z.literal("renameClient"), clientRef: id, name }).strict(),
  z.object({ operation: z.literal("removeClient"), clientRef: id }).strict(),
  z.object({ operation: z.literal("reinstateClient"), clientRef: id }).strict(),
  z.object({ operation: z.literal("clientRate"), clientRef: id, rate: clientTerms }).strict(),
  z.object({ operation: z.literal("contactName"), clientRef: id, contactRef: id, name: name.max(100) }).strict(),
  z.object({ operation: z.literal("contactAccess"), clientRef: id, contactRef: id, seeAllFiles: z.boolean() }).strict(),
  z.object({ operation: z.literal("mainContact"), clientRef: id, contactRef: id }).strict(),
  z.object({ operation: z.literal("removeContact"), clientRef: id, contactRef: id }).strict(),
  z.object({ operation: z.literal("reinstateContact"), clientRef: id, contactRef: id }).strict(),
] as const;
export type ClientChange = z.infer<(typeof clientActions)[number]>;

const partnerFee = {
  feePence: z.number().int().min(0).max(2147483647).nullable().describe("Pence for new referrals. Use null to leave the amount unset."),
  vat: z.enum(["plus", "inc"]).describe("plus adds VAT. inc includes VAT in this amount."),
};
const newHandler = z.object({
  name, phone: z.string().trim().min(1).max(20), email: z.string().trim().email().max(100),
}).strict();
const partner = z.object({
  operation: z.literal("partner"),
  partner: z.discriminatedUnion("action", [
    z.object({ action: z.literal("saveBroker"), firmName: name,
      replacingBrokerRef: id.optional().describe("Required to replace a current preference. Always creates a fresh broker and contact."),
      website: z.string().trim().min(1).max(512).optional(), contact: newHandler, ...partnerFee }).strict(),
    z.object({ action: z.literal("brokerFee"), firmRef: id, ...partnerFee }).strict(),
    z.object({ action: z.literal("removeBroker"), firmRef: id }).strict(),
    z.object({ action: z.literal("recommendSolicitor"),
      firmRef: id.optional().describe("Existing non-demo firm from find_solicitor. Use firmName only for a new firm."),
      firmName: name.optional(), handlerRef: id.optional().describe("Existing handler at this firm. Otherwise supply one new, shared contact."),
      contact: newHandler.optional(), ...partnerFee }).strict(),
    z.object({ action: z.literal("solicitorFee"), firmRef: id, ...partnerFee }).strict(),
    z.object({ action: z.literal("removeSolicitor"), firmRef: id }).strict(),
    z.object({ action: z.literal("solicitorNote"), firmRef: id,
      note: z.string().trim().min(1).max(8000).nullable().describe("Private agency note for a solicitor with linked sales. Null clears it.") }).strict(),
  ]),
}).strict();
export type PartnerChange = z.infer<typeof partner>;

export const sendClientBill = z.object({
  operation: z.literal("sendClientInvoice"),
  clientAgencyId: id.describe("Active client agency from section clients."),
  delivery: z.enum(["issue","resend"]).describe("Use the exact offer from section invoices with clientRef. A resend requires its own explicit request."),
  version: id.describe("The current invoice.version from that check."),
}).strict();
export const invoicePayment = z.object({
  operation: z.literal("invoicePayment"),
  invoiceRef: id.describe("An invoice from your business ledger. Check client, number, period and total."),
  paid: z.boolean().describe("True records a payment you have checked. False corrects a payment recorded in error. No money moves."),
}).strict();
export const invoiceOption = z.object({
  operation: z.literal("invoiceOption"),
  option: z.discriminatedUnion("field", [
    z.object({ field: z.enum(["billAtCompletion", "invoiceAutoMonthly", "invoiceRemindDayBefore", "logoEnabled",
      "showSalePrice", "showExchangeDate"]), value: z.boolean() }).strict(),
    z.object({ field: z.literal("template"), value: z.enum(["classic", "modern", "minimal"]) }).strict(),
    z.object({ field: z.literal("font"), value: z.enum(["sans", "serif"]) }).strict(),
    z.object({ field: z.literal("brandColor"), value: z.string().length(7).regex(/^#[a-fA-F0-9]{6}$/) }).strict(),
  ]).describe("Exactly one owner setting. Automatic invoices and reminders enable recurring email to eligible clients."),
}).strict();
const removeInvoiceLogo = z.object({ operation:z.literal("removeInvoiceLogo"), version:id }).strict();
export const invoiceAction = z.discriminatedUnion("operation", [invoicePayment, invoiceOption, removeInvoiceLogo, sendClientBill]);
export const connectionResponse = z.object({
  operation: z.literal("connectionResponse"), requestRef: id, decision: z.enum(["accept", "decline"]),
}).strict();
export const crmInterest = z.object({
  operation: z.literal("requestCrm"), crmKey: id.optional(), other: z.string().trim().min(1).max(80).optional(),
}).strict();

export const wordingTarget = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("template"),
    templateKey: z.enum(["completion_pack", "post_completion", "exchange_day_client", "client_chase", "weekly_update", "portal_invite", "onward_nudge"]),
    variant: z.string().min(1).max(40).describe("Use a listed variant from automatedWording."),
  }).strict(),
  z.object({
    kind: z.literal("step"), code: z.string().regex(/^(?:VM|PM)[1-9]\d?$/),
    side: z.enum(["vendor", "purchaser"]), tenure: z.enum(["leasehold", "freehold"]), method: z.enum(["mortgage", "cash"]),
  }).strict(),
]);
export type WordingTarget = z.infer<typeof wordingTarget>;
export const automatedWording = z.object({
  operation: z.literal("automatedWording"), wording: wordingTarget,
  version: z.string().min(1).max(96).describe("Read this exact version first with get_business_settings section automatedWording."),
  edit: z.discriminatedUnion("type", [
    z.object({ type: z.literal("save"), fields: z.array(z.object({
      field: z.string().min(1).max(32),
      value: z.union([z.string().max(4000), z.array(z.string().trim().min(1).max(1500)).min(1).max(32)]),
    }).strict()).min(1).max(6).describe("Only edited fields. Preserve the listed text or list format. Plain text without links. Use an empty string to clear optional wording.") }).strict(),
    z.object({ type: z.literal("reset") }).strict(),
  ]),
}).strict().describe("One client email per approval. Step saves apply across tenure and funding unless a more specific version wins. Reset removes the matched version. Never changes who is emailed or sends anything now.");
export type WordingChange = z.infer<typeof automatedWording>;

const designTarget = z.discriminatedUnion("kind", [
  z.object({kind:z.literal("agency")}).strict(),
  z.object({kind:z.literal("business")}).strict(),
  z.object({kind:z.literal("client"),clientRef:id}).strict(),
]);
export const designKeys = [
  "headerColor", "headerColor2", "gradientDir", "buttonColor", "headerTextColor", "linkColor", "footerBg",
  "footerText", "bandShape", "typeSystem", "headerStyle", "accentColor", "cardBg", "pageBg",
  "buttonFill", "buttonShape", "buttonSize", "buttonArrow", "buttonFullWidth", "buttonShadow", "width",
  "density", "sectionStyle", "dividerStyle", "footerStyle", "headingSize", "headingWeight", "tracking",
  "leading", "align", "cardShadow", "cardBorder", "showEyebrow", "heroPhoto", "headlinePx",
  "headingWeightNum", "trackingEm", "lineHeight", "widthPx", "padX", "buttonRadiusPx", "buttonPadY",
  "buttonPadX", "buttonFontPx", "cardRadiusPx", "shadowAmt", "gradAngle", "gradStop1", "gradStop2",
  "logoMode", "bannerScene", "bannerOverlay",
] as const;
const designEdit = z.discriminatedUnion("type", [
  z.object({type:z.literal("look"),key:id.describe("One listed Email Studio look. Replaces all theme choices.")}).strict(),
  z.object({type:z.literal("reset")}).strict(),
  z.object({type:z.literal("adjust"),changes:z.array(z.object({
    field:z.enum(designKeys),
    value:z.union([z.string().min(1).max(24),z.number().finite(),z.boolean(),z.null()])
      .describe("An exact listed value. Use null to remove just this override."),
  }).strict()).min(1).max(12)}).strict(),
  z.object({type:z.literal("logo"),tileColor:z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    scale:z.enum(["sm","md","lg"]).optional(),align:z.enum(["left","center"]).optional()}).strict(),
]);
export const emailDesign = z.object({
  operation:z.literal("emailDesign"),target:designTarget,version:id,
  edit:z.union([designEdit,z.object({type:z.literal("removeLogo")}).strict(),z.object({
    type:z.literal("test"),sample:z.enum(["milestone","invite","completion"]),draft:designEdit.optional(),
  }).strict()]),
}).strict();
export type DesignEdit = z.infer<typeof designEdit>;
export type DesignChange = z.infer<typeof emailDesign>;

export const sendTeamInvite = z.object({
  operation: z.literal("teamInvitation"),
  role: z.enum(["director", "negotiator"]),
  choice: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("invite"), name: z.string().trim().min(1).max(100),
      email: z.string().trim().email().max(255).toLowerCase() }).strict(),
    z.object({ kind: z.literal("resend"), invitationRef: id, version: id }).strict(),
  ]),
}).strict();
export type TeamInvitation = z.infer<typeof sendTeamInvite>;
export const cancelTeamInvite = z.object({
  operation: z.literal("cancelTeamInvitation"),
  role: z.enum(["director", "negotiator"]),
  invitationRef: id,
  version: id.describe("Read pendingInvitations immediately before proposing a cancellation."),
}).strict();
export const progressionMemberChange = z.object({
  operation: z.literal("progressionMember"),
  choice: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("invite"), name: z.string().trim().min(1).max(100),
      email: z.string().trim().email().max(255).toLowerCase() }).strict(),
    z.object({ kind: z.enum(["resend", "cancel", "remove", "reinstate"]), memberRef: id, version: id }).strict(),
  ]),
}).strict();
export const agencyMemberChange = z.object({
  operation:z.literal("agencyMember"),
  memberRef:id, version:id,
  choice:z.discriminatedUnion("kind",[
    z.object({kind:z.enum(["remove","reinstate","removePhoto"])}).strict(),
    z.object({kind:z.literal("edit"), field:z.enum(["name","jobTitle","directMobile"]),
      value:z.string().trim().max(100)}).strict(),
  ]),
}).strict();
export const businessChange = z.discriminatedUnion("operation", [
  agencyMemberChange,
  progressionMemberChange,
  sendTeamInvite,
  cancelTeamInvite,
  emailDesign,
  automatedWording,
  clientSignature,
  connectionResponse, invoicePayment, invoiceOption, removeInvoiceLogo, sendClientBill,
  partner,
  ...clientActions,
  welcomeCall, saveTemplate, removeTemplate, templateVisibility,
  z.object({ operation: z.literal("rename"), name, shortName: z.string().trim().max(40).optional() }).strict(),
  z.object({ operation: z.literal("memberAccess"), memberRef: id, seeAllFiles: z.boolean() }).strict(),
  z.object({ operation: z.literal("portal"), field: z.enum(["showPortalKeyDates", "showPortalCosts",
    "showPortalProgressPercent", "showPortalWelcomeSheet", "aiExplainEmailEnabled", "autoInviteClientsOnAdd"]), enabled: z.boolean() }).strict(),
  z.object({ operation: z.literal("invitationMode"), mode: z.enum(["auto", "agent_only", "manual"]) }).strict(),
  z.object({ operation: z.literal("forecastTarget"),
    monthlyFeeTargetPence: z.number().int().min(0).max(2147483647).nullable()
      .describe("The agency’s monthly fee target for predicted exchanges, in whole pence. Use null only to remove the target."),
  }).strict(),
  z.object({ operation: z.literal("agencyOption"), field: z.enum(["client", "solicitor", "enquiries", "weekly", "chain", "stepConfirm"]),
    enabled: z.boolean() }).strict(),
  z.object({ operation: z.literal("clientHandBack"), afterChases: z.number().int().min(1).max(6) }).strict(),
  z.object({ operation: z.literal("clientTiming"), milestoneCode: id, graceDays: z.number().int().min(1).max(30).optional(),
    repeatEveryDays: z.number().int().min(2).max(30).optional(), enabled: z.boolean().optional(),
    afterChases: z.number().int().min(1).max(6).nullable().optional() }).strict(),
  z.object({ operation: z.literal("resetClientTiming"), milestoneCode: id }).strict(),
  z.object({ operation: z.literal("clientPreset"), preset: z.enum(["responsive", "steady", "gentle"]) }).strict(),
  z.object({ operation: z.literal("businessOption"), field: z.enum(["showTimeOnFileToAgents", "chaseClientsEnabled",
    "chaseSolicitorsEnabled", "chaseEnquiriesEnabled", "weeklyClientUpdatesEnabled", "chainUpdatesEnabled",
    "autoChainInvitesEnabled"]), enabled: z.boolean() }).strict(),
]);
export const supportFile = z.object({ conversationRef: id, attachmentRef: id }).strict();
export type SupportFile = z.infer<typeof supportFile>;

export const reportProblem = z.object({
  operation: z.literal("reportProblem"),
  tryingToDo: message,
  happenedInstead: message,
}).strict();
export const suggestChange = z.object({
  operation: z.literal("suggestChange"),
  improvement: message,
  why: message.optional(),
}).strict();
export const rateGuide = z.object({
  operation: z.literal("rateGuide"),
  guide: z.string().min(1).max(80),
  version: z.number().int().positive().max(2147483647),
  helpful: z.boolean(),
  saleRef: id.optional(),
}).strict();
export const helpFeedback = z.discriminatedUnion("operation", [reportProblem, suggestChange, rateGuide]);
export type HelpFeedback = z.infer<typeof helpFeedback>;

export const supportChange = z.discriminatedUnion("operation", [
  reportProblem, suggestChange, rateGuide,
  crmInterest,
  z.object({ operation: z.literal("start"), subject: z.string().trim().min(1).max(200),
    kind: z.enum(["question", "bug", "suggestion"]), body: message }).strict(),
  z.object({ operation: z.literal("reply"), conversationRef: id, body: message }).strict(),
  z.object({ operation: z.literal("markRead"), conversationRef: id }).strict(),
]);

export type PersonalChange = z.infer<typeof personalChange>;
export type BusinessChange = z.infer<typeof businessChange>;
export type SupportChange = z.infer<typeof supportChange>;
export type AccountChange =
  | { action: "change_sale_draft"; change: DraftChange }
  | { action: "change_personal_settings"; change: PersonalChange }
  | { action: "change_business_settings"; change: BusinessChange }
  | { action: "manage_support"; change: SupportChange };

export type CreatedClient = { agencyId: string; userId: string; live: boolean; businessId: string; name: string; senderEmail: string | null };

export type AccountPlan = {
  heading: string;
  state: unknown;
  rows: { label: string; value: string }[];
  body?: string;
  bodyLabel?: string;
  apply: (ref: string) => Promise<{
    signatureTest?: { version: string; live: boolean };
    removedLogo?: { path:string; live:boolean };
    designTest?: { version: string; live: boolean };
    senderTest?: { version: string; live: boolean; name: string | null };
    inboxCheck?: { version: string; live: boolean };
    invoiceIssue?: { businessId: string; live: boolean };
    templateRef?: string;
    report?: {
      id: string; live: boolean; category: "bug" | "suggestion"; field1: string; field2: string | null;
      sender: { userId: string; userName: string; userEmail: string; userRole: string; agencyId: string | null; agencyName: string | null };
    };
    networkReply?: {
      requestRef: string; businessId: string; businessName: string; userId: string; agencyId: string;
      requesterUserId: string; accepted: boolean; live: boolean; to: { name: string; email: string };
    };
    progressionTeam?: { businessId: string; live: boolean; collect: boolean;
      member: { id: string; version: string; businessName: string } | null };
    teamMail?: {live:boolean; version:string; pending: {id:string; version:string} | null};
    newClient?: CreatedClient;
    draftLookup?: { live:boolean; snapshot:string };
    draft?: DraftResult;
    personalTask?: { taskRef: string; version: string; previousDueDate?: string; restoreDateRef?: string };
    conversationRef?: string;
    messageId?: string;
    paths?: [string, ("layout" | "page")?][];
  }>;
};
