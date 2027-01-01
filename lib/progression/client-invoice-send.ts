// Issue + email a client invoice (billing suite Phase 2). Builds the current
// month's invoice, renders the branded PDF, emails it to the client agency's
// director from the business's own verified sender (platform fallback when
// unverified), and persists a ClientInvoice snapshot so the ledger + re-download
// are stable. Off-Stripe — this sends the bill; collection stays off-platform.

import { prisma } from "@/lib/prisma";
import { sendAgentEmail } from "@/lib/email/agent-log";
import { buildFrom } from "@/lib/email/from-name";
import { clientFacingIdentity } from "@/lib/progression/identity";
import { getAgencyLogoUrl } from "@/lib/supabase-storage";
import { isSuppressed } from "@/lib/email";
import { buildBusinessClientInvoice, periodKeyFor } from "./business-client-invoice";
import { renderBusinessInvoicePdf, type BusinessInvoicePdfInput } from "./business-invoice-pdf";

export type SendClientInvoiceResult =
  | { ok: true; invoiceId: string; totalPence: number; recipient: string }
  | { ok: false; reason: "in_progress" | "changed" | "not_found" | "fee_not_set" | "no_recipient" | "send_failed" | "nothing" }
  | { ok: false; reason: "terms_unknown" | "needs_price" | "needs_completion_date"; addresses: string[] };

function money(pence: number): string {
  return `£${(pence / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export { periodKeyFor };

type InvoiceDb = import("@prisma/client").Prisma.TransactionClient;
type InvoiceGuard = (db: InvoiceDb, document: {
  input: BusinessInvoicePdfInput; logoPath: string | null; recipient: string; from: string; replyTo: string;
}) => Promise<boolean>;

export async function clientInvoiceSender(db: InvoiceDb, businessId: string, input: Pick<BusinessInvoicePdfInput,"issuerName">) {
  // Sender: the business's own verified identity, platform fallback when not.
  const biz = await db.progressionBusiness.findUnique({
    where: { id: businessId },
    select: { name: true, senderEmail: true, senderDomain: true, senderVerified: true, isTsp: true, contactWhatsapp: true },
  });
  const identity = clientFacingIdentity(biz);
  const from = buildFrom(input.issuerName, identity.senderEmail);
  const replyTo = identity.senderEmail;
  return { from, replyTo };
}

export function clientInvoiceMessage(input: BusinessInvoicePdfInput) {
  const total = input.totalPence;

  const subject = `Invoice ${input.invoiceLabel} from ${input.issuerName} — ${money(total)}`;
  const dueLine = input.dueLabel ? ` It's due by ${input.dueLabel}.` : "";
  const text = `Hi,\n\nPlease find attached invoice ${input.invoiceLabel} from ${input.issuerName} for the sales we progressed in ${input.periodLabel} — ${money(total)} in total.${dueLine}\n\nThe full breakdown is in the attached PDF.\n\nThanks,\n${input.issuerName}`;
  const html = `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;color:#0F1B2D;line-height:1.55;">
    <p style="margin:0 0 12px;">Hi,</p>
    <p style="margin:0 0 12px;">Please find attached <strong>invoice ${input.invoiceLabel}</strong> from ${input.issuerName} for the sales we progressed in <strong>${input.periodLabel}</strong>.</p>
    <p style="margin:0 0 12px;">Total due: <strong>${money(total)}</strong>.${dueLine}</p>
    <p style="margin:0 0 12px;">The full breakdown is in the attached PDF.</p>
    <p style="margin:16px 0 0;">Thanks,<br/>${input.issuerName}</p>
  </div>`;
  return { subject, text, html };
}

export async function sendClientInvoice(businessId: string, agencyId: string, actorUserId: string, now: Date = new Date(),
  expected?: "unissued" | { key:string; recipient:string|null; amount:number; count:number },
  guard?: InvoiceGuard,
): Promise<SendClientInvoiceResult> {
  // Serverless instances and scheduled runs must coordinate on the same period.
  // A transaction-scoped lock is also safe on transaction poolers. Never queue
  // a second email behind the first. Explicit ledger resends remain possible.
  const scope = JSON.stringify([businessId, agencyId, periodKeyFor(now)]);
  return prisma.$transaction(async tx => {
    const [lock] = await tx.$queryRaw<{ acquired:boolean }[]>
      `SELECT pg_try_advisory_xact_lock(hashtextextended(${scope}::text, 0)) AS acquired`;
    if (!lock.acquired) return {ok:false as const, reason:"in_progress" as const};
    return issue(tx,businessId, agencyId, actorUserId, now, expected, guard);
  },{timeout:60000});
}

async function issue(db:import("@prisma/client").Prisma.TransactionClient,businessId:string, agencyId:string, actorUserId:string, now:Date,
  expected?: "unissued" | { key:string; recipient:string|null; amount:number; count:number },
  guard?: InvoiceGuard,
):Promise<SendClientInvoiceResult> {
  const built = await buildBusinessClientInvoice(businessId, agencyId, now, db);
  if (!built.ok) return built.reason === "terms_unknown" || built.reason === "needs_price" || built.reason === "needs_completion_date"
    ? { ok: false, reason: built.reason, addresses: built.addresses }
    : { ok: false, reason: built.reason };

  if (built.issuedStatus === "void") return {ok:false,reason:"not_found"};
  const input: BusinessInvoicePdfInput = built.input;

  // Never send a £0 invoice — nothing exchanged (or completed) for this client
  // this month, so there's nothing to bill.
  if (input.lines.length === 0) return { ok: false, reason: "nothing" };

  // Recipient: the client agency's earliest director (the established contact
  // convention — no dedicated billing-email field exists).
  const director = await db.user.findFirst({
    where: { agencyId, role: "director" },
    orderBy: { createdAt: "asc" },
    select: { email: true },
  });
  if (!director?.email) return { ok: false, reason: "no_recipient" };

  const { from, replyTo } = await clientInvoiceSender(db, businessId, input);

  // Load the logo bytes for the PDF (best-effort — drops to no-logo header).
  if (built.logoPath) {
    try {
      const url = getAgencyLogoUrl(built.logoPath);
      if (url) {
        const r = await fetch(url);
        if (r.ok) input.logo = { bytes: new Uint8Array(await r.arrayBuffer()), mime: "image/png" };
      }
    } catch { /* no logo */ }
  }

  if (expected && (built.issuedStatus || (expected !== "unissued" && (
      expected.key !== periodKeyFor(now) || expected.amount !== input.totalPence ||
      expected.count !== input.lines.length || expected.recipient !== director.email
  )))) return {ok:false,reason:"changed"};
  const pdf = await renderBusinessInvoicePdf(input);
  const total = input.totalPence;
  const { subject, text, html } = clientInvoiceMessage(input);
  // For a reviewed send, verify the exact document and the current authority
  // under the existing billing-period lock, immediately before handoff.
  if (guard && !await guard(db, { input, logoPath: built.logoPath, recipient: director.email, from, replyTo }))
    return { ok: false, reason: "changed" };

  let sent = false;
  try {
    const result = await sendAgentEmail({
      to: director.email,
      subject, text, html, from, replyTo,
      emailType: "client_invoice",
      kind: "client_invoice",
      userId: actorUserId,
      agencyId,
      attachments: [{ content: Buffer.from(pdf).toString("base64"), filename: `invoice-${input.periodLabel.replace(/\s+/g, "-").toLowerCase()}.pdf`, type: "application/pdf", disposition: "attachment" }],
    });
    sent = result != null && !isSuppressed(result);
  } catch {
    sent = false;
  }
  if (!sent) return { ok: false, reason: "send_failed" };

  // Persist/refresh the ledger row. Snapshot the input (minus logo bytes) + the
  // logo path so the ledger can re-render the exact invoice later.
  const periodKey = periodKeyFor(now);
  const dueAt = new Date(now.getTime() + input.design.paymentTermsDays * 86_400_000);
  const snapshot = { input: { ...input, logo: null }, logoPath: built.logoPath } as unknown as object;
  const row = await db.clientInvoice.upsert({
    where: { progressionBusinessId_agencyId_periodKey: { progressionBusinessId: businessId, agencyId, periodKey } },
    create: {
      progressionBusinessId: businessId, agencyId, periodKey, number: input.invoiceLabel, status: "sent",
      subtotalPence: input.subtotalPence, vatPence: input.vatPence, totalPence: total, lineCount: input.lines.length,
      snapshot: snapshot as never, recipientEmail: director.email, issuedAt: now, dueAt, sentAt: now,
    },
    update: { sentAt: now, recipientEmail: director.email },
    select: { id: true },
  });

  return { ok: true, invoiceId: row.id, totalPence: total, recipient: director.email };
}
