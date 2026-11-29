// lib/mcp/synthetic/fixtures.ts
//
// SYNTHETIC data for the Connected-Intelligence MCP foundation (Phase 03 /
// package P-D). Two fictitious agencies, users of different roles, a TSP
// progressor with an assigned file, and a shared chain link. NO real client
// data, NO database — these are plain in-memory objects. The MCP synthetic
// server reads ONLY from here; it has no Prisma client and cannot reach any
// real records.
//
// Each sale carries the exact fields the real isolation check needs
// (`agencyId`, `assignedUserId`, `progressionBusinessId`, `id`) so the REAL
// `canReadTransaction` logic (lib/security/access-scope.ts) decides visibility
// — see lib/mcp/scope.ts. The remaining fields are the minimised, production-
// shaped projection a read tool returns.
//
// Emails are @example.test so they can never match the founder/hybrid
// allowlists (lib/security/hybrid-emails.ts) — a synthetic principal can only
// ever resolve to a non-privileged scope.

export type SyntheticRole = "director" | "negotiator" | "sales_progressor";

export interface SyntheticUser {
  userId: string;
  name: string;
  email: string;
  role: SyntheticRole;
  agencyId: string; // "" for TSP internal staff, mirroring the real model
  progressionBusinessId: string | null;
  progressionBusinessRole: "owner" | "progressor" | null;
  canViewAllFiles: boolean;
}

export interface SyntheticParty {
  ref: string; // opaque reference (data minimisation — no raw identity)
  role: "vendor" | "purchaser";
  preferredName: string;
}

export interface SyntheticChainLink {
  position: number;
  addressLabel: string;
  connected: boolean; // whether that link is a connected TSP file
  thisSide: boolean; // is this the sale we're looking at
}

// Production-shaped projection of a sale. The four isolation fields up top are
// what `canReadTransaction` reads; everything else is the minimised display
// payload a tool returns.
export interface SyntheticSale {
  // ── isolation fields (consumed by the REAL canReadTransaction) ──
  id: string;
  agencyId: string;
  assignedUserId: string | null;
  progressionBusinessId: string | null;
  // ── display projection (minimised) ──
  saleRef: string;
  address: string;
  status: "active" | "completed" | "withdrawn";
  isDemo: boolean;
  stage: string; // human milestone summary
  currentMilestoneCode: string;
  nextAction: string;
  priceGBP: number;
  tenure: "freehold" | "leasehold";
  purchaseMethod: "mortgage" | "cash";
  parties: SyntheticParty[];
  chain: SyntheticChainLink[];
  updatedAt: string; // ISO; freshness signal
}

export const SYNTHETIC_AGENCIES: Record<string, { id: string; name: string }> = {
  "agency-a": { id: "agency-a", name: "Alderney & Co (synthetic)" },
  "agency-b": { id: "agency-b", name: "Brightwater Estates (synthetic)" },
};

export const SYNTHETIC_USERS: Record<string, SyntheticUser> = {
  "user-a-director": {
    userId: "user-a-director",
    name: "Dana Alderney",
    email: "dana.director@example.test",
    role: "director",
    agencyId: "agency-a",
    progressionBusinessId: null,
    progressionBusinessRole: null,
    canViewAllFiles: true,
  },
  "user-a-neg": {
    userId: "user-a-neg",
    name: "Niamh Negotiator",
    email: "niamh.neg@example.test",
    role: "negotiator",
    agencyId: "agency-a",
    progressionBusinessId: null,
    progressionBusinessRole: null,
    canViewAllFiles: true,
  },
  "user-b-director": {
    userId: "user-b-director",
    name: "Bruno Brightwater",
    email: "bruno.director@example.test",
    role: "director",
    agencyId: "agency-b",
    progressionBusinessId: null,
    progressionBusinessRole: null,
    canViewAllFiles: true,
  },
  // TSP internal progressor — agencyId "" , sees only files assigned to them.
  "user-tsp-prog": {
    userId: "user-tsp-prog",
    name: "Pat Progressor",
    email: "pat.progressor@example.test",
    role: "sales_progressor",
    agencyId: "",
    progressionBusinessId: null,
    progressionBusinessRole: null,
    canViewAllFiles: false,
  },
};

export const SYNTHETIC_SALES: SyntheticSale[] = [
  {
    id: "sale-a1",
    agencyId: "agency-a",
    assignedUserId: "user-tsp-prog", // outsourced to the TSP progressor
    progressionBusinessId: null,
    saleRef: "SALE-A1",
    address: "12 Oak Avenue, Alderford, AL1 2OA",
    status: "active",
    isDemo: false,
    stage: "Enquiries raised — awaiting replies from the seller's solicitor",
    currentMilestoneCode: "PM14",
    nextAction: "Chase the seller's solicitor for enquiry replies",
    priceGBP: 435000,
    tenure: "freehold",
    purchaseMethod: "mortgage",
    parties: [
      { ref: "VENDOR_A1", role: "vendor", preferredName: "Mr Okafor" },
      { ref: "PURCHASER_A1", role: "purchaser", preferredName: "Sophie" },
    ],
    chain: [
      { position: 1, addressLabel: "12 Oak Avenue", connected: true, thisSide: true },
      { position: 2, addressLabel: "88 Riverside Walk", connected: true, thisSide: false },
    ],
    updatedAt: "2026-11-26T09:12:00.000Z",
  },
  {
    id: "sale-a2",
    agencyId: "agency-a",
    assignedUserId: null, // self-managed by the agency
    progressionBusinessId: null,
    saleRef: "SALE-A2",
    address: "5 Maple Close, Alderford, AL3 4MC",
    status: "active",
    isDemo: false,
    stage: "Draft contract pack issued to the buyer's solicitor",
    currentMilestoneCode: "VM7",
    nextAction: "Awaiting the buyer's solicitor to raise enquiries",
    priceGBP: 289950,
    tenure: "leasehold",
    purchaseMethod: "cash",
    parties: [
      { ref: "VENDOR_A2", role: "vendor", preferredName: "The Hendersons" },
      { ref: "PURCHASER_A2", role: "purchaser", preferredName: "Mr Costa" },
    ],
    chain: [{ position: 1, addressLabel: "5 Maple Close", connected: true, thisSide: true }],
    updatedAt: "2026-11-25T16:40:00.000Z",
  },
  {
    id: "sale-b1",
    agencyId: "agency-b",
    assignedUserId: null,
    progressionBusinessId: null,
    saleRef: "SALE-B1",
    address: "88 Riverside Walk, Brightwater, BW2 9RW",
    status: "active",
    isDemo: false,
    stage: "Searches ordered — awaiting results",
    currentMilestoneCode: "PM8",
    nextAction: "Monitor for search results (2–4 weeks)",
    priceGBP: 612000,
    tenure: "freehold",
    purchaseMethod: "mortgage",
    parties: [
      { ref: "VENDOR_B1", role: "vendor", preferredName: "Ms Lindqvist" },
      { ref: "PURCHASER_B1", role: "purchaser", preferredName: "The Patels" },
    ],
    chain: [
      { position: 1, addressLabel: "12 Oak Avenue", connected: true, thisSide: false },
      { position: 2, addressLabel: "88 Riverside Walk", connected: true, thisSide: true },
    ],
    updatedAt: "2026-11-27T11:05:00.000Z",
  },
];

export function allSyntheticSales(): SyntheticSale[] {
  return SYNTHETIC_SALES;
}

export function syntheticUser(userId: string): SyntheticUser | undefined {
  return SYNTHETIC_USERS[userId];
}
