// Sample data for the /dev progression-billing suite prototype. Fictional
// business + client agencies + sales, with invoices across every status. Pure
// static fixtures — no DB, no Stripe. Mirrors the shape of the real System C
// business→client invoice (per-sale lines off a per-client rate card + VAT) so
// the prototype is faithful to the existing engine.

export type InvoiceStatus = "draft" | "sent" | "paid" | "overdue";

export type Sale = {
  id: string;
  address: string;
  town: string;
  exchangedOn: string; // ISO date
  completedOn: string | null; // ISO date or null (not yet completed)
  salePricePence: number;
  feePence: number;
};

export type Invoice = {
  id: string;
  number: string; // e.g. "INV-0042"
  clientId: string;
  periodLabel: string; // "November 2026"
  status: InvoiceStatus;
  issuedOn: string | null;
  dueOn: string | null;
  paidOn: string | null;
  sales: Sale[];
};

export type Client = {
  id: string;
  name: string;
  contactName: string;
  contactEmail: string;
  address: string[];
  ratePerSalePence: number;
};

export type ScheduleMode = "monthly" | "exchange" | "completion";

export type Business = {
  name: string;
  tagline: string;
  brandColor: string;
  initials: string;
  vatRegistered: boolean;
  vatNumber: string;
  vatRateBps: number; // 2000 = 20%
  address: string[];
  email: string;
  phone: string;
  bank: { name: string; sortCode: string; account: string };
  paymentTermsDays: number;
  schedule: ScheduleMode;
  remindDayBeforeCompletion: boolean;
  clickToPay: boolean;
};

export const BUSINESS: Business = {
  name: "Akeman Progression",
  tagline: "Sales progression, handled.",
  brandColor: "#0E7490",
  initials: "AP",
  vatRegistered: true,
  vatNumber: "GB 418 2275 60",
  vatRateBps: 2000,
  address: ["Unit 4, The Granary", "Berkhamsted", "HP4 2DW"],
  email: "accounts@akemanprogression.co.uk",
  phone: "01442 555 019",
  bank: { name: "Akeman Progression Ltd", sortCode: "04-00-72", account: "47192255" },
  paymentTermsDays: 14,
  schedule: "monthly",
  remindDayBeforeCompletion: true,
  clickToPay: true,
};

export const CLIENTS: Client[] = [
  { id: "c-bridgefield", name: "Bridgefield Estates", contactName: "Priya Nandra", contactEmail: "accounts@bridgefield.co.uk", address: ["12 High Street", "Tring", "HP23 4AB"], ratePerSalePence: 30000 },
  { id: "c-hartwell", name: "Hartwell & Co", contactName: "James Hartwell", contactEmail: "finance@hartwellandco.co.uk", address: ["3 Market Square", "Aylesbury", "HP20 1TN"], ratePerSalePence: 27500 },
  { id: "c-marlow", name: "Marlow Residential", contactName: "Dani Okafor", contactEmail: "pay@marlowres.co.uk", address: ["88 Station Road", "Hemel Hempstead", "HP1 1EX"], ratePerSalePence: 32500 },
];

function sale(id: string, address: string, town: string, exchangedOn: string, completedOn: string | null, salePricePence: number, feePence: number): Sale {
  return { id, address, town, exchangedOn, completedOn, salePricePence, feePence };
}

export const INVOICES: Invoice[] = [
  // Bridgefield — this month building (draft), last month paid
  {
    id: "i-1", number: "INV-0042", clientId: "c-bridgefield", periodLabel: "November 2026", status: "draft",
    issuedOn: null, dueOn: null, paidOn: null,
    sales: [
      sale("s1", "14 Maple Avenue", "Berkhamsted", "2026-11-06", null, 42500000, 30000),
      sale("s2", "3 Canal Wharf", "Apsley", "2026-11-12", null, 31500000, 30000),
      sale("s3", "9 Shootersway", "Berkhamsted", "2026-11-19", null, 58000000, 30000),
    ],
  },
  {
    id: "i-2", number: "INV-0039", clientId: "c-bridgefield", periodLabel: "October 2026", status: "paid",
    issuedOn: "2026-11-01", dueOn: "2026-11-15", paidOn: "2026-11-09",
    sales: [
      sale("s4", "22 Gossoms End", "Berkhamsted", "2026-10-03", "2026-10-28", 37500000, 30000),
      sale("s5", "1 Castle Hill", "Berkhamsted", "2026-10-09", "2026-10-30", 61000000, 30000),
      sale("s6", "47 Kings Road", "Tring", "2026-10-14", "2026-11-04", 29500000, 30000),
      sale("s7", "8 Mortimer Hill", "Tring", "2026-10-22", "2026-11-11", 44000000, 30000),
    ],
  },
  // Hartwell — this month sent (awaiting), last month overdue
  {
    id: "i-3", number: "INV-0041", clientId: "c-hartwell", periodLabel: "November 2026", status: "sent",
    issuedOn: "2026-11-24", dueOn: "2026-12-08", paidOn: null,
    sales: [
      sale("s8", "5 Walton Street", "Aylesbury", "2026-11-04", null, 33500000, 27500),
      sale("s9", "71 Oxford Road", "Aylesbury", "2026-11-17", null, 28000000, 27500),
    ],
  },
  {
    id: "i-4", number: "INV-0038", clientId: "c-hartwell", periodLabel: "October 2026", status: "overdue",
    issuedOn: "2026-11-01", dueOn: "2026-11-15", paidOn: null,
    sales: [
      sale("s10", "16 Buckingham Street", "Aylesbury", "2026-10-02", "2026-10-24", 39000000, 27500),
      sale("s11", "2 Friarage Passage", "Aylesbury", "2026-10-11", "2026-11-02", 25500000, 27500),
      sale("s12", "90 Tring Road", "Aylesbury", "2026-10-20", "2026-11-09", 31000000, 27500),
    ],
  },
  // Marlow — this month sent, last month paid
  {
    id: "i-5", number: "INV-0040", clientId: "c-marlow", periodLabel: "November 2026", status: "sent",
    issuedOn: "2026-11-24", dueOn: "2026-12-08", paidOn: null,
    sales: [
      sale("s13", "4 Marlowes", "Hemel Hempstead", "2026-11-10", null, 36500000, 32500),
    ],
  },
  {
    id: "i-6", number: "INV-0037", clientId: "c-marlow", periodLabel: "October 2026", status: "paid",
    issuedOn: "2026-11-01", dueOn: "2026-11-15", paidOn: "2026-11-13",
    sales: [
      sale("s14", "31 Leighton Buzzard Road", "Hemel Hempstead", "2026-10-07", "2026-10-29", 41000000, 32500),
      sale("s15", "12 Boxted Road", "Hemel Hempstead", "2026-10-18", "2026-11-06", 27500000, 32500),
    ],
  },
];

// ── helpers ──────────────────────────────────────────────────────────────────

export function clientById(id: string): Client {
  return CLIENTS.find((c) => c.id === id) ?? CLIENTS[0];
}

export function invoiceTotals(inv: Invoice, business: Business): { subtotal: number; vat: number; total: number } {
  const subtotal = inv.sales.reduce((s, x) => s + x.feePence, 0);
  const vat = business.vatRegistered ? Math.round((subtotal * business.vatRateBps) / 10000) : 0;
  return { subtotal, vat, total: subtotal + vat };
}

export function money(pence: number): string {
  return `£${(pence / 100).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export const STATUS_META: Record<InvoiceStatus, { label: string; tone: "muted" | "info" | "success" | "danger" }> = {
  draft: { label: "Draft", tone: "muted" },
  sent: { label: "Awaiting payment", tone: "info" },
  paid: { label: "Paid", tone: "success" },
  overdue: { label: "Overdue", tone: "danger" },
};

// ── Invoice design (what the business customises) ─────────────────────────────

export type InvoiceTemplate = "classic" | "modern" | "minimal";

export type InvoiceDesign = {
  template: InvoiceTemplate;
  brandColor: string;
  font: "sans" | "serif";
  logoEnabled: boolean;
  logoDataUrl: string | null; // uploaded logo image; null → monogram tile
  showTagline: boolean;
  showSalePrice: boolean;
  showCompletionDate: boolean;
  showBank: boolean;
  showTerms: boolean;
  title: string; // the big word, e.g. "INVOICE"
  message: string; // a custom note / thank-you line
};

export const DEFAULT_DESIGN: InvoiceDesign = {
  template: "classic",
  brandColor: BUSINESS.brandColor,
  font: "sans",
  logoEnabled: true,
  logoDataUrl: null,
  showTagline: true,
  showSalePrice: true,
  showCompletionDate: true,
  showBank: true,
  showTerms: true,
  title: "INVOICE",
  message: "Thank you — it's a pleasure progressing your sales.",
};

export const INVOICE_FONT: Record<InvoiceDesign["font"], string> = {
  sans: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", Times, serif',
};

export const TEMPLATE_LABELS: Record<InvoiceTemplate, { label: string; note: string }> = {
  classic: { label: "Classic", note: "Hairline brand bar, logo left" },
  modern: { label: "Modern", note: "Bold colour header block" },
  minimal: { label: "Minimal", note: "Monochrome, lots of air" },
};
