import { commandDb } from "@/lib/command/prisma";
import { PROSPECT_STATUSES as STATUS_ORDER } from "@/lib/command/prospect-labels";
import type { ResearchMeta } from "@/lib/command/prospect-labels";
import { sequenceStepLabel } from "@/lib/prospects/flow";
import { Prisma } from "@prisma/client";
import type { ProspectStatus, ProspectSource } from "@prisma/client";

// Command Centre → Prospects. Read helpers for the acquisition-CRM list, detail
// drawer, and summary counts. Superadmin-gated at the action layer; all reads
// go through commandDb. See docs/active/prospects/00-implementation-plan.md.

export { PROSPECT_STATUSES, PROSPECT_SOURCES, STATUS_LABEL, SOURCE_LABEL, STATUS_TONE } from "@/lib/command/prospect-labels";

export type ProspectSummary = { total: number; followUpsDue: number; interested: number; trial: number; active: number };

export async function getProspectSummary(): Promise<ProspectSummary> {
  const now = new Date();
  const [total, followUpsDue, interested, trial, active] = await Promise.all([
    commandDb.prospect.count({ where: { archivedAt: null } }),
    commandDb.prospect.count({ where: { archivedAt: null, nextFollowUpAt: { lte: now }, status: { notIn: ["active", "lost"] } } }),
    commandDb.prospect.count({ where: { archivedAt: null, status: "interested" } }),
    commandDb.prospect.count({ where: { archivedAt: null, status: "trial" } }),
    commandDb.prospect.count({ where: { archivedAt: null, status: "active" } }),
  ]);
  return { total, followUpsDue, interested, trial, active };
}

// Data-completeness filters: "which prospects have data vs need it".
export type ProspectDataFilter =
  | "has_contact" | "needs_contact"
  | "has_email" | "needs_email"
  | "has_phone"
  | "has_website"
  | "researched" | "unresearched"
  | "needs_review"
  | "bounced" | "opted_out";

export const PROSPECT_DATA_FILTERS: ProspectDataFilter[] = [
  "needs_contact", "needs_email", "has_email", "has_phone", "has_website",
  "unresearched", "researched", "needs_review", "bounced", "opted_out",
];

export const DATA_FILTER_LABEL: Record<ProspectDataFilter, string> = {
  has_contact: "Has contact",
  needs_contact: "Needs contact",
  has_email: "Has email",
  needs_email: "Needs email",
  has_phone: "Has phone",
  has_website: "Has website",
  researched: "Researched",
  unresearched: "Not researched",
  needs_review: "Needs review",
  bounced: "Bounced",
  opted_out: "Opted out",
};

// The Prisma where-fragment for a data filter. "needs_review" returns {} because
// it depends on JSON field-states and is applied in JS after the fetch.
function dataFilterWhere(data: ProspectDataFilter | null | undefined): Prisma.ProspectWhereInput {
  switch (data) {
    case "has_contact": return { contacts: { some: {} } };
    case "needs_contact": return { contacts: { none: {} } };
    case "has_email": return { OR: [{ generalEmail: { not: null } }, { contacts: { some: { email: { not: null } } } }] };
    case "needs_email": return { generalEmail: null, contacts: { none: { email: { not: null } } } };
    case "has_phone": return { OR: [{ phone: { not: null } }, { contacts: { some: { phone: { not: null } } } }] };
    case "has_website": return { website: { not: null } };
    case "researched": return { research: { not: Prisma.DbNull } };
    case "unresearched": return { research: { equals: Prisma.DbNull } };
    case "bounced": return { bouncedAt: { not: null } };
    case "opted_out": return { optedOutAt: { not: null } };
    default: return {};
  }
}

export type DataGapCounts = { needsContact: number; needsEmail: number; unresearched: number; needsReview: number; bounced: number; optedOut: number };

// Counts for the data-gap filter chips. needsReview is derived in JS from the
// research JSON (any agency field still marked needs_check).
export async function getDataGapCounts(): Promise<DataGapCounts> {
  const base: Prisma.ProspectWhereInput = { archivedAt: null };
  const [needsContact, needsEmail, unresearched, bounced, optedOut, researched] = await Promise.all([
    commandDb.prospect.count({ where: { ...base, contacts: { none: {} } } }),
    commandDb.prospect.count({ where: { ...base, generalEmail: null, contacts: { none: { email: { not: null } } } } }),
    commandDb.prospect.count({ where: { ...base, research: { equals: Prisma.DbNull } } }),
    commandDb.prospect.count({ where: { ...base, bouncedAt: { not: null } } }),
    commandDb.prospect.count({ where: { ...base, optedOutAt: { not: null } } }),
    commandDb.prospect.findMany({ where: { ...base, research: { not: Prisma.DbNull } }, select: { research: true }, take: 2000 }),
  ]);
  const needsReview = researched.filter((r) => researchNeedsReview(r.research)).length;
  return { needsContact, needsEmail, unresearched, needsReview, bounced, optedOut };
}

// True when any agency research field is still marked "needs_check".
function researchNeedsReview(research: unknown): boolean {
  if (!research || typeof research !== "object") return false;
  return Object.values(research as Record<string, { state?: string }>).some((v) => v?.state === "needs_check");
}

export type ProspectFilter = { q?: string; status?: ProspectStatus | null; source?: ProspectSource | null; data?: ProspectDataFilter | null };

export type ProspectListRow = {
  id: string;
  agencyName: string;
  branch: string | null;
  location: string | null;
  status: ProspectStatus;
  source: ProspectSource;
  primaryContactId: string | null;
  primaryContactName: string | null;
  primaryContactRole: string | null;
  lastContactedAt: Date | null;
  nextFollowUpAt: Date | null;
  latestNote: string | null;
  // Business grouping: the linked business (if any) so the list can collapse a
  // brand's branches into one expandable row.
  groupId: string | null;
  groupName: string | null;
  // Data-completeness signals, for the at-a-glance gap badges + filters.
  hasContact: boolean;
  hasEmail: boolean;
  hasPhone: boolean;
  hasWebsite: boolean;
  researched: boolean;
  needsReview: boolean;
  bounced: boolean;
  optedOut: boolean;
};

export async function getProspects(filter: ProspectFilter): Promise<ProspectListRow[]> {
  const q = filter.q?.trim();

  // Combine every condition through an AND array so multiple `contacts`
  // constraints (search + data filter) can't clobber each other.
  const and: Prisma.ProspectWhereInput[] = [{ archivedAt: null }];
  if (filter.status) and.push({ status: filter.status });
  if (filter.source) and.push({ source: filter.source });
  if (q) {
    and.push({
      OR: [
        { agencyName: { contains: q, mode: "insensitive" } },
        { location: { contains: q, mode: "insensitive" } },
        { postcode: { contains: q, mode: "insensitive" } },
        { generalEmail: { contains: q, mode: "insensitive" } },
        { phone: { contains: q, mode: "insensitive" } },
        { notes: { contains: q, mode: "insensitive" } },
        { contacts: { some: { OR: [
          { name: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          { phone: { contains: q, mode: "insensitive" } },
        ] } } },
      ],
    });
  }
  const dw = dataFilterWhere(filter.data);
  if (Object.keys(dw).length) and.push(dw);

  const rows = await commandDb.prospect.findMany({
    where: { AND: and },
    orderBy: { createdAt: "desc" },
    take: 500,
    include: {
      contacts: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }], select: { id: true, name: true, jobTitle: true, email: true, phone: true } },
      group: { select: { name: true } },
    },
  });

  const list = rows.map((p) => {
    const c = p.contacts[0] ?? null;
    return {
      id: p.id,
      agencyName: p.agencyName,
      branch: p.branch,
      location: p.location,
      status: p.status,
      source: p.source,
      primaryContactId: c?.id ?? null,
      primaryContactName: c?.name ?? null,
      primaryContactRole: c?.jobTitle ?? null,
      lastContactedAt: p.lastContactedAt,
      nextFollowUpAt: p.nextFollowUpAt,
      latestNote: p.notes ? p.notes.slice(0, 140) : null,
      groupId: p.groupId,
      groupName: p.group?.name ?? null,
      hasContact: p.contacts.length > 0,
      hasEmail: !!p.generalEmail || p.contacts.some((x) => !!x.email),
      hasPhone: !!p.phone || p.contacts.some((x) => !!x.phone),
      hasWebsite: !!p.website,
      researched: researchHasKeys(p.research),
      needsReview: researchNeedsReview(p.research),
      bounced: !!p.bouncedAt,
      optedOut: !!p.optedOutAt,
    };
  });

  // needs_review isn't DB-expressible (JSON field-states), so filter it here.
  return filter.data === "needs_review" ? list.filter((r) => r.needsReview) : list;
}

function researchHasKeys(research: unknown): boolean {
  return !!research && typeof research === "object" && Object.keys(research as object).length > 0;
}

export type ProspectDetail = {
  id: string;
  agencyName: string;
  branch: string | null;
  website: string | null;
  location: string | null;
  postcode: string | null;
  phone: string | null;
  generalEmail: string | null;
  branchCount: number | null;
  sizeNote: string | null;
  status: ProspectStatus;
  source: ProspectSource;
  notes: string | null;
  lastContactedAt: Date | null;
  nextFollowUpAt: Date | null;
  followUpCount: number;
  convertedAt: Date | null;
  convertedAgency: { id: string; name: string } | null;
  lostAt: Date | null;
  lostReason: string | null;
  optedOutAt: Date | null;
  bouncedAt: Date | null;
  // Per-field research/verification map (null when never researched).
  research: ResearchMeta | null;
  contacts: Array<{
    id: string; name: string; jobTitle: string | null; email: string | null;
    phone: string | null; linkedinUrl: string | null; isDecisionMaker: boolean;
    isPrimary: boolean; preferredContact: string | null; research: ResearchMeta | null;
  }>;
  // Brand/business this branch belongs to, its shared contacts, and its other branches.
  group: { id: string; name: string; website: string | null; notes: string | null } | null;
  // Live count of our records in this business (branch grouping) — 1 if standalone.
  branchesInGroup: number;
  sharedContacts: Array<{
    id: string; name: string; jobTitle: string | null; email: string | null;
    phone: string | null; linkedinUrl: string | null; isDecisionMaker: boolean; research: ResearchMeta | null;
  }>;
  groupBranches: Array<{ id: string; agencyName: string; status: ProspectStatus }>;
  activities: Array<{ id: string; type: string; occurredAt: Date; summary: string | null; body: string | null; metadata: unknown }>;
  emails: Array<{
    id: string; subject: string; toEmail: string; sentAt: Date; deliveredAt: Date | null;
    openedAt: Date | null; clickedAt: Date | null; bouncedAt: Date | null; repliedAt: Date | null; aiGenerated: boolean;
  }>;
  // The prospect's most recent outreach flow (active, completed, or stopped),
  // with its steps in order. Null if a flow has never been started.
  flow: {
    id: string;
    status: string;
    haltedReason: string | null;
    startedAt: Date;
    steps: Array<{
      id: string; stepIndex: number; templateKey: string; status: string;
      scheduledFor: Date | null; subject: string | null; body: string | null;
      toEmail: string | null; sentAt: Date | null; skippedAt: Date | null;
    }>;
  } | null;
};

export async function getProspectDetail(id: string): Promise<ProspectDetail | null> {
  const p = await commandDb.prospect.findUnique({
    where: { id },
    include: {
      contacts: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] },
      activities: { orderBy: { occurredAt: "desc" }, take: 100 },
      emails: { orderBy: { sentAt: "desc" }, take: 50 },
      convertedAgency: { select: { id: true, name: true } },
      flows: { orderBy: { createdAt: "desc" }, take: 1, include: { steps: { orderBy: { stepIndex: "asc" } } } },
      group: {
        select: {
          id: true, name: true, website: true, notes: true,
          contacts: { orderBy: [{ isDecisionMaker: "desc" }, { createdAt: "asc" }] },
          prospects: { where: { archivedAt: null }, select: { id: true, agencyName: true, status: true }, orderBy: { agencyName: "asc" } },
        },
      },
    },
  });
  if (!p) return null;
  return {
    id: p.id,
    agencyName: p.agencyName,
    branch: p.branch,
    website: p.website,
    location: p.location,
    postcode: p.postcode,
    phone: p.phone,
    generalEmail: p.generalEmail,
    branchCount: p.branchCount,
    sizeNote: p.sizeNote,
    status: p.status,
    source: p.source,
    notes: p.notes,
    lastContactedAt: p.lastContactedAt,
    nextFollowUpAt: p.nextFollowUpAt,
    followUpCount: p.followUpCount,
    convertedAt: p.convertedAt,
    convertedAgency: p.convertedAgency,
    lostAt: p.lostAt,
    lostReason: p.lostReason,
    optedOutAt: p.optedOutAt,
    bouncedAt: p.bouncedAt,
    research: (p.research as ResearchMeta | null) ?? null,
    contacts: p.contacts.map((c) => ({
      id: c.id, name: c.name, jobTitle: c.jobTitle, email: c.email, phone: c.phone,
      linkedinUrl: c.linkedinUrl, isDecisionMaker: c.isDecisionMaker, isPrimary: c.isPrimary,
      preferredContact: c.preferredContact, research: (c.research as ResearchMeta | null) ?? null,
    })),
    group: p.group ? { id: p.group.id, name: p.group.name, website: p.group.website, notes: p.group.notes } : null,
    branchesInGroup: p.group ? p.group.prospects.length : 1,
    sharedContacts: (p.group?.contacts ?? []).map((c) => ({
      id: c.id, name: c.name, jobTitle: c.jobTitle, email: c.email, phone: c.phone,
      linkedinUrl: c.linkedinUrl, isDecisionMaker: c.isDecisionMaker, research: (c.research as ResearchMeta | null) ?? null,
    })),
    groupBranches: (p.group?.prospects ?? []).filter((b) => b.id !== p.id).map((b) => ({ id: b.id, agencyName: b.agencyName, status: b.status })),
    activities: p.activities.map((a) => ({ id: a.id, type: a.type, occurredAt: a.occurredAt, summary: a.summary, body: a.body, metadata: a.metadata })),
    emails: p.emails.map((e) => ({
      id: e.id, subject: e.subject, toEmail: e.toEmail, sentAt: e.sentAt, deliveredAt: e.deliveredAt,
      openedAt: e.openedAt, clickedAt: e.clickedAt, bouncedAt: e.bouncedAt, repliedAt: e.repliedAt, aiGenerated: e.aiGenerated,
    })),
    flow: p.flows[0]
      ? {
          id: p.flows[0].id,
          status: p.flows[0].status,
          haltedReason: p.flows[0].haltedReason,
          startedAt: p.flows[0].startedAt,
          steps: p.flows[0].steps.map((s) => ({
            id: s.id, stepIndex: s.stepIndex, templateKey: s.templateKey, status: s.status,
            scheduledFor: s.scheduledFor, subject: s.subject, body: s.body, toEmail: s.toEmail,
            sentAt: s.sentAt, skippedAt: s.skippedAt,
          })),
        }
      : null,
  };
}

// Steps sitting in "ready to approve" across all active flows. Powers the
// morning digest nudge and the follow-up queue's flow section.
export async function getReadyFlowSteps(): Promise<
  Array<{ prospectId: string; agencyName: string; stepLabel: string; subject: string | null; queuedAt: Date | null }>
> {
  const steps = await commandDb.prospectFlowStep.findMany({
    where: { status: "queued", flow: { status: "active", prospect: { archivedAt: null } } },
    include: { flow: { include: { prospect: { select: { id: true, agencyName: true } } } } },
    orderBy: { queuedAt: "asc" },
    take: 100,
  });
  return steps.map((s) => ({
    prospectId: s.flow.prospectId,
    agencyName: s.flow.prospect.agencyName,
    stepLabel: sequenceStepLabel(s.stepIndex),
    subject: s.subject,
    queuedAt: s.queuedAt,
  }));
}

// ─── Phase 2: follow-up queue + pipeline ─────────────────────────────────────

export type FollowUpBucket = "today" | "overdue" | "upcoming" | "all";

export type FollowUpRow = {
  id: string;
  agencyName: string;
  location: string | null;
  primaryContactName: string | null;
  status: ProspectStatus;
  source: ProspectSource;
  dueDate: Date;
  isRevisit: boolean;
  lastContactedAt: Date | null;
  daysSinceContact: number | null;
  lastActivity: string | null;
};

const dayFloor = (from: number, to: number) => Math.floor((from - to) / 86_400_000);

export async function getFollowUpQueue(bucket: FollowUpBucket): Promise<FollowUpRow[]> {
  const now = new Date();
  const startOfToday = new Date(now); startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = new Date(startOfToday); endOfToday.setDate(endOfToday.getDate() + 1);

  const rows = await commandDb.prospect.findMany({
    where: {
      archivedAt: null,
      status: { not: "active" },
      OR: [{ nextFollowUpAt: { not: null } }, { revisitAt: { not: null } }],
    },
    include: {
      contacts: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }], take: 1 },
      activities: { orderBy: { occurredAt: "desc" }, take: 1 },
    },
    take: 500,
  });

  const all: FollowUpRow[] = [];
  for (const p of rows) {
    const due = p.nextFollowUpAt ?? p.revisitAt;
    if (!due) continue;
    all.push({
      id: p.id,
      agencyName: p.agencyName,
      location: p.location,
      primaryContactName: p.contacts[0]?.name ?? null,
      status: p.status,
      source: p.source,
      dueDate: due,
      isRevisit: !p.nextFollowUpAt && !!p.revisitAt,
      lastContactedAt: p.lastContactedAt,
      daysSinceContact: p.lastContactedAt ? dayFloor(now.getTime(), p.lastContactedAt.getTime()) : null,
      lastActivity: p.activities[0]?.summary ?? null,
    });
  }

  return all
    .filter((r) => {
      const t = r.dueDate.getTime();
      if (bucket === "overdue") return t < startOfToday.getTime();
      if (bucket === "today") return t >= startOfToday.getTime() && t < endOfToday.getTime();
      if (bucket === "upcoming") return t >= endOfToday.getTime();
      return true;
    })
    .sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
}

export type PipelineCard = {
  id: string;
  agencyName: string;
  location: string | null;
  primaryContactName: string | null;
  nextFollowUpAt: Date | null;
  source: ProspectSource;
};
export type PipelineColumn = { status: ProspectStatus; cards: PipelineCard[] };

export async function getPipeline(): Promise<PipelineColumn[]> {
  const rows = await commandDb.prospect.findMany({
    where: { archivedAt: null },
    include: { contacts: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }], take: 1 } },
    orderBy: { updatedAt: "desc" },
    take: 1000,
  });
  const byStatus = new Map<ProspectStatus, PipelineCard[]>();
  for (const s of STATUS_ORDER) byStatus.set(s, []);
  for (const p of rows) {
    (byStatus.get(p.status) ?? []).push({
      id: p.id,
      agencyName: p.agencyName,
      location: p.location,
      primaryContactName: p.contacts[0]?.name ?? null,
      nextFollowUpAt: p.nextFollowUpAt,
      source: p.source,
    });
  }
  return STATUS_ORDER.map((status) => ({ status, cards: byStatus.get(status) ?? [] }));
}

export async function getFollowUpCounts(): Promise<{ today: number; overdue: number; upcoming: number }> {
  const [today, overdue, upcoming] = await Promise.all([
    getFollowUpQueue("today"), getFollowUpQueue("overdue"), getFollowUpQueue("upcoming"),
  ]);
  return { today: today.length, overdue: overdue.length, upcoming: upcoming.length };
}

// ─── Phase 4: acquisition analytics, chain leads, conversion ─────────────────

// Stage order for the acquisition funnel. "lost" is terminal, not a stage, so
// it ranks -1 and never counts toward reached-stage totals.
const STAGE_RANK: Record<ProspectStatus, number> = {
  new: 0, contacted: 1, replied: 2, interested: 3, trial: 4, active: 5, lost: -1,
};

export type AcquisitionFunnel = {
  added: number;
  contacted: number;
  replied: number;
  interested: number;
  firstSale: number; // reached trial/active — an actual sale started
  active: number; // converted + still active TSP customer
  contactRate: number | null; // % of added we actually reached
  replyRate: number | null; // % of contacted who replied
  interestedRate: number | null; // % of replied who showed interest
  firstSaleRate: number | null; // % of interested who ran a sale
  activeRate: number | null; // % of first-sale who became active customers
  avgDaysToFirstSale: number | null;
  avgFollowUpsToConvert: number | null;
  bySource: Array<{ source: ProspectSource; added: number; converted: number }>;
  lostReasons: Array<{ reason: string; count: number }>;
};

// Funnel counts prospects by the FURTHEST stage they ever reached, derived from
// status_changed activities (not just current status) so a prospect who reached
// "interested" then went "lost" still counts at the interested stage.
export async function getAcquisitionFunnel(): Promise<AcquisitionFunnel> {
  const prospects = await commandDb.prospect.findMany({
    where: { archivedAt: null },
    select: {
      status: true, source: true, createdAt: true, convertedAt: true,
      lastContactedAt: true, followUpCount: true, lostReason: true,
      activities: { where: { type: "status_changed" }, select: { metadata: true } },
    },
  });

  let added = prospects.length, contacted = 0, replied = 0, interested = 0, firstSale = 0, active = 0;
  const daysToSale: number[] = [];
  const followUpsToConvert: number[] = [];
  const bySource = new Map<ProspectSource, { added: number; converted: number }>();
  const lost = new Map<string, number>();

  for (const p of prospects) {
    const reached = new Set<string>([p.status]);
    for (const a of p.activities) {
      const to = (a.metadata as { toStatus?: unknown } | null)?.toStatus;
      if (typeof to === "string") reached.add(to);
    }
    const maxRank = Math.max(-1, ...[...reached].map((s) => STAGE_RANK[s as ProspectStatus] ?? -1));

    if (p.lastContactedAt || maxRank >= 1) contacted++;
    if (maxRank >= 2) replied++;
    if (maxRank >= 3) interested++;
    if (maxRank >= 4) firstSale++;
    if (p.status === "active") active++;

    const b = bySource.get(p.source) ?? { added: 0, converted: 0 };
    b.added++;
    if (p.convertedAt) {
      b.converted++;
      daysToSale.push(Math.max(0, dayFloor(p.convertedAt.getTime(), p.createdAt.getTime())));
      followUpsToConvert.push(p.followUpCount);
    }
    bySource.set(p.source, b);

    if (p.status === "lost" && p.lostReason) lost.set(p.lostReason, (lost.get(p.lostReason) ?? 0) + 1);
  }

  const rate = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : null);
  const avg = (arr: number[]) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null);

  return {
    added, contacted, replied, interested, firstSale, active,
    contactRate: rate(contacted, added),
    replyRate: rate(replied, contacted),
    interestedRate: rate(interested, replied),
    firstSaleRate: rate(firstSale, interested),
    activeRate: rate(active, firstSale),
    avgDaysToFirstSale: avg(daysToSale),
    avgFollowUpsToConvert: avg(followUpsToConvert),
    bySource: [...bySource.entries()].map(([source, v]) => ({ source, added: v.added, converted: v.converted })).sort((a, b) => b.added - a.added),
    lostReasons: [...lost.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
  };
}

// Warm leads: agents invited into a chain who never claimed. These are people
// who already touched the product, so they're the highest-intent prospects. We
// exclude any chain link already pulled in as a prospect (by sourceChainLinkId).
export type ChainLead = {
  chainLinkId: string;
  agencyName: string | null;
  agentName: string | null;
  agentEmail: string;
  inviteStatus: string;
  invitedAt: Date | null;
  propertyAddress: string | null;
};

export async function getChainLeads(): Promise<ChainLead[]> {
  const used = await commandDb.prospect.findMany({
    where: { sourceChainLinkId: { not: null } },
    select: { sourceChainLinkId: true },
  });
  const usedIds = new Set(used.map((u) => u.sourceChainLinkId));

  const links = await commandDb.chainLink.findMany({
    where: {
      transactionId: null,
      claimedByUserId: null,
      stubAgentEmail: { contains: "@" },
      inviteStatus: { in: ["NOT_SENT", "SENT", "BOUNCED"] },
    },
    select: {
      id: true, stubAgencyName: true, stubAgentName: true, stubAgentEmail: true,
      inviteStatus: true, inviteSentAt: true, createdAt: true, stubPropertyAddress: true,
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return links
    .filter((l) => !usedIds.has(l.id) && l.stubAgentEmail)
    .map((l) => ({
      chainLinkId: l.id,
      agencyName: l.stubAgencyName,
      agentName: l.stubAgentName,
      agentEmail: l.stubAgentEmail as string,
      inviteStatus: l.inviteStatus,
      invitedAt: l.inviteSentAt ?? l.createdAt,
      propertyAddress: l.stubPropertyAddress,
    }));
}

// Once a prospect converts, this is the "was it worth it" rollup for the agency
// they became: real files on the platform + revenue banked at exchange.
export type ConvertedAgencyStats = { transactions: number; billedSales: number; bankedPence: number };

export async function getConvertedAgencyStats(agencyId: string): Promise<ConvertedAgencyStats> {
  const [transactions, billedSales, banked] = await Promise.all([
    commandDb.propertyTransaction.count({ where: { agencyId, isDemo: false } }),
    commandDb.invoiceLine.count({ where: { invoice: { agencyId } } }),
    commandDb.invoiceLine.aggregate({ where: { invoice: { agencyId } }, _sum: { totalPence: true } }),
  ]);
  return { transactions, billedSales, bankedPence: banked._sum.totalPence ?? 0 };
}

// Agency search for the manual "convert to agency" picker. Only real (non-internal)
// agencies not already linked to another prospect are eligible.
export type AgencyMatch = { id: string; name: string; createdAt: Date; alreadyLinked: boolean };

export async function searchAgenciesForConversion(q: string): Promise<AgencyMatch[]> {
  const term = q.trim();
  const rows = await commandDb.agency.findMany({
    where: {
      isInternal: false,
      ...(term ? { name: { contains: term, mode: "insensitive" } } : {}),
    },
    select: { id: true, name: true, createdAt: true, prospect: { select: { id: true } } },
    orderBy: { createdAt: "desc" },
    take: 12,
  });
  return rows.map((a) => ({ id: a.id, name: a.name, createdAt: a.createdAt, alreadyLinked: !!a.prospect }));
}

// ─── Groups (multi-branch businesses) ────────────────────────────────────────

export type GroupMatch = { id: string; name: string; branchCount: number };

export async function searchProspectGroups(q: string): Promise<GroupMatch[]> {
  const term = q.trim();
  const rows = await commandDb.prospectGroup.findMany({
    where: { archivedAt: null, ...(term ? { name: { contains: term, mode: "insensitive" } } : {}) },
    select: { id: true, name: true, _count: { select: { prospects: true } } },
    orderBy: { name: "asc" },
    take: 12,
  });
  return rows.map((g) => ({ id: g.id, name: g.name, branchCount: g._count.prospects }));
}

// ─── Batch import ────────────────────────────────────────────────────────────

export type ImportItemRow = {
  id: string; inputAgency: string; inputLocation: string | null;
  status: string; prospectId: string | null; agencyName: string | null; error: string | null;
};
export type ImportBatchView = { id: string; status: string; total: number; items: ImportItemRow[] };

export async function getImportBatch(batchId: string): Promise<ImportBatchView | null> {
  const b = await commandDb.prospectImportBatch.findUnique({
    where: { id: batchId },
    include: { items: { orderBy: { createdAt: "asc" } } },
  });
  if (!b) return null;
  const pids = b.items.map((i) => i.prospectId).filter((x): x is string => !!x);
  const names = pids.length
    ? await commandDb.prospect.findMany({ where: { id: { in: pids } }, select: { id: true, agencyName: true } })
    : [];
  const nameById = new Map(names.map((n) => [n.id, n.agencyName]));
  return {
    id: b.id, status: b.status, total: b.total,
    items: b.items.map((i) => ({
      id: i.id, inputAgency: i.inputAgency, inputLocation: i.inputLocation, status: i.status,
      prospectId: i.prospectId, agencyName: i.prospectId ? nameById.get(i.prospectId) ?? null : null, error: i.error,
    })),
  };
}
