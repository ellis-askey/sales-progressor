// Shared, realistic TSP content for the composition lab. Identical across all
// five directions, so only the COMPOSITION differs. No middle-dot separators,
// no marketing copy, natural language.

export const PROPERTY = {
  address: "14 Maple Court",
  locality: "Chelmsford, Essex",
  postcode: "CM1 4RD",
  tenure: "Leasehold",
  price: "£485,000",
  stage: "At exchange",
  onTrack: true,
  progressDay: 46,
  progressTotal: 60,
  completion: "Friday 12 December",
  action: "Confirm completion funds have been requested from the buyer's lender",
  actionDue: "due today",
  update: "Oakfield Legal replied about the lease enquiries",
  updatedAt: "2 hours ago",
  seller: "Sarah Mitchell",
  solicitor: "Oakfield Legal",
  ref: "SP-10428",
};

export type HubItem = { address: string; locality: string; need: string; stage: string; when: string; onTrack: boolean };

export const HUB_ATTENTION: HubItem[] = [
  { address: "8 Harbour View", locality: "Maldon", need: "The buyer's solicitor has raised enquiries on the lease", stage: "Enquiries", when: "2h ago", onTrack: true },
  { address: "Flat 2, Elm House", locality: "Colchester", need: "Searches have come back and need reviewing", stage: "Searches", when: "yesterday", onTrack: true },
  { address: "Rose Cottage", locality: "Dedham", need: "Completion funds not yet confirmed with the lender", stage: "At exchange", when: "3d ago", onTrack: false },
];

export const HUB_STATS: { label: string; value: string }[] = [
  { label: "Needs your attention", value: "7" },
  { label: "Completing this week", value: "3" },
  { label: "At exchange", value: "5" },
  { label: "New enquiries", value: "2" },
];

export const HUB_PIPELINE: { stage: string; count: number }[] = [
  { stage: "Instructed", count: 12 },
  { stage: "Searches", count: 8 },
  { stage: "Enquiries", count: 6 },
  { stage: "At exchange", count: 5 },
  { stage: "Completing", count: 3 },
];
