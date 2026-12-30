import "server-only";
import type { Prisma } from "@prisma/client";
import { listClientInvoices } from "@/lib/progression/client-invoice-list";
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
