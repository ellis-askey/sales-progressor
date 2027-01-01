import "server-only";
import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { buildBusinessClientInvoice, periodKeyFor } from "./business-client-invoice";
import { clientInvoiceMessage, clientInvoiceSender } from "./client-invoice-send";
import type { BusinessInvoicePdfInput } from "./business-invoice-pdf";

type Db = Prisma.TransactionClient;
type Document = { input: BusinessInvoicePdfInput; logoPath: string | null; from: string; replyTo: string; recipient: string };

// Opaque comparison only. Keep bank details, VAT number, free text, design,
// logo paths and saved snapshots inside the TSP billing service.
export function clientDocumentVersion({ input, logoPath, from, replyTo, recipient }: Document) {
  const payload = { input: { ...input, logo: null }, logoPath, from, replyTo, recipient };
  return createHash("sha256").update(JSON.stringify(payload)).digest("base64url");
}

// Same month, original terms, issued snapshot and earliest director as
// checkAgencyInvoice and sendClientInvoice. The caller verifies owner access.
export async function reviewClientBill(db: Db, businessId: string, agencyId: string, now: Date) {
  const period = periodKeyFor(now);
  const link = await db.progressionBusinessClient.findFirstOrThrow({
    where: { progressionBusinessId: businessId, agencyId, removedAt: null,
      progressionBusiness: { isTsp: false, mcpEnabled: true } },
    select: { id: true, updatedAt: true, agency: { select: { name: true } } },
  });
  const info = { client: link.agency.name, period };
  const built = await buildBusinessClientInvoice(businessId, agencyId, now, db);
  if (!built.ok) return { info: { ...info, state: built.reason } };
  if (built.issuedStatus === "void") return { info: { ...info, state: "void" } };
  const { input, logoPath } = built;
  if (!input.lines.length) return { info: { ...info, state: "empty" } };
  // An explicitly agreed zero fee still has a line. An empty period does not.
  if (!Number.isSafeInteger(input.totalPence) || input.totalPence < 0 || input.totalPence > 2147483647 ||
      input.subtotalPence + input.vatPence !== input.totalPence ||
      input.lines.some(line => !Number.isSafeInteger(line.amountPence) || line.amountPence < 0))
    return { info: { ...info, state: "check_total" } };
  const amounts = { ...info, count: input.lines.length, totalPence: input.totalPence, number: input.invoiceLabel };
  if (built.issuedStatus === "paid") return { info: { ...amounts, state: "paid" } };
  if (built.issuedStatus && built.issuedStatus !== "sent") return { info: { ...info, state: "unavailable" } };
  const directors = await db.user.findMany({ where: { agencyId, role: "director" }, orderBy: { createdAt: "asc" }, take: 2,
    select: { id: true, email: true, name: true, createdAt: true, deactivatedAt: true, isDemo: true } });
  const first = directors[0];
  if (!first?.email || first.isDemo || first.deactivatedAt ||
      first.createdAt.getTime() === directors[1]?.createdAt.getTime())
    return { info: { ...amounts, state: "check_director" } };
  const ledger = await db.clientInvoice.findUnique({
    where: { progressionBusinessId_agencyId_periodKey: { progressionBusinessId: businessId, agencyId, periodKey: period } },
    select: { id: true, status: true, updatedAt: true, recipientEmail: true },
  });
  if ((ledger?.status ?? null) !== (built.issuedStatus ?? null) || (ledger && ledger.recipientEmail !== first.email))
    return { info: { ...amounts, state: "check_ledger" } };
  const { from, replyTo } = await clientInvoiceSender(db, businessId, input);
  const { subject, text } = clientInvoiceMessage(input);
  const document = clientDocumentVersion({ input, logoPath, from, replyTo, recipient: first.email });
  return {
    info: { ...amounts, state: ledger ? "issued" : "ready" },
    review: { linkId: link.id, relationship: link.updatedAt, ledger: ledger && { id: ledger.id, revision: ledger.updatedAt },
      directorId: first.id, director: first.name, recipient: first.email, from, replyTo, document, subject, text,
      issuer: input.issuerName, billTo: input.agencyName, label: input.invoiceLabel, period: input.periodLabel, subtotalPence: input.subtotalPence,
      totalPence: input.totalPence, vatPence: input.vatPence, count: input.lines.length, due: input.dueLabel },
  };
}
