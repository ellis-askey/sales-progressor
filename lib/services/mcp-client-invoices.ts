import "server-only";
import type { Prisma } from "@prisma/client";
import { listClientInvoices } from "@/lib/progression/client-invoice-list";
import { paymentTransition, recordClientInvoicePayment } from "@/lib/progression/client-invoice-status";
import type { AccountPlan, BusinessChange } from "@/lib/mcp/actions/account-requests";
import { progressionBusinessesEnabled } from "@/lib/progression/flags";
import type { Membership } from "@/lib/mcp/oauth/permissions";

type Tx = Prisma.TransactionClient;

function owner(me: Membership) {
  if (!progressionBusinessesEnabled() || me.role !== "sales_progressor" || me.agencyId ||
      me.progressionBusinessRole !== "owner" || !me.progressionBusinessId) throw new Error();
  return me.progressionBusinessId;
}
const controls = { invoiceAutoMonthly: true, invoiceRemindDayBefore: true, billAtCompletion: true } as const;
const current = (db: Tx, businessId: string) => db.progressionBusiness.findFirstOrThrow({
  where: { id: businessId, isTsp: false, mcpEnabled: true }, select: controls,
});

// The TSP ledger includes historic client invoices. Never read a PDF, bank
// details, invoice design, payment provider record or saved invoice snapshot.
export async function invoiceLedger(db: Tx, me: Membership, offset = 0) {
  const businessId = owner(me);
  const settings = await current(db, businessId);
  const { invoices, stats } = await listClientInvoices(businessId, new Date(), undefined, db);
  return { ledger: {
    settings, stats, nextOffset: offset + 25 < invoices.length ? offset + 25 : null,
    invoices: invoices.slice(offset, offset + 25).map(({ id, number, agencyName, periodLabel, totalPence, status, issuedAt, dueAt }) =>
      ({ invoiceRef: id, number, client: agencyName, periodLabel, totalPence, status, issuedAt, dueAt })),
  } };
}

export async function invoicePaymentPlan(db: Tx, me: Membership,
  change: Extract<BusinessChange, { operation: "invoicePayment" }>): Promise<AccountPlan> {
  const businessId = owner(me);
  await current(db, businessId);
  const { invoiceRef, paid } = change;
  const invoice = await db.clientInvoice.findFirstOrThrow({
    where: { id: invoiceRef, progressionBusinessId: businessId, status: paymentTransition(paid) },
    select: { id: true, agencyId: true, number: true, periodKey: true, totalPence: true,
      status: true, issuedAt: true, dueAt: true, paidAt: true, updatedAt: true },
  });
  const client = await db.agency.findUniqueOrThrow({ where: { id: invoice.agencyId }, select: { name: true } });
  const amount = (invoice.totalPence / 100).toLocaleString("en-GB", { style: "currency", currency: "GBP" });
  return {
    heading: paid ? "Mark this invoice as paid?" : "Undo this payment record?",
    state: { businessId, ...invoice, issuedAt: invoice.issuedAt.toISOString(), dueAt: invoice.dueAt?.toISOString() ?? null,
      paidAt: invoice.paidAt?.toISOString() ?? null, updatedAt: invoice.updatedAt.toISOString() },
    rows: [
      { label: "Client", value: client.name },
      { label: "Invoice", value: invoice.number },
      { label: "Period", value: invoice.periodKey },
      { label: "Amount", value: amount },
      { label: "Change", value: paid ? "Outstanding to paid" : "Paid to outstanding" },
      { label: "Effect", value: "Only the invoice record changes. No money moves and no email is sent." },
    ],
    apply: async () => {
      if (!await recordClientInvoicePayment(db, businessId, invoice.id, paid, invoice.updatedAt)) throw new Error();
      return { paths: [["/agent/settings/invoices"]] };
    },
  };
}
