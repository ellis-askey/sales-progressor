import { z } from "zod";

const id = z.string().min(1).max(128);
const name = z.string().trim().min(1).max(120);
const message = z.string().trim().min(1).max(8000);
export const personalChange = z.discriminatedUnion("operation", [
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
export const businessChange = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("rename"), name, shortName: z.string().trim().max(40).optional() }).strict(),
  z.object({ operation: z.literal("memberAccess"), memberRef: id, seeAllFiles: z.boolean() }).strict(),
  z.object({ operation: z.literal("portal"), field: z.enum(["showPortalKeyDates", "showPortalCosts",
    "showPortalProgressPercent", "showPortalWelcomeSheet", "aiExplainEmailEnabled", "autoInviteClientsOnAdd"]), enabled: z.boolean() }).strict(),
  z.object({ operation: z.literal("invitationMode"), mode: z.enum(["auto", "agent_only", "manual"]) }).strict(),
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
export const supportChange = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("start"), subject: z.string().trim().min(1).max(200),
    kind: z.enum(["question", "bug", "suggestion"]), body: message }).strict(),
  z.object({ operation: z.literal("reply"), conversationRef: id, body: message }).strict(),
  z.object({ operation: z.literal("markRead"), conversationRef: id }).strict(),
]);

export type PersonalChange = z.infer<typeof personalChange>;
export type BusinessChange = z.infer<typeof businessChange>;
export type SupportChange = z.infer<typeof supportChange>;
export type AccountChange =
  | { action: "change_personal_settings"; change: PersonalChange }
  | { action: "change_business_settings"; change: BusinessChange }
  | { action: "manage_support"; change: SupportChange };

export type AccountPlan = {
  heading: string;
  state: unknown;
  rows: { label: string; value: string }[];
  body?: string;
  apply: (ref: string) => Promise<{
    conversationRef?: string;
    messageId?: string;
    paths?: [string, ("layout" | "page")?][];
  }>;
};
