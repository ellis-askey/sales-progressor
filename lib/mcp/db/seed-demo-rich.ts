// lib/mcp/db/seed-demo-rich.ts
//
// A RICH, realistic fictitious pipeline for hands-on demonstration — layered on top of
// the existing seedCanonical() base (two isolated agencies + users + the milestone
// catalogue). Reuses the REAL services (initializeMilestoneCompletions, completeMilestone,
// createManualTask, createNote) so every file behaves exactly like production; only the
// data is invented. NO real client data, NO real communications (everything stays in the
// dev DB / intercepted queue).
//
// Covers: ~14 active sales across every stage; straightforward files + a multi-link
// chain + a cross-agency chain; overdue milestones + outstanding manual tasks; historical
// inbound + outbound correspondence; outstanding enquiries + exchange blockers; vendors,
// purchasers, solicitors + brokers; varied chase histories + communication preferences;
// stalled / at-risk files; two isolated agencies (A sees only A, B sees only B).

import type { PrismaClient } from "@prisma/client";
import { seedCanonical, FIC, DEV_PASSWORD } from "@/lib/mcp/db/seed-canonical";
import { hash } from "bcryptjs";

// Real milestone titles (from the client-email matrix) so the pipeline reads naturally.
const TITLES: Record<string, string> = {
  VM1: "Instruct your solicitor", VM2: "Receive memorandum of sale", VM3: "Receive welcome pack from solicitor", VM4: "Complete ID & AML checks", VM5: "Receive property information forms", VM6: "Return completed property forms", VM7: "Draft contract pack issued", VM8: "Management pack requested", VM9: "Management pack received", VM10: "Initial enquiries received", VM11: "Provide replies to enquiries", VM12: "Replies sent to buyer's solicitor", VM13: "Additional enquiries received", VM14: "Provide additional replies", VM15: "Additional replies sent", VM16: "Contract documents issued to you", VM17: "Sign and return contract documents", VM18: "Solicitor confirms ready to exchange", VM19: "Contracts exchanged", VM20: "Sale completed", VM21: "All enquiries satisfied",
  PM1: "Instruct your solicitor", PM3: "Complete ID & AML checks", PM4: "Pay money on account to solicitor", PM5: "Submit mortgage application", PM6: "Lender valuation booked", PM7: "Draft contract pack received", PM8: "Searches ordered", PM9: "Book your survey", PM10: "Survey report received", PM11: "Mortgage offer received", PM12: "Management pack received", PM13: "Search results received", PM14: "Initial enquiries raised", PM20: "All enquiries satisfied", PM21: "Final report received from solicitor", PM22: "Contract documents issued to you", PM23: "Sign and return contract documents", PM24: "Transfer the deposit", PM25: "Solicitor confirms ready to exchange", PM26: "Contracts exchanged", PM27: "Purchase completed",
};

// Stage presets — the codes "done so far" (completed in order; completeMilestone skips
// anything whose prerequisites aren't met, so an over-long list is safe).
const STAGE: Record<string, string[]> = {
  just_instructed: ["VM1", "PM1"],
  early: ["VM1", "PM1", "VM4", "PM4", "PM5"],
  searches: ["VM1", "PM1", "VM4", "PM4", "PM5", "VM7", "PM7", "PM8"],
  enquiries: ["VM1", "PM1", "VM4", "PM4", "PM5", "VM7", "PM7", "PM8", "PM13", "VM10", "PM14"],
  replies: ["VM1", "PM1", "VM4", "PM4", "PM5", "VM7", "PM7", "PM8", "PM13", "VM10", "PM14", "VM12", "PM11"],
  ready: ["VM1", "PM1", "VM4", "PM4", "PM5", "VM7", "PM7", "PM8", "PM13", "VM10", "PM14", "VM12", "PM11", "VM16", "PM20", "VM18", "PM25", "PM24"],
  exchanged: ["VM1", "PM1", "VM4", "PM4", "PM5", "VM7", "PM7", "PM8", "PM13", "VM10", "PM14", "VM12", "PM11", "VM16", "PM20", "VM18", "PM25", "PM24", "VM19", "PM26"],
};

type RoleType = "vendor" | "purchaser" | "solicitor" | "broker";
interface SaleSpec {
  id: string; address: string; agency: string; assignedTo?: string;
  tenure: "freehold" | "leasehold"; method: "mortgage" | "cash_buyer";
  price: number; stage: keyof typeof STAGE;
  vendor: string; purchaser: string; vendorSolicitor?: string; purchaserSolicitor?: string; broker?: string;
  lastActivityDaysAgo: number;
  // flavour
  onHoldReason?: string; clientEmailsPaused?: boolean;
  tasks?: Array<{ title: string; dueDaysAgo: number }>; // negative dueDaysAgo = future
  notes?: string[];
  inbound?: Array<{ from: string; subject: string; body: string; daysAgo: number }>;
  outbound?: Array<{ to: string; subject: string; body: string; daysAgo: number }>;
  enquiry?: { with: "seller_solicitor" | "buyer_solicitor"; note: string; openedDaysAgo: number; lastMovementDaysAgo?: number; lastChasedDaysAgo?: number };
  chase?: { code: string; count: number; lastChasedDaysAgo: number; dueDaysAgo: number };
  unsubscribePurchaser?: boolean; pausePurchaserStepConfirm?: boolean;
}

const D = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000);

export async function seedDemoRich(db: PrismaClient): Promise<void> {
  await seedCanonical(db); // base: agencies A/B, users, milestone defs, the A1/A2/B1/B2/X1/X2 files

  // Real milestone names (seedCanonical set name=code). Makes the pipeline read naturally.
  for (const [code, name] of Object.entries(TITLES)) {
    await db.milestoneDefinition.updateMany({ where: { code }, data: { name } });
  }

  // A negotiator for agency A (an "estate agent" user alongside director Dana).
  const password = await hash(DEV_PASSWORD, 10);
  const NADIA = "fic-user-a-neg";
  await db.user.upsert({ where: { id: NADIA }, update: {}, create: { id: NADIA, name: "Nadia Negotiator", email: "nadia@fic.example", role: "negotiator", agencyId: FIC.agencyA, password, canViewAllFiles: true } });

  const { initializeMilestoneCompletions, completeMilestone } = await import("@/lib/services/milestones");
  const { createManualTask } = await import("@/lib/services/manual-tasks");
  const { createNote } = await import("@/lib/services/transaction-notes");

  const A = FIC.agencyA, B = FIC.agencyB;
  const specs: SaleSpec[] = [
    { id: "demo-s1", address: "14 Juniper Lane, Alderford", agency: A, tenure: "freehold", method: "mortgage", price: 325000, stage: "just_instructed", vendor: "Harold Mason", purchaser: "Priya Shah", vendorSolicitor: "Nabarro & Lund", purchaserSolicitor: "Castle Legal", broker: "Meridian Mortgages", lastActivityDaysAgo: 2, notes: ["Vendor keen to move quickly, chain-free below them."], outbound: [{ to: "Priya Shah", subject: "Welcome - your purchase of 14 Juniper Lane", body: "Great news, your solicitor is instructed. Next we'll chase ID checks.", daysAgo: 2 }], tasks: [{ title: "Confirm buyer's solicitor details", dueDaysAgo: -3 }] },
    { id: "demo-s2", address: "2 Harbour View, Alderford", agency: A, assignedTo: FIC.userTspProgressor, tenure: "leasehold", method: "mortgage", price: 410000, stage: "searches", vendor: "Eleanor Fitch", purchaser: "Tom & Beth Reilly", vendorSolicitor: "Harbourside Law", purchaserSolicitor: "Castle Legal", broker: "Meridian Mortgages", lastActivityDaysAgo: 4, notes: ["Leasehold - management pack requested, freeholder slow historically."], inbound: [{ from: "Castle Legal", subject: "Searches submitted", body: "Local authority + water searches submitted today, expect 2-3 weeks.", daysAgo: 5 }], outbound: [{ to: "Eleanor Fitch", subject: "Management pack", body: "We've asked your solicitor to chase the freeholder for the management pack.", daysAgo: 6 }], tasks: [{ title: "Chase freeholder for management pack", dueDaysAgo: 5 }, { title: "Confirm search fees paid", dueDaysAgo: -2 }], enquiry: { with: "seller_solicitor", note: "Awaiting: management pack, FENSA certificate for conservatory", openedDaysAgo: 9, lastMovementDaysAgo: 9, lastChasedDaysAgo: 2 } },
    { id: "demo-s3", address: "7 Chancery Mews, Alderford", agency: A, assignedTo: FIC.userTspProgressor, tenure: "freehold", method: "mortgage", price: 540000, stage: "enquiries", vendor: "Raymond Ortega", purchaser: "Lucy Fenwick", vendorSolicitor: "Nabarro & Lund", purchaserSolicitor: "Greenfield & Co", broker: "Apex Finance", lastActivityDaysAgo: 1, notes: ["Buyer's solicitor raised a heavy first round of enquiries (18 items)."], inbound: [{ from: "Greenfield & Co", subject: "Enquiries - 7 Chancery Mews", body: "Please find attached our first round of enquiries. We await replies.", daysAgo: 8 }, { from: "Lucy Fenwick", subject: "How's it going?", body: "Just checking in - any news on my enquiries?", daysAgo: 1 }], outbound: [{ to: "Raymond Ortega", subject: "Enquiries received", body: "The buyer's solicitor has raised enquiries. Your solicitor is preparing replies.", daysAgo: 8 }], tasks: [{ title: "Ask vendor about boundary with no. 9", dueDaysAgo: 3 }], enquiry: { with: "seller_solicitor", note: "Waiting on replies to first-round enquiries (18 items)", openedDaysAgo: 8, lastMovementDaysAgo: 8, lastChasedDaysAgo: 1 }, chase: { code: "VM12", count: 3, lastChasedDaysAgo: 1, dueDaysAgo: 2 } },
    { id: "demo-s4", address: "33 Willowbank, Alderford", agency: A, tenure: "leasehold", method: "cash_buyer", price: 215000, stage: "replies", vendor: "Margaret Doyle", purchaser: "Investments NW Ltd", vendorSolicitor: "Harbourside Law", purchaserSolicitor: "Castle Legal", lastActivityDaysAgo: 6, notes: ["Cash buyer (ltd co), no mortgage - faster timeline expected."], outbound: [{ to: "Margaret Doyle", subject: "Replies sent", body: "Your solicitor has sent replies to the buyer's enquiries.", daysAgo: 6 }], tasks: [{ title: "Confirm cash proof of funds on file", dueDaysAgo: -5 }] },
    { id: "demo-s5", address: "The Old Forge, Alderford", agency: A, assignedTo: FIC.userTspProgressor, tenure: "freehold", method: "mortgage", price: 720000, stage: "ready", vendor: "Col. James Whitmore", purchaser: "Anita & Dev Kapoor", vendorSolicitor: "Nabarro & Lund", purchaserSolicitor: "Greenfield & Co", broker: "Apex Finance", lastActivityDaysAgo: 1, notes: ["Both solicitors confirmed ready. Coordinating an exchange date."], inbound: [{ from: "Greenfield & Co", subject: "Ready to exchange", body: "We are ready to exchange on behalf of our clients. Please advise the seller's position.", daysAgo: 2 }], outbound: [{ to: "Anita & Dev Kapoor", subject: "Nearly there", body: "Both sides are ready. We're agreeing an exchange date - likely this week.", daysAgo: 1 }], tasks: [{ title: "Agree exchange + completion dates with both solicitors", dueDaysAgo: 0 }] },
    { id: "demo-s6", address: "5 Tanners Yard, Alderford", agency: A, tenure: "freehold", method: "mortgage", price: 288000, stage: "exchanged", vendor: "Derek Floss", purchaser: "Samuel Agyeman", vendorSolicitor: "Harbourside Law", purchaserSolicitor: "Castle Legal", broker: "Meridian Mortgages", lastActivityDaysAgo: 3, notes: ["Exchanged last week. Completion set, keys handover being arranged."], outbound: [{ to: "Samuel Agyeman", subject: "Contracts exchanged - congratulations", body: "Contracts exchanged. Completion is confirmed. We'll be in touch on the day.", daysAgo: 7 }], tasks: [{ title: "Confirm completion-day key arrangements", dueDaysAgo: -2 }] },
    // Stalled / at-risk
    { id: "demo-s7", address: "9 Bleak Terrace, Alderford", agency: A, assignedTo: FIC.userTspProgressor, tenure: "leasehold", method: "mortgage", price: 199000, stage: "enquiries", vendor: "Estate of F. Noble", purchaser: "Karl Berg", vendorSolicitor: "Probate Partners", purchaserSolicitor: "Castle Legal", broker: "Apex Finance", lastActivityDaysAgo: 31, onHoldReason: "Probate not yet granted on the vendor's estate", notes: ["ON HOLD - awaiting grant of probate. Buyer informed, patient for now."], inbound: [{ from: "Karl Berg", subject: "Still waiting", body: "It's been over a month - is this still happening?", daysAgo: 4 }], tasks: [{ title: "Chase vendor solicitor for probate update", dueDaysAgo: 18 }], enquiry: { with: "seller_solicitor", note: "Blocked pending grant of probate", openedDaysAgo: 40, lastMovementDaysAgo: 31, lastChasedDaysAgo: 4 } },
    { id: "demo-s8", address: "21 Marsh Road, Alderford", agency: A, tenure: "freehold", method: "mortgage", price: 365000, stage: "searches", vendor: "Gwen Pryce", purchaser: "Oladapo Family", vendorSolicitor: "Nabarro & Lund", purchaserSolicitor: "Greenfield & Co", broker: "Meridian Mortgages", lastActivityDaysAgo: 22, notes: ["AT RISK - buyer's mortgage offer delayed, broker gone quiet. Chased 4x."], tasks: [{ title: "Escalate mortgage delay with broker", dueDaysAgo: 12 }], chase: { code: "PM11", count: 4, lastChasedDaysAgo: 3, dueDaysAgo: 10 }, unsubscribePurchaser: true },
    // Agency B (isolated)
    { id: "demo-s9", address: "40 Kingfisher Drive, Brightwater", agency: B, tenure: "freehold", method: "mortgage", price: 455000, stage: "enquiries", vendor: "Patricia Vane", purchaser: "Greg & Sal Munro", vendorSolicitor: "Brightwater Law", purchaserSolicitor: "Coastline Legal", broker: "Harbour Brokers", lastActivityDaysAgo: 2, notes: ["Agency B file - must never be visible to agency A."], inbound: [{ from: "Coastline Legal", subject: "Enquiries", body: "First-round enquiries attached.", daysAgo: 6 }], tasks: [{ title: "Chase replies to enquiries", dueDaysAgo: 4 }], enquiry: { with: "seller_solicitor", note: "Replies outstanding", openedDaysAgo: 6, lastMovementDaysAgo: 6, lastChasedDaysAgo: 2 } },
    { id: "demo-s10", address: "1 Lighthouse Court, Brightwater", agency: B, tenure: "leasehold", method: "cash_buyer", price: 178000, stage: "ready", vendor: "Monty Hale", purchaser: "Fiona Clark", vendorSolicitor: "Brightwater Law", purchaserSolicitor: "Coastline Legal", lastActivityDaysAgo: 1, notes: ["Agency B - ready to exchange, cash buyer."], tasks: [{ title: "Confirm exchange date with Fiona", dueDaysAgo: -1 }] },
    { id: "demo-s11", address: "88b Quarry Rise, Brightwater", agency: B, tenure: "freehold", method: "mortgage", price: 299000, stage: "early", vendor: "Ivor Benn", purchaser: "Chloe Dunmore", vendorSolicitor: "Brightwater Law", purchaserSolicitor: "Coastline Legal", broker: "Harbour Brokers", lastActivityDaysAgo: 9, notes: ["Agency B - early days, mortgage application just submitted."], tasks: [{ title: "Book buyer's survey", dueDaysAgo: 2 }], clientEmailsPaused: true },
    // A 3-link onward chain within agency A: s12 (buying) -> s13 (middle) -> s14 (top)
    { id: "demo-s12", address: "3 Cedar Rise, Alderford", agency: A, assignedTo: FIC.userTspProgressor, tenure: "freehold", method: "mortgage", price: 260000, stage: "searches", vendor: "First-time seller (Nia Rhys)", purchaser: "Jordan Pike", vendorSolicitor: "Harbourside Law", purchaserSolicitor: "Castle Legal", broker: "Apex Finance", lastActivityDaysAgo: 3, notes: ["Bottom of a 3-link chain. Chain holds up this whole group."], tasks: [{ title: "Keep chain coordinated - weekly check", dueDaysAgo: -2 }] },
    { id: "demo-s13", address: "3 Cedar Rise buyers' onward - 18 Elm Grove", agency: A, assignedTo: FIC.userTspProgressor, tenure: "freehold", method: "mortgage", price: 395000, stage: "enquiries", vendor: "Nia Rhys", purchaser: "The Costa family", vendorSolicitor: "Harbourside Law", purchaserSolicitor: "Greenfield & Co", broker: "Apex Finance", lastActivityDaysAgo: 5, notes: ["Middle of the chain - slowest link, enquiries outstanding."], enquiry: { with: "seller_solicitor", note: "Replies outstanding - this is the chain's bottleneck", openedDaysAgo: 14, lastMovementDaysAgo: 14, lastChasedDaysAgo: 2 }, chase: { code: "VM12", count: 2, lastChasedDaysAgo: 2, dueDaysAgo: 5 } },
    { id: "demo-s14", address: "Top of chain - Oakhurst, Alderford", agency: A, assignedTo: FIC.userTspProgressor, tenure: "freehold", method: "cash_buyer", price: 610000, stage: "ready", vendor: "The Costa family", purchaser: "Downsizers (the Webbs)", vendorSolicitor: "Greenfield & Co", purchaserSolicitor: "Nabarro & Lund", lastActivityDaysAgo: 2, notes: ["Top of the chain - ready, waiting on the links below."], tasks: [{ title: "Hold - cannot exchange until middle link ready", dueDaysAgo: -4 }] },
  ];

  for (const s of specs) {
    const roundId = `${s.id}-round`;
    await db.propertyTransaction.upsert({ where: { id: s.id }, update: {}, create: { id: s.id, propertyAddress: s.address, agencyId: s.agency, assignedUserId: s.assignedTo ?? null, serviceType: s.assignedTo ? "outsourced" : "self_managed", status: "active", isDemo: false, purchasePrice: s.price, tenure: s.tenure, purchaseType: s.method, clientEmailsPaused: !!s.clientEmailsPaused } });
    await db.buyerRound.upsert({ where: { id: roundId }, update: {}, create: { id: roundId, transactionId: s.id, roundNumber: 1 } });
    await db.propertyTransaction.update({ where: { id: s.id }, data: { activeBuyerRoundId: roundId } });

    // Contacts: vendor + purchaser (portal-eligible with tokens so emails can be previewed),
    // plus solicitors + broker (file contacts, no portal).
    const mk = (name: string, role: RoleType, opts: { email?: string; portal?: boolean; token?: string; unsub?: boolean; pauseStep?: boolean } = {}) =>
      db.contact.upsert({ where: { id: `${s.id}-${role}-${name.replace(/[^a-z0-9]/gi, "").slice(0, 10)}` }, update: {}, create: { id: `${s.id}-${role}-${name.replace(/[^a-z0-9]/gi, "").slice(0, 10)}`, propertyTransactionId: s.id, name, roleType: role, email: opts.email ?? null, portalToken: opts.token ?? null, portalEligible: !!opts.portal, buyerRoundId: role === "purchaser" ? roundId : null, unsubscribedAt: opts.unsub ? D(10) : null, stepConfirmPausedAt: opts.pauseStep ? D(5) : null } });
    await mk(s.vendor, "vendor", { email: `${s.id}-v@fic.example`, portal: true, token: `tok-${s.id}-v` });
    await mk(s.purchaser, "purchaser", { email: `${s.id}-b@fic.example`, portal: true, token: `tok-${s.id}-b`, unsub: s.unsubscribePurchaser, pauseStep: s.pausePurchaserStepConfirm });
    if (s.vendorSolicitor) await mk(s.vendorSolicitor, "solicitor", { email: `${s.id}-vs@fic.example` });
    if (s.purchaserSolicitor) await mk(s.purchaserSolicitor, "solicitor", { email: `${s.id}-ps@fic.example` });
    if (s.broker) await mk(s.broker, "broker", { email: `${s.id}-br@fic.example` });

    // Milestones: initialise, then advance through the stage (historical, no side effects).
    await initializeMilestoneCompletions(s.id, s.tenure === "leasehold" ? "leasehold" : "freehold", s.method === "mortgage" ? "mortgage" : "cash_buyer", s.assignedTo ?? FIC.userADirector, roundId, db);
    const defIds = new Map((await db.milestoneDefinition.findMany({ select: { id: true, code: true } })).map((d) => [d.code, d.id]));
    for (const code of STAGE[s.stage]) {
      const id = defIds.get(code);
      if (!id) continue;
      try {
        await completeMilestone({ transactionId: s.id, milestoneDefinitionId: id, confirmer: { kind: "user", id: s.assignedTo ?? FIC.userADirector, name: "Demo seed" }, completedAt: D(Math.max(1, s.lastActivityDaysAgo + 3)), skipSystemSideEffects: true }, db);
      } catch { /* prereq not met for this stage ordering — skip */ }
    }

    // Notes — IDEMPOTENT: createNote mints its own id, so guard on existence to avoid a
    // fresh copy of every seeded note on each re-run (the non-idempotent-seed defect).
    if ((s.notes?.length ?? 0) > 0 && (await db.transactionNote.count({ where: { transactionId: s.id } })) === 0) {
      for (const n of s.notes ?? []) await createNote(s.id, n, s.assignedTo ?? FIC.userADirector, db).catch(() => {});
    }

    // Manual tasks (some overdue: positive dueDaysAgo = past-due) — IDEMPOTENT via the same
    // existence guard (createManualTask mints its own id).
    if ((s.tasks?.length ?? 0) > 0 && (await db.manualTask.count({ where: { transactionId: s.id } })) === 0) {
      for (const t of s.tasks ?? []) {
        await createManualTask({ agencyId: s.agency, createdById: s.assignedTo ?? FIC.userADirector, title: t.title, transactionId: s.id, dueDate: D(t.dueDaysAgo).toISOString() }, db).catch(() => {});
      }
    }

    // Correspondence (OutboundMessage carries both directions via CommType) — IDEMPOTENT:
    // a DETERMINISTIC id per (sale, direction, index) + upsert, so re-running the seed never
    // inserts a second copy of the same message (this is the duplicate-historical-emails
    // defect — previously each `create` minted a fresh cuid on every run).
    for (const [i, m] of (s.inbound ?? []).entries()) {
      const id = `${s.id}-msg-in-${i}`;
      await db.outboundMessage.upsert({ where: { id }, update: {}, create: { id, transactionId: s.id, type: "inbound", method: "email", channel: "email", purpose: "other", status: "sent", contactIds: [], recipientName: m.from, subject: m.subject, content: m.body, createdAt: D(m.daysAgo), updatedAt: D(m.daysAgo), sentAt: D(m.daysAgo) } }).catch(() => {});
    }
    for (const [i, m] of (s.outbound ?? []).entries()) {
      const id = `${s.id}-msg-out-${i}`;
      await db.outboundMessage.upsert({ where: { id }, update: {}, create: { id, transactionId: s.id, type: "outbound", method: "email", channel: "email", purpose: "other", status: "sent", contactIds: [], recipientName: m.to, subject: m.subject, content: m.body, createdById: s.assignedTo ?? FIC.userADirector, createdAt: D(m.daysAgo), updatedAt: D(m.daysAgo), sentAt: D(m.daysAgo) } }).catch(() => {});
    }

    // Outstanding enquiry
    if (s.enquiry) {
      await db.enquiryTracker.upsert({ where: { transactionId: s.id }, update: {}, create: { transactionId: s.id, currentlyWith: s.enquiry.with, outstandingNote: s.enquiry.note, openedAt: D(s.enquiry.openedDaysAgo), lastMovementAt: s.enquiry.lastMovementDaysAgo ? D(s.enquiry.lastMovementDaysAgo) : null, lastChasedAt: s.enquiry.lastChasedDaysAgo ? D(s.enquiry.lastChasedDaysAgo) : null } }).catch(() => {});
    }

    // Chase history
    if (s.chase) {
      const ruleName = `demo ${s.chase.code} chase`;
      const rule = (await db.reminderRule.findFirst({ where: { name: ruleName } })) ?? (await db.reminderRule.create({ data: { name: ruleName, targetMilestoneCode: s.chase.code } }).catch(() => null));
      if (rule) {
        // Deterministic ids + upsert so a re-seed reuses the same chase row (no duplicates).
        const logId = `${s.id}-remlog-${s.chase.code}`;
        const log = await db.reminderLog.upsert({ where: { id: logId }, update: {}, create: { id: logId, transactionId: s.id, reminderRuleId: rule.id, status: "active", nextDueDate: D(s.chase.dueDaysAgo) } }).catch(() => null);
        if (log) {
          const chaseId = `${s.id}-chase-${s.chase.code}`;
          await db.chaseTask.upsert({ where: { id: chaseId }, update: {}, create: { id: chaseId, transactionId: s.id, reminderLogId: log.id, status: "pending", dueDate: D(s.chase.dueDaysAgo), chaseCount: s.chase.count, lastChasedAt: D(s.chase.lastChasedDaysAgo) } }).catch(() => {});
        }
      }
    }

    // On-hold (stalled) files — deterministic id + upsert (one hold period per seeded sale).
    if (s.onHoldReason) {
      const holdId = `${s.id}-hold`;
      await db.transactionHoldPeriod.upsert({ where: { id: holdId }, update: {}, create: { id: holdId, transactionId: s.id, startedAt: D(s.lastActivityDaysAgo), startedById: s.assignedTo ?? FIC.userADirector, reason: s.onHoldReason, plannedEndAt: null } }).catch(() => {});
      await db.propertyTransaction.update({ where: { id: s.id }, data: { status: "on_hold" } }).catch(() => {});
    }

    // Stamp a realistic last-activity age (stalled files look stale).
    await db.propertyTransaction.update({ where: { id: s.id }, data: { lastActivityAt: D(s.lastActivityDaysAgo) } }).catch(() => {});
  }

  // A cross-agency onward chain: demo-s6 (agency A, exchanged) <-> demo-s9 (agency B).
  // Each side sees only its OWN file's private data; the shared chain shows position/status.
  const chainId = "demo-chain-cross";
  await db.propertyChain.upsert({ where: { id: chainId }, update: {}, create: { id: chainId, agencyId: A, name: "Cross-agency demo chain" } }).catch(() => {});
  await db.chainLink.createMany({ data: [{ id: "demo-link-s6", chainId, position: 1, transactionId: "demo-s6" }, { id: "demo-link-s9", chainId, position: 2, transactionId: "demo-s9" }], skipDuplicates: true }).catch(() => {});
  // The in-agency 3-link chain: s12 -> s13 -> s14.
  const chainId2 = "demo-chain-3link";
  await db.propertyChain.upsert({ where: { id: chainId2 }, update: {}, create: { id: chainId2, agencyId: A, name: "Cedar Rise 3-link chain" } }).catch(() => {});
  await db.chainLink.createMany({ data: [{ id: "demo-link-s12", chainId: chainId2, position: 1, transactionId: "demo-s12" }, { id: "demo-link-s13", chainId: chainId2, position: 2, transactionId: "demo-s13" }, { id: "demo-link-s14", chainId: chainId2, position: 3, transactionId: "demo-s14" }], skipDuplicates: true }).catch(() => {});
}
