import "server-only";
import { Prisma } from "@prisma/client";
import { parseInvoiceDesign } from "@/lib/progression/invoice-design";
import { versionedLogo } from "./mcp-email-design";
import { hashPayload } from "@/lib/mcp/actions/approval";
import { safeActivityInput } from "@/lib/mcp/secure-copy";
import { isMcpDeliveryLive } from "./mcp-controls";
import { invoiceOption } from "@/lib/mcp/actions/account-requests";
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

// Only select the six layout choices. Free text, bank details, payment terms,
// tax identifiers and asset paths never enter an assistant response or review.
// xmin stays on the server. A concurrent edit, even to a private field, needs
// a fresh review. The partial update leaves all other JSON keys intact.
async function invoiceChoices(db: Tx, businessId: string) {
  const [record] = await db.$queryRaw<Array<{
    version: string; writable: boolean; style: unknown;
    billAtCompletion: boolean; invoiceAutoMonthly: boolean; invoiceRemindDayBefore: boolean;
  }>>`
    SELECT xmin::text AS version, "billAtCompletion", "invoiceAutoMonthly", "invoiceRemindDayBefore",
      ("invoiceDesign" IS NULL OR jsonb_typeof("invoiceDesign") IN ('null','object')) AS writable,
      jsonb_build_object('template', "invoiceDesign"->'template', 'font', "invoiceDesign"->'font',
        'brandColor', "invoiceDesign"->'brandColor', 'logoEnabled', "invoiceDesign"->'logoEnabled',
        'showExchangeDate', "invoiceDesign"->'showExchangeDate', 'showSalePrice', "invoiceDesign"->'showSalePrice') AS style
    FROM "ProgressionBusiness" WHERE id = ${businessId} AND NOT "isTsp" AND "mcpEnabled"`;
  if (!record) throw new Error();
  const { version, writable, style, ...flags } = record;
  const { template, font, brandColor, logoEnabled, showExchangeDate, showSalePrice } = parseInvoiceDesign(style);
  return { version, writable, settings: { ...flags, template, font, brandColor, logoEnabled, showExchangeDate, showSalePrice } };
}

async function invoiceLogoState(db: Tx, businessId: string) {
  const row = await db.progressionBusiness.findFirstOrThrow({
    where: {id: businessId, isTsp: false, mcpEnabled: true},
    select: {id: true, name: true, invoiceLogoPath: true, updatedAt: true},
  });
  const path = row.invoiceLogoPath;
  const version = path && versionedLogo(path, "biz-" + businessId) ? hashPayload(row) : null;
  return { logo: {present: !!path, version}, path, name: row.name, updatedAt: row.updatedAt };
}

export async function invoiceLogoPlan(db: Tx, me: Membership,
  change: Extract<BusinessChange,{ operation: "removeInvoiceLogo" }>): Promise<AccountPlan> {
  const businessId = owner(me);
  const {logo, path, name, updatedAt} = await invoiceLogoState(db, businessId);
  if (!path || change.version !== logo.version || !safeActivityInput(name)) throw new Error();
  const live = process.env.VERCEL_ENV === "production" && await isMcpDeliveryLive();
  return {
    heading: "Remove your invoice logo",
    rows: [{label: "Business", value: name}],
    bodyLabel: "Effect",
    body: "Remove the logo from client invoices generated from now on. Keep the layout, amounts and schedule unchanged. " +
      (live ? "TSP will also try to delete the stored image." : "Storage cleanup is held for testing."),
    state: { businessId, version: logo.version, live },
    apply: async () => {
      const {count} = await db.progressionBusiness.updateMany({
        where: {id: businessId, isTsp: false, mcpEnabled: true, updatedAt, invoiceLogoPath: path},
        data: {invoiceLogoPath: null},
      });
      if (count !== 1) throw new Error();
      return {paths: [["/agent/settings/invoices"], ["/agent/settings/business"]], removedLogo: {path, live}};
    },
  };
}

export async function invoiceSettings(db: Tx, me: Membership) {
  const id = owner(me);
  const { writable, settings } = await invoiceChoices(db, id);
  const { logo } = await invoiceLogoState(db, id);
  return { invoiceSettings: { ...settings, canEditLayout: writable, logo } };
}

type Option = Extract<BusinessChange, { operation: "invoiceOption" }>;
const labels = {
  billAtCompletion: "Month to invoice sales", invoiceAutoMonthly: "Send automatically on the 1st",
  invoiceRemindDayBefore: "Remind the day before completion", template: "Invoice template", font: "Font",
  brandColor: "Brand colour", logoEnabled: "Show logo", showSalePrice: "Show sale price",
  showExchangeDate: "Show exchange date",
};

function consequence({ field, value }: Option["option"], automatic: boolean) {
  if (field === "invoiceAutoMonthly") return value
    ? "On the first of each month TSP can issue and email the previous month’s unissued invoices to eligible client agencies. This continues until switched off."
    : "Stop future automatic monthly invoices. You can still send manually.";
  if (field === "invoiceRemindDayBefore") return value
    ? "TSP can email client agencies the day before a sale is due to complete. This continues until switched off."
    : "Stop future day-before-completion reminders to client agencies.";
  if (field === "billAtCompletion") return "Change which month sales are included in when preparing client invoices. Check sales spanning different months. The agreed fee stays the same.";
  return "Change the layout used to prepare client invoices." + (automatic ? " Automatic monthly sending is on." : "");
}

export async function invoiceOptionPlan(db: Tx, me: Membership, change: Option): Promise<AccountPlan> {
  const { option } = invoiceOption.parse(change);
  const businessId = owner(me);
  const { version, writable, settings } = await invoiceChoices(db, businessId);
  const { field, value } = option;
  const before = settings[field];
  const isFlag = field === "invoiceAutoMonthly" || field === "invoiceRemindDayBefore" || field === "billAtCompletion";
  if ((!writable && !isFlag) || before === value) throw new Error();
  const show = (v: string | boolean) => field === "billAtCompletion" ? v ? "Completion" : "Exchange"
    : typeof v === "boolean" ? v ? "On" : "Off" : v;
  if (field === "brandColor" && before.toString().toLowerCase() === String(value).toLowerCase()) throw new Error();
  return {
    heading: "Change a client invoice setting?",
    state: { businessId, version, settings, option },
    rows: [
      { label: "Setting", value: labels[field] },
      { label: "Current", value: show(before) }, { label: "Proposed", value: show(value) },
      { label: "Effect", value: consequence(option, settings.invoiceAutoMonthly) },
      { label: "Timing", value: "Saving this setting sends nothing now. It cannot stop a run already in progress." },
    ],
    apply: async () => {
      // For flags use static column names. Never accept SQL or a JSON path from chat.
      const patch = field === "billAtCompletion" ? Prisma.sql`"billAtCompletion" = ${value}`
        : field === "invoiceAutoMonthly" ? Prisma.sql`"invoiceAutoMonthly" = ${value}`
        : field === "invoiceRemindDayBefore" ? Prisma.sql`"invoiceRemindDayBefore" = ${value}`
        : Prisma.sql`"invoiceDesign" = COALESCE(NULLIF("invoiceDesign",'null'::jsonb),'{}'::jsonb)
            || ${JSON.stringify({ [field]: value })}::jsonb`;
      const count = await db.$executeRaw`UPDATE "ProgressionBusiness" SET ${patch}, "updatedAt" = CURRENT_TIMESTAMP
        WHERE id = ${businessId} AND NOT "isTsp" AND "mcpEnabled" AND xmin::text = ${version}`;
      if (count !== 1) throw new Error();
      return { paths: [["/agent/settings/business"], ["/agent/settings/invoices"]] };
    },
  };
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
