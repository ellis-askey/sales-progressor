import { z } from "zod";

const day = z.string().regex(/^\d{4}-\d\d-\d\d$/).refine(s => {
  const date = new Date(s);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === s;
}, "Use a real date in YYYY-MM-DD format.");
const text = z.string().trim().min(1).max(180).regex(/^[^\u0000-\u001f\u007f]+$/);
const person = z.object({
  name: text, companyName: text.optional(), phone: text.max(60).optional(), email: z.string().trim().email().max(254).optional(),
}).strict();
export const importType = z.object({
  tenure: z.enum(["freehold", "leasehold"]), purchaseType: z.enum(["mortgage", "cash_buyer", "cash_from_proceeds"]),
}).strict();
export const saleImport = importType.extend({
  propertyAddress: text.min(3), originalCreatedAt: day, purchasePricePence: z.number().int().positive().max(2147483647).nullable(),
  isShareOfFreehold: z.boolean().optional(),
  sellers: z.array(person).min(1).max(4), buyers: z.array(person).min(1).max(4),
  history: z.array(z.object({ code: z.string().regex(/^[PV]M\d{1,3}$/), date: day }).strict()).max(60)
    .describe("Only confirmed events with the actual dates. Use get_import_steps to check prerequisites."),
}).strict();

export type SaleImport = z.infer<typeof saleImport>;
export type ImportType = z.infer<typeof importType>;

// The owner’s Clients screen has no party, original-date or upload fields.
// Unknown historical dates are explicit. Never guess a past date.
export const claimHistory = z.array(z.object({
  code: z.string().regex(/^[PV]M\d{1,3}$/),
  date: day.nullable().describe("Date in YYYY-MM-DD, or null only if the step is confirmed but the date is unknown."),
}).strict()).max(60);
export const clientImportType = importType.extend({
  clientAgencyId: z.string().trim().min(1).max(128).describe("Current client agency reference from list_client_agencies."),
}).strict();
export const clientImport = clientImportType.extend({
  propertyAddress: text.min(3),
  purchasePricePence: saleImport.shape.purchasePricePence.describe("Agreed price in pence. Use 42500000 for £425,000. Use null only if unknown."),
  history: claimHistory.describe("Only confirmed past steps. Use get_import_steps for the client first. An empty list means no recorded progress."),
}).strict();
export type ClientImport = z.infer<typeof clientImport>;
export type ClientImportType = z.infer<typeof clientImportType>;
