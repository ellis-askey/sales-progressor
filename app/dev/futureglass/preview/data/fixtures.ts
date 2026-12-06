// fixtures.ts — the coherent fictional agency the combined preview runs on.
//
// ONE simulated estate agency ("Horizon Residential"), its team, pipeline,
// chains, reminders, communications and activity. Every preview page consumes
// THIS data through the preview store (state/preview-context.tsx), so a change
// in one place (complete a milestone, snooze a reminder, send an update, add a
// sale) is reflected everywhere — exactly as the real app behaves, but entirely
// in-memory and incapable of touching production (Law 20: no real names/data;
// all people, firms and addresses here are invented).
//
// Shapes are faithful to the real Prisma models (PropertyTransaction, Contact,
// ReminderLog/ChaseTask, MilestoneDefinition/Completion, PropertyChain/ChainLink,
// OutboundMessage) but trimmed to the fields the previewed pages actually use.
// Money is in pence throughout, matching production.

export type FileStatus = "active" | "on_hold" | "completed" | "withdrawn";
export type ServiceType = "self" | "outsourced";
export type Tenure = "freehold" | "leasehold" | "share_of_freehold";
export type PurchaseType = "mortgage" | "cash" | "cash_from_proceeds";
export type RiskLevel = "none" | "watch" | "at_risk" | "gone_quiet";
export type Side = "vendor" | "purchaser";
export type StageKey = "offer" | "legals" | "enquiries" | "searches" | "report" | "exchange" | "completion";

export type Person = { name: string; phone?: string; email?: string; isPrincipal?: boolean };
export type Tone = "neutral" | "info" | "warn" | "risk" | "ok";

export type Milestone = {
  code: string;
  name: string;
  side: Side;
  state: "done" | "current" | "todo";
  date?: string; // ISO; present when done or scheduled
  responsible?: "client" | "solicitor" | null;
};

export type ReminderState = "escalated" | "overdue" | "due_today" | "upcoming";
export type Reminder = {
  id: string;
  fileId: string;
  name: string;
  milestoneCode: string;
  side: Side;
  due: string; // ISO date
  state: ReminderState;
  responsible: "client" | "solicitor" | null;
  chased: number; // times chased
  autopilot?: boolean;
  snoozedUntil?: string | null;
};

export type ActivityKind = "milestone" | "note" | "reply" | "update" | "audit" | "document";
export type ActivityItem = {
  id: string;
  fileId: string;
  kind: ActivityKind;
  who: "agent" | "client" | "solicitor" | "system";
  side: Side | null;
  title: string;
  body?: string;
  at: string; // ISO datetime
  visibleToClient?: boolean;
  unread?: boolean;
};

export type Enquiry = { id: string; fileId: string; summary: string; raised: boolean; replied: boolean; ageDays: number };
export type Doc = { id: string; fileId: string; name: string; kind: string; side: Side | "shared"; at: string };
export type StickyNote = { id: string; fileId?: string; text: string; colour: string };

export type ChainNode = {
  id: string;
  position: number; // 0 = bottom (first buyer), higher = upward
  role: "this" | "onward" | "below";
  address: string;
  agencyName: string;
  fileId?: string; // set if it's a claimed real file in this agency
  health: RiskLevel;
  stageLabel: string;
  exchangeReady: boolean;
  stub?: boolean;
  people?: string;
};
export type Chain = { id: string; name: string; status: "active" | "complete"; nodes: ChainNode[] };

export type Agent = { id: string; name: string; initials: string; role: "director" | "negotiator" | "progressor"; colour: string };

export type PropertyFile = {
  id: string;
  ref: string;
  line1: string;
  town: string;
  postcode: string;
  status: FileStatus;
  stage: StageKey;
  stageLabel: string;
  progress: number; // 0..100
  serviceType: ServiceType;
  tenure: Tenure;
  purchaseType: PurchaseType;
  pricePence: number;
  feePence: number;
  feePercent?: number;
  createdAt: string;
  expectedExchange?: string | null;
  completionDate?: string | null;
  exchangedAt?: string | null;
  withdrawnAt?: string | null;
  withdrawnReason?: string;
  soldForPence?: number | null;
  assignedTo: string; // agent id
  progressor?: string | null; // agent id (outsourced)
  photoHue: number; // deterministic thumbnail hue
  health: {
    risk: RiskLevel;
    onTrack: boolean;
    overdueTasks: number;
    escalatedTasks: number;
    lastActivityAt: string;
    lastActivityLabel: string;
    nextStep: { text: string; tone: Tone };
    daysStuckOnMilestone?: number;
    pace: "ahead" | "on_track" | "slipping" | "stalled";
  };
  vendors: Person[];
  purchasers: Person[];
  solicitors: { vendorFirm?: string; vendorContact?: string; purchaserFirm?: string; purchaserContact?: string };
  chainId?: string | null;
  milestones: Milestone[];
  notes: StickyNote[];
};

// ── Team ─────────────────────────────────────────────────────────────────────
export const AGENTS: Agent[] = [
  { id: "a-alex", name: "Alex Morgan", initials: "AM", role: "director", colour: "#FF6B4A" },
  { id: "a-priya", name: "Priya Shah", initials: "PS", role: "negotiator", colour: "#2f6cae" },
  { id: "a-dan", name: "Dan Okafor", initials: "DO", role: "negotiator", colour: "#0e8a8a" },
  { id: "a-ruth", name: "Ruth Elliott", initials: "RE", role: "progressor", colour: "#8a6d3b" },
];

export const AGENCY = { name: "Horizon Residential", sub: "Sales progression", town: "Harrow" };

// ── The current signed-in simulated user (director) ───────────────────────────
export const PREVIEW_USER = { name: "Alex Morgan", email: "alex@horizonresidential.co.uk", role: "Director", image: "" };

const SOLICITORS = ["Oakfield Legal", "Bramley & Co", "Marsh & Hartley", "Pennington Law", "Clearwater Conveyancing", "Dalton Reeve LLP"];

// Milestone template — a compact, faithful VM*/PM* ladder for one sale.
function ladder(stage: StageKey): Milestone[] {
  const steps: { code: string; name: string; side: Side; resp?: "client" | "solicitor" | null }[] = [
    { code: "VM01", name: "Memo of sale issued", side: "vendor", resp: null },
    { code: "VM05", name: "Vendor solicitor instructed", side: "vendor", resp: "client" },
    { code: "PM05", name: "Buyer solicitor instructed", side: "purchaser", resp: "client" },
    { code: "PM09", name: "Searches ordered", side: "purchaser", resp: "solicitor" },
    { code: "VM12", name: "Draft contracts issued", side: "vendor", resp: "solicitor" },
    { code: "PM14", name: "Enquiries raised", side: "purchaser", resp: "solicitor" },
    { code: "VM15", name: "Enquiries answered", side: "vendor", resp: "solicitor" },
    { code: "PM18", name: "Searches returned", side: "purchaser", resp: "solicitor" },
    { code: "PM20", name: "Mortgage offer issued", side: "purchaser", resp: "client" },
    { code: "PM24", name: "Deposit received", side: "purchaser", resp: "client" },
    { code: "VM18", name: "Contracts exchanged", side: "vendor", resp: "solicitor" },
    { code: "VM20", name: "Completion", side: "vendor", resp: "solicitor" },
  ];
  const order: StageKey[] = ["offer", "legals", "enquiries", "searches", "report", "exchange", "completion"];
  const reached = order.indexOf(stage);
  // map each milestone to an approximate stage gate
  const gate = [0, 1, 1, 3, 1, 2, 2, 3, 4, 5, 5, 6];
  let currentAssigned = false;
  return steps.map((s, i) => {
    const g = gate[i];
    let state: Milestone["state"] = "todo";
    if (g < reached) state = "done";
    else if (g === reached && !currentAssigned) { state = "current"; currentAssigned = true; }
    else if (g === reached) state = "done";
    return { code: s.code, name: s.name, side: s.side, state, responsible: s.resp ?? null };
  });
}

const STAGE_LABEL: Record<StageKey, string> = {
  offer: "Offer accepted",
  legals: "Legals underway",
  enquiries: "Enquiries",
  searches: "Searches",
  report: "Report on title",
  exchange: "Ready to exchange",
  completion: "Completing",
};
const STAGE_PROGRESS: Record<StageKey, number> = { offer: 8, legals: 24, enquiries: 42, searches: 58, report: 72, exchange: 88, completion: 96 };

type Seed = {
  ref: string; line1: string; town: string; postcode: string;
  status?: FileStatus; stage?: StageKey; service?: ServiceType; tenure?: Tenure; purchase?: PurchaseType;
  price: number; feePct?: number; assigned?: string; progressor?: string; risk?: RiskLevel;
  vendors: Person[]; purchasers: Person[]; solV?: number; solP?: number; chainId?: string;
  exch?: string; comp?: string; exchanged?: string; soldFor?: number; withdrawn?: string; reason?: string;
  daysSinceActivity?: number; next?: { text: string; tone: Tone };
};

const DAY = 86400000;
// Fixed "today" anchor for deterministic relative dates in the preview.
export const TODAY = "2026-12-07T09:00:00.000Z";
const T0 = Date.parse(TODAY);
const iso = (deltaDays: number) => new Date(T0 + deltaDays * DAY).toISOString();
const dstr = (deltaDays: number) => iso(deltaDays).slice(0, 10);

const SEEDS: Seed[] = [
  { ref: "HR-1041", line1: "14 Maple Court", town: "Pinner", postcode: "HA5 3QP", stage: "exchange", price: 625000, feePct: 1.1,
    assigned: "a-alex", risk: "none", vendors: [{ name: "Tom Hughes", phone: "07700 900181", email: "tom.hughes@example.com", isPrincipal: true }],
    purchasers: [{ name: "Sarah Mitchell", phone: "07700 900114", email: "sarah.m@example.com", isPrincipal: true }], solV: 0, solP: 1, chainId: "ch-maple",
    exch: dstr(2), comp: dstr(16), next: { text: "Confirm exchange date with both solicitors", tone: "info" } },
  { ref: "HR-1039", line1: "8 Harbour View", town: "Northwood", postcode: "HA6 2DL", stage: "enquiries", price: 845000, feePct: 1.0,
    assigned: "a-priya", risk: "watch", vendors: [{ name: "Grace Bellamy", email: "grace.b@example.com", isPrincipal: true }],
    purchasers: [{ name: "Daniel Price", phone: "07700 900212", isPrincipal: true }], solV: 2, solP: 3, chainId: "ch-maple",
    daysSinceActivity: 4, next: { text: "Chase enquiries raised with buyer's solicitor", tone: "warn" } },
  { ref: "HR-1036", line1: "Flat 2, Elm House", town: "Harrow", postcode: "HA1 1BB", stage: "searches", price: 312000, feePct: 1.25,
    assigned: "a-dan", risk: "at_risk", tenure: "leasehold", vendors: [{ name: "Marcus Flynn", isPrincipal: true }],
    purchasers: [{ name: "Aisha Rahman", phone: "07700 900345", email: "aisha.r@example.com", isPrincipal: true }], solV: 4, solP: 5,
    daysSinceActivity: 9, next: { text: "Management pack outstanding — escalate to freeholder", tone: "risk" } },
  { ref: "HR-1044", line1: "23 Beech Grove", town: "Ruislip", postcode: "HA4 7AT", stage: "legals", price: 540000, feePct: 1.0,
    assigned: "a-priya", risk: "none", vendors: [{ name: "Oliver & Kate Dunn", isPrincipal: true }],
    purchasers: [{ name: "James Carter", email: "j.carter@example.com", isPrincipal: true }], solV: 1, solP: 0,
    next: { text: "Awaiting buyer's solicitor instruction", tone: "neutral" } },
  { ref: "HR-1021", line1: "5 Willow Lane", town: "Eastcote", postcode: "HA4 9TN", stage: "report", price: 720000, feePct: 1.15,
    assigned: "a-alex", risk: "gone_quiet", vendors: [{ name: "Helena Voss", isPrincipal: true }],
    purchasers: [{ name: "Nathan Cole", phone: "07700 900500", isPrincipal: true }], solV: 3, solP: 2, chainId: "ch-willow",
    daysSinceActivity: 12, next: { text: "No reply for 12 days — call the buyer directly", tone: "risk" } },
  { ref: "HR-1052", line1: "77 Kingsway", town: "Wembley", postcode: "HA9 8EN", stage: "offer", price: 410000, feePct: 1.3,
    assigned: "a-dan", service: "outsourced", progressor: "a-ruth", risk: "none", vendors: [{ name: "Priscilla Adeyemi", isPrincipal: true }],
    purchasers: [{ name: "Leon Baptiste", email: "leon.b@example.com", isPrincipal: true }], solV: 5, solP: 4,
    next: { text: "Issue memo of sale and instruct solicitors", tone: "neutral" } },
  { ref: "HR-1048", line1: "12 Oakmead Road", town: "Stanmore", postcode: "HA7 2JL", stage: "searches", price: 968000, feePct: 0.95,
    assigned: "a-alex", risk: "watch", vendors: [{ name: "The Harwood Estate", isPrincipal: true }],
    purchasers: [{ name: "Ravi & Meera Nair", phone: "07700 900771", isPrincipal: true }], solV: 0, solP: 3, chainId: "ch-willow",
    daysSinceActivity: 5, next: { text: "Local search delayed at council — monitor", tone: "warn" } },
  { ref: "HR-1033", line1: "3 Sycamore Close", town: "Harrow", postcode: "HA2 0RR", stage: "exchange", price: 455000, feePct: 1.2,
    assigned: "a-priya", risk: "none", vendors: [{ name: "Deborah Lane", isPrincipal: true }],
    purchasers: [{ name: "Callum Stewart", email: "c.stewart@example.com", isPrincipal: true }], solV: 2, solP: 1,
    exch: dstr(5), comp: dstr(26), next: { text: "Buyer to return signed contract", tone: "info" } },
  { ref: "HR-1009", line1: "40 Priory Gardens", town: "Pinner", postcode: "HA5 1EF", status: "on_hold", stage: "enquiries", price: 389000, feePct: 1.1,
    assigned: "a-dan", risk: "watch", vendors: [{ name: "Frank Mercer", isPrincipal: true }],
    purchasers: [{ name: "Ivy Chen", isPrincipal: true }], solV: 4, solP: 5,
    next: { text: "On hold — buyer arranging finance, review 18 Dec", tone: "neutral" } },
  { ref: "HR-0998", line1: "Flat 9, Regent House", town: "Harrow", postcode: "HA1 2TR", status: "on_hold", stage: "legals", price: 268000, feePct: 1.25,
    assigned: "a-priya", tenure: "leasehold", risk: "none", vendors: [{ name: "Sandra Hill", isPrincipal: true }],
    purchasers: [{ name: "Omar Said", isPrincipal: true }], solV: 1, solP: 2,
    next: { text: "On hold — awaiting probate, review 7 Jan", tone: "neutral" } },
  { ref: "HR-0981", line1: "18 Chestnut Avenue", town: "Ruislip", postcode: "HA4 6QD", status: "completed", stage: "completion", price: 575000, feePct: 1.0,
    assigned: "a-alex", risk: "none", vendors: [{ name: "Gordon Pryce", isPrincipal: true }],
    purchasers: [{ name: "Elena Marsh", isPrincipal: true }], solV: 0, solP: 1, exchanged: dstr(-21), comp: dstr(-3), soldFor: 575000 },
  { ref: "HR-0975", line1: "2 Hillcrest Terrace", town: "Stanmore", postcode: "HA7 4BX", status: "completed", stage: "completion", price: 690000, feePct: 1.1,
    assigned: "a-priya", risk: "none", vendors: [{ name: "The Ashby Family", isPrincipal: true }],
    purchasers: [{ name: "Victor Nwosu", isPrincipal: true }], solV: 3, solP: 2, exchanged: dstr(-30), comp: dstr(-7), soldFor: 702000 },
  { ref: "HR-0960", line1: "31 Brookside", town: "Eastcote", postcode: "HA4 8PH", status: "withdrawn", stage: "enquiries", price: 334000, feePct: 1.2,
    assigned: "a-dan", risk: "none", vendors: [{ name: "Patricia Dowd", isPrincipal: true }],
    purchasers: [{ name: "Withdrawn buyer", isPrincipal: true }], solV: 5, solP: 4, withdrawn: dstr(-11), reason: "Buyer pulled out after survey" },
];

// Pad the busy agency to a realistic size with deterministic extra files.
const PAD_STREETS = ["Ashford Road", "Denholme Close", "Fernbank Avenue", "Grangewood", "Larchfield Way", "Pinewood Rise", "Rosemont Drive", "Templeton Mews", "Verity Place", "Wychwood Gardens", "Ferndale Road", "Birchall Court"];
const PAD_TOWNS: [string, string][] = [["Pinner", "HA5"], ["Harrow", "HA1"], ["Ruislip", "HA4"], ["Northwood", "HA6"], ["Stanmore", "HA7"], ["Wembley", "HA9"]];
const PAD_STAGES: StageKey[] = ["offer", "legals", "enquiries", "searches", "report", "exchange"];
const PAD_RISK: RiskLevel[] = ["none", "none", "watch", "none", "at_risk", "none", "gone_quiet", "watch"];
const PAD_VENDORS = ["Claire Bishop", "Henry Underwood", "Sofia Rossi", "Malik Johnson", "Teresa Quinn", "Gavin Reid", "Nadia Farouk", "Peter Lund", "Rachel Forbes", "Simon Blake", "Yara Haddad", "Colin Webb"];
const PAD_BUYERS = ["Jake Dawson", "Amira Khan", "Ben Collier", "Hana Suzuki", "Isaac Levy", "Lucy Nolan", "Theo Marsh", "Zara Ali", "Ewan Grant", "Maya Patel", "Rory Fisher", "Dina Popa"];

function padFiles(n: number): Seed[] {
  const out: Seed[] = [];
  for (let i = 0; i < n; i++) {
    const [town, pc] = PAD_TOWNS[i % PAD_TOWNS.length];
    const stage = PAD_STAGES[i % PAD_STAGES.length];
    const risk = PAD_RISK[i % PAD_RISK.length];
    const price = 285000 + ((i * 37) % 70) * 10000;
    out.push({
      ref: `HR-1${(100 + i).toString()}`,
      line1: `${(i * 7) % 90 + 4} ${PAD_STREETS[i % PAD_STREETS.length]}`,
      town, postcode: `${pc} ${((i * 3) % 9) + 1}${["AB", "DE", "FG", "HJ", "LN", "PQ"][i % 6]}`,
      stage, price, feePct: [0.95, 1.0, 1.1, 1.2, 1.25][i % 5],
      assigned: AGENTS[i % 3].id, service: i % 6 === 0 ? "outsourced" : "self", progressor: i % 6 === 0 ? "a-ruth" : undefined,
      risk, vendors: [{ name: PAD_VENDORS[i % PAD_VENDORS.length], isPrincipal: true }],
      purchasers: [{ name: PAD_BUYERS[i % PAD_BUYERS.length], isPrincipal: true }],
      solV: i % SOLICITORS.length, solP: (i + 2) % SOLICITORS.length,
      daysSinceActivity: risk === "gone_quiet" ? 14 : risk === "at_risk" ? 8 : (i % 5),
      next: { text: "Awaiting next solicitor action", tone: risk === "at_risk" || risk === "gone_quiet" ? "warn" : "neutral" },
    });
  }
  return out;
}

function buildFile(s: Seed, idx: number): PropertyFile {
  const stage = s.stage ?? "legals";
  const status = s.status ?? "active";
  const risk = s.risk ?? "none";
  const days = s.daysSinceActivity ?? 1;
  const pace: PropertyFile["health"]["pace"] =
    risk === "gone_quiet" ? "stalled" : risk === "at_risk" ? "slipping" : stage === "exchange" ? "ahead" : "on_track";
  const feePct = s.feePct ?? 1.1;
  return {
    id: `file-${s.ref}`,
    ref: s.ref,
    line1: s.line1,
    town: s.town,
    postcode: s.postcode,
    status,
    stage,
    stageLabel: status === "completed" ? "Completed" : status === "withdrawn" ? "Withdrawn" : status === "on_hold" ? "On hold" : STAGE_LABEL[stage],
    progress: status === "completed" ? 100 : STAGE_PROGRESS[stage],
    serviceType: s.service ?? "self",
    tenure: s.tenure ?? "freehold",
    purchaseType: s.purchase ?? "mortgage",
    pricePence: s.price * 100,
    feePence: Math.round(s.price * 100 * (feePct / 100)),
    feePercent: feePct,
    createdAt: iso(-40 - idx),
    expectedExchange: s.exch ?? (status === "active" ? dstr(10 + (idx % 20)) : null),
    completionDate: s.comp ?? null,
    exchangedAt: s.exchanged ?? null,
    withdrawnAt: s.withdrawn ?? null,
    withdrawnReason: s.reason,
    soldForPence: s.soldFor ? s.soldFor * 100 : null,
    assignedTo: s.assigned ?? "a-alex",
    progressor: s.progressor ?? null,
    photoHue: (idx * 47) % 360,
    health: {
      risk,
      onTrack: risk === "none",
      overdueTasks: risk === "at_risk" ? 2 : risk === "gone_quiet" ? 1 : risk === "watch" ? 1 : 0,
      escalatedTasks: risk === "at_risk" ? 1 : 0,
      lastActivityAt: iso(-days),
      lastActivityLabel: days === 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`,
      nextStep: s.next ?? { text: "Awaiting next action", tone: "neutral" },
      daysStuckOnMilestone: risk === "at_risk" || risk === "gone_quiet" ? days : undefined,
      pace,
    },
    vendors: s.vendors,
    purchasers: s.purchasers,
    solicitors: {
      vendorFirm: SOLICITORS[s.solV ?? 0],
      vendorContact: ["A. Okafor", "L. Bramley", "M. Hartley", "S. Pennington", "C. Rivers", "D. Reeve"][s.solV ?? 0],
      purchaserFirm: SOLICITORS[s.solP ?? 1],
      purchaserContact: ["A. Okafor", "L. Bramley", "M. Hartley", "S. Pennington", "C. Rivers", "D. Reeve"][s.solP ?? 1],
    },
    chainId: s.chainId ?? null,
    milestones: ladder(stage),
    notes: idx % 5 === 0 ? [{ id: `n-${s.ref}`, text: "Vendor prefers updates by phone, not email.", colour: "#FFE8A3" }] : [],
  };
}

export const FILES: PropertyFile[] = [...SEEDS, ...padFiles(18)].map(buildFile);

export const displayAddress = (f: PropertyFile) => `${f.line1}, ${f.town} ${f.postcode}`;

// ── Chains ─────────────────────────────────────────────────────────────────
export const CHAINS: Chain[] = [
  {
    id: "ch-maple", name: "14 Maple Court chain", status: "active",
    nodes: [
      { id: "cm-0", position: 0, role: "below", address: "First-time buyer", agencyName: "No onward purchase", health: "none", stageLabel: "Proceedable", exchangeReady: true, stub: true, people: "Cash buyer" },
      { id: "cm-1", position: 1, role: "this", address: "14 Maple Court, Pinner", agencyName: "Horizon Residential", fileId: "file-HR-1041", health: "none", stageLabel: "Ready to exchange", exchangeReady: true },
      { id: "cm-2", position: 2, role: "onward", address: "8 Harbour View, Northwood", agencyName: "Horizon Residential", fileId: "file-HR-1039", health: "watch", stageLabel: "Enquiries", exchangeReady: false },
      { id: "cm-3", position: 3, role: "onward", address: "Rosewood Fields (new build)", agencyName: "Bellway Homes", health: "none", stageLabel: "Awaiting completion", exchangeReady: true, stub: true, people: "Developer" },
    ],
  },
  {
    id: "ch-willow", name: "5 Willow Lane chain", status: "active",
    nodes: [
      { id: "cw-0", position: 0, role: "below", address: "Flat 14, Dcovecote Mews", agencyName: "Marsh & Finch", health: "at_risk", stageLabel: "Solicitor unresponsive", exchangeReady: false, stub: true, people: "Mr & Mrs Idris" },
      { id: "cw-1", position: 1, role: "this", address: "5 Willow Lane, Eastcote", agencyName: "Horizon Residential", fileId: "file-HR-1021", health: "gone_quiet", stageLabel: "Report on title", exchangeReady: false },
      { id: "cw-2", position: 2, role: "onward", address: "12 Oakmead Road, Stanmore", agencyName: "Horizon Residential", fileId: "file-HR-1048", health: "watch", stageLabel: "Searches", exchangeReady: false },
    ],
  },
];

export type { Seed };
