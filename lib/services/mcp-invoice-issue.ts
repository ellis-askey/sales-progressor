import "server-only";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { isNonDeliverableRecipient } from "@/lib/email";
import type { AccountPlan, BusinessChange } from "@/lib/mcp/actions/account-requests";
import { hashPayload } from "@/lib/mcp/actions/approval";
import type { Membership } from "@/lib/mcp/oauth/permissions";
import { safeActivityInput } from "@/lib/mcp/secure-copy";
import { clientDocumentVersion, reviewClientBill } from "@/lib/progression/client-invoice-review";
import { sendClientInvoice } from "@/lib/progression/client-invoice-send";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import { isMcpDeliveryLive } from "./mcp-controls";

type Db = Prisma.TransactionClient;
type Actor = Membership & { id: string };
type Change = Extract<BusinessChange, { operation: "sendClientInvoice" }>;
type Offer = { businessId: string; live: boolean };
const money = (pence: number) => (pence / 100).toLocaleString("en-GB", { style: "currency", currency: "GBP" });
const plain = (s: string) => !!s && safeActivityInput(s) && !/[<>\r\n]/.test(s);
const email = z.string().email();

// AgencyInvoice offers first issue only. AgencyWorkspace also offers resend.
// A connector is bound to the actual user, with no view-as mode.
async function classicWorkspace(db: Db, id: string) {
  const { resolveAuthorizedUserIds, EXPERIMENTAL_APPEARANCE_PREF_KEY } = await import("@/lib/agent/experimental-appearance");
  if (!(await resolveAuthorizedUserIds()).has(id)) return true;
  const { agentPreferences } = await db.user.findUniqueOrThrow({ where: { id }, select: { agentPreferences: true } });
  return (agentPreferences as Record<string, unknown> | null)?.[EXPERIMENTAL_APPEARANCE_PREF_KEY] !== true;
}

async function inspect(db: Db, me: Actor, clientAgencyId: string) {
  const businessId = me.progressionBusinessId;
  if (!progressionBusinessesEnabled() || me.role !== "sales_progressor" || me.agencyId ||
      me.progressionBusinessRole !== "owner" || !businessId) throw new Error();
  const { info, review } = await reviewClientBill(db, businessId, clientAgencyId, new Date());
  if (!plain(info.client) || ("number" in info && !plain(info.number))) throw new Error();
  if (!review || (review.ledger && !await classicWorkspace(db, me.id))) return { invoice: info };
  const live = await isMcpDeliveryLive();
  if (![review.issuer, review.billTo, review.period, review.label, review.director, review.recipient,
      review.replyTo, review.due ?? "unset"].every(plain) || /[\r\n]/.test(review.from) ||
      !email.safeParse(review.recipient).success || !email.safeParse(review.replyTo).success ||
      (live && isNonDeliverableRecipient(review.recipient)) ||
      (await db.emailBucketToggle.findUnique({ where: { bucket: "external_progression" }, select: { enabled: true } }))?.enabled === false)
    return { invoice: { ...info, state: "check_delivery" } };
  const delivery: Change["delivery"] = review.ledger ? "resend" : "issue";
  const version = hashPayload({ actor: me.id, businessId, clientAgencyId, live, delivery, info, review });
  return { invoice: { ...info, delivery, version }, offer: { businessId, live, delivery, version, review } };
}

export async function checkClientBill(db: Db, me: Actor, clientAgencyId: string) {
  const { invoice } = await inspect(db, me, clientAgencyId);
  return { invoice, clientTab: await classicWorkspace(db, me.id) ? "sales" as const : "fees" as const };
}

export async function invoiceIssuePlan(db: Db, me: Actor, change: Change): Promise<AccountPlan> {
  const { invoice, offer } = await inspect(db, me, change.clientAgencyId);
  if (!offer || change.delivery !== offer.delivery || change.version !== offer.version) throw new Error();
  const { review: r, live, businessId } = offer;
  return {
    heading: change.delivery === "issue" ? "Issue and email this invoice" : "Email a copy of this outstanding invoice",
    state: offer.version,
    rows: [
      { label: "Client agency", value: invoice.client },
      { label: "Invoice", value: r.label + " · " + r.period + " · " + r.count + (r.count === 1 ? " sale" : " sales") },
      { label: "Bill to", value: r.billTo },
      { label: "Amount", value: money(r.subtotalPence) + " plus " + money(r.vatPence) + " VAT" },
      { label: "Total", value: money(r.totalPence) + (r.due ? " due by " + r.due : "") },
      { label: "Director", value: r.director + " · " + r.recipient },
      { label: "From", value: r.from },
      { label: "Replies to", value: r.replyTo },
      { label: "Subject", value: r.subject },
      { label: "Attachment", value: "One invoice PDF with the sale breakdown and any saved payment instructions. No money moves." },
      { label: "Delivery", value: live ? "Send once to this director." : "Testing only. No email will be sent and the ledger will stay unchanged." },
    ],
    body: r.text, bodyLabel: "Invoice email",
    apply: async () => ({ invoiceIssue: { businessId, live } }),
  };
}

// The one-use approval has already committed. Never retry an uncertain send.
// Compare the actual rendered input as well as rebuilding the current offer.
export async function finishInvoiceIssue(change: Change, actorId: string, saved: Offer, reload: (db: Db) => Promise<Actor>) {
  if (!saved.live) return "held" as const;
  const result = await sendClientInvoice(saved.businessId, change.clientAgencyId, actorId, new Date(),
    change.delivery === "issue" ? "unissued" : undefined, async (db, document) => {
      const me = await reload(db);
      if (me.id !== actorId || me.progressionBusinessId !== saved.businessId) return false;
      const { offer } = await inspect(db, me, change.clientAgencyId);
      return !!offer?.live && offer.version === change.version && offer.delivery === change.delivery &&
        offer.review.document === clientDocumentVersion(document);
    });
  if (result.ok) return "provider_accepted" as const;
  if (result.reason === "send_failed") return "unconfirmed" as const;
  return "blocked" as const;
}
