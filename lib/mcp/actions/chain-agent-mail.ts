import { z } from "zod";
import { hashPayload } from "./approval";
import { safeActivityInput } from "@/lib/mcp/secure-copy";

const ref = z.string().min(1).max(160);
export const agentTarget = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("neighbour"), direction: z.enum(["onward", "related"]),
    stepCode: z.string().regex(/^(?:VM|PM)\d{1,3}[a-z]?$/i).optional() }).strict(),
  z.object({ kind: z.literal("exchange"), nodeRef: ref }).strict(),
]);
export const chainContext = z.object({ saleRef: ref, chainChase: agentTarget }).strict();
const common = { target: agentTarget, version: ref };
export const agentMail = z.discriminatedUnion("operation", [
  z.object({ ...common, operation: z.literal("draft"),
    tone: z.enum(["Friendly", "Professional", "Polite Yet Firm", "Chase Up", "Urgent", "Final Reminder"]) }).strict(),
  z.object({ ...common, operation: z.literal("send"), copyClients: z.boolean(), resend: z.boolean() }).strict(),
]);
const plain = (s: string) => !!s.trim() && safeActivityInput(s) &&
  !/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]|<[^>]+>|mailto:|data:/i.test(s);
export const message = z.string().max(10000).refine(plain);
export const chainRequest = z.object({ saleRef: ref, chainChase: agentMail,
  subject: z.string().max(250).refine(s => plain(s) && !s.includes("\n")).optional(),
  body: message.optional(),
}).strict().refine(a => a.chainChase.operation === "send"
  ? !!a.subject && !!a.body : a.subject === undefined && a.body === undefined);
export type ChainMail = z.infer<typeof chainRequest>;
export type AgentTarget = z.infer<typeof agentTarget>;

type InviteAddress = { id: string; stubPropertyAddress: string | null; stubAgencyName: string | null;
  stubAgentEmail: string | null; stubAgentName: string | null };
export function agentAddressState(link: InviteAddress) {
  return hashPayload([link.id, link.stubPropertyAddress, link.stubAgencyName, link.stubAgentName, link.stubAgentEmail]);
}

export function agentInviteState(link: InviteAddress & { inviteStatus: string | null; inviteResendCount: number }) {
  return hashPayload([agentAddressState(link), link.inviteStatus, link.inviteResendCount]);
}
