// Automation coverage rollup for /agent/automated-emails.
//
// One row per ACTIVE file in the caller's scope, bucketed into how well
// automation can actually run on it. Answers "for every file we're watching,
// is automation set up and running?" — the health question the KPIs and the
// per-email feed can't, because they only see emails that already exist.
//
//   covered   — automation on, every client contact has an address. Healthy.
//   needInfo  — automation on, but a client contact has no email, so the chase
//               engine can't reach them (it requires an address). A setup gap.
//   paused    — automation is off for this file: the global gate, the agency
//               toggle, or the per-file pause. Nothing sends until resumed.
//
// Scoped through resolveEmailScope like every other module on this surface, so
// the rollup can never count a file the viewer may not see. The needInfo bucket
// is the file-level companion to the "missing email" cards in Needs attention.

import { prisma } from "@/lib/prisma";
import { resolveEmailScope, type EmailScopeInput, type ResolvedEmailScope } from "@/lib/services/automated-emails-scope";
import { queueProblemOr, solicitorProblemWhere } from "@/lib/services/automated-emails-overview";
import { sidesWithNoEmail, sidesOptedOut } from "@/lib/contacts/round-scope";
import { signPhotosByTx } from "@/lib/services/property-photos";

// The chase cron's global gate (mirrors automated-emails-preview.ts). Anything
// other than the literal "true" leaves every file's chases dormant.
function chaseGloballyPaused(): boolean {
  return process.env.CLIENT_CHASE_ENABLED !== "true";
}

export type AutomationCoverage = {
  total: number;    // active files in scope
  covered: number;
  needInfo: number;
  optedOut: number; // a whole client side has an address but has unsubscribed
  paused: number;
};

export async function getAutomationCoverage(input: EmailScopeInput, visible?: ResolvedEmailScope): Promise<AutomationCoverage> {
  const { txIds } = visible ?? await resolveEmailScope(input);
  if (txIds.length === 0) return { total: 0, covered: 0, needInfo: 0, optedOut: 0, paused: 0 };

  const globalOff = chaseGloballyPaused();
  const txs = await prisma.propertyTransaction.findMany({
    where: { id: { in: txIds }, status: "active" },
    select: {
      id: true,
      clientEmailsPaused: true,
      activeBuyerRoundId: true,
      agency: { select: { chaseEmailsEnabled: true } },
      contacts: {
        where: { roleType: { in: ["vendor", "purchaser"] } },
        select: { roleType: true, email: true, buyerRoundId: true, unsubscribedAt: true },
      },
    },
  });

  let covered = 0;
  let needInfo = 0;
  let optedOut = 0;
  let paused = 0;
  for (const t of txs) {
    // Match the connector's queue filter for a relist. A purchaser without
    // the current round cannot supply a working address for that buyer.
    const clients = visible ? t.contacts.filter(c =>
      c.roleType !== "purchaser" || c.buyerRoundId === t.activeBuyerRoundId,
    ) : t.contacts;
    // Most-global pause wins, matching the preview service's pause precedence.
    if (globalOff || t.agency?.chaseEmailsEnabled === false || t.clientEmailsPaused) {
      paused++;
      continue;
    }
    // needInfo only when a whole SIDE has no emailable contact (per-side,
    // round-scoped) — a couple with one address between them is reachable.
    if (sidesWithNoEmail(clients, t.activeBuyerRoundId).length > 0) { needInfo++; continue; }
    // optedOut: the side HAS an address but every addressed contact has
    // unsubscribed — a consent opt-out, not a setup gap. Distinct from a bounce.
    if (sidesOptedOut(clients, t.activeBuyerRoundId).length > 0) { optedOut++; continue; }
    covered++;
  }

  return { total: txs.length, covered, needInfo, optedOut, paused };
}

// ── Per-file rollup (the Files tab) ──────────────────────────────────────────

export type FileCoverageStatus = "covered" | "needInfo" | "paused";

export type FileAutomationRow = {
  txId: string;
  address: string;
  photoUrl?: string | null;    // signed property photo (null → house fallback)
  status: FileCoverageStatus;
  pauseReason: "global" | "agency" | "file" | null;
  clientOptOut?: boolean;
  pendingCount: number;
  nextSendAt: Date | null;
  issuesCount: number;
};

// One row per ACTIVE file in scope: its coverage status plus the live counts
// an agent scans for (what's queued, when the next send is, how many issues).
// Aggregated in memory — Prisma can't groupBy across the recipientContact
// relation, and pre-launch volumes are small. `search` narrows by address.
// Per-file issues use the ONE shared problem predicate + window (truth pass
// 2026-10-21) so this view can never disagree with the banner or Problems tab.
export async function getAutomationFiles(input: EmailScopeInput, search?: string, periodDays = 30, visible?: ResolvedEmailScope): Promise<FileAutomationRow[]> {
  const { txIds, txAddressById, queueScope, solicitorScope } = visible ?? await resolveEmailScope(input);
  if (txIds.length === 0) return [];
  const globalOff = chaseGloballyPaused();
  const now = new Date();
  const problemsFrom = new Date(now.getTime() - periodDays * 86_400_000);

  const [txs, pendingRows, queueIssues, solIssues] = await Promise.all([
    prisma.propertyTransaction.findMany({
      where: { id: { in: txIds }, status: "active" },
      select: {
        id: true,
        clientEmailsPaused: true,
        activeBuyerRoundId: true,
        agency: { select: { chaseEmailsEnabled: true } },
        contacts: { where: { roleType: { in: ["vendor", "purchaser"] } }, select: { roleType: true, email: true, buyerRoundId: true, unsubscribedAt: true } },
      },
    }),
    prisma.outboundEmailQueue.findMany({
      where: { ...queueScope, sentAt: null, errorAt: null },
      select: { scheduledFor: true, recipientContact: { select: { propertyTransactionId: true } } },
      take: 20000,
    }),
    prisma.outboundEmailQueue.findMany({
      where: { ...queueScope, OR: queueProblemOr(problemsFrom, now) },
      select: { recipientContact: { select: { propertyTransactionId: true } } },
      take: 20000,
    }),
    prisma.outboundMessage.findMany({
      where: solicitorProblemWhere(solicitorScope, problemsFrom, now),
      select: { transactionId: true },
      take: 20000,
    }),
  ]);

  const pendingByFile = new Map<string, { count: number; next: Date | null }>();
  for (const r of pendingRows) {
    const id = r.recipientContact?.propertyTransactionId;
    if (!id) continue;
    const cur = pendingByFile.get(id) ?? { count: 0, next: null };
    cur.count++;
    if (!cur.next || r.scheduledFor < cur.next) cur.next = r.scheduledFor;
    pendingByFile.set(id, cur);
  }

  const issuesByFile = new Map<string, number>();
  for (const r of queueIssues) {
    const id = r.recipientContact?.propertyTransactionId;
    if (id) issuesByFile.set(id, (issuesByFile.get(id) ?? 0) + 1);
  }
  for (const m of solIssues) {
    if (m.transactionId) issuesByFile.set(m.transactionId, (issuesByFile.get(m.transactionId) ?? 0) + 1);
  }

  const needle = search?.trim().toLowerCase();
  const rows: FileAutomationRow[] = [];
  for (const t of txs) {
    // Match the connector's queue filter for a relist. A purchaser without
    // the current round cannot supply a working address for that buyer.
    const clients = visible ? t.contacts.filter(c =>
      c.roleType !== "purchaser" || c.buyerRoundId === t.activeBuyerRoundId,
    ) : t.contacts;
    const address = txAddressById.get(t.id) ?? "(unknown file)";
    if (needle && !address.toLowerCase().includes(needle)) continue;

    let status: FileCoverageStatus;
    let pauseReason: FileAutomationRow["pauseReason"] = null;
    if (globalOff) { status = "paused"; pauseReason = "global"; }
    else if (t.agency?.chaseEmailsEnabled === false) { status = "paused"; pauseReason = "agency"; }
    else if (t.clientEmailsPaused) { status = "paused"; pauseReason = "file"; }
    else if (sidesWithNoEmail(clients, t.activeBuyerRoundId).length > 0) { status = "needInfo"; }
    else { status = "covered"; }

    const pending = pendingByFile.get(t.id);
    rows.push({
      txId: t.id,
      address,
      status,
      pauseReason,
      ...(input.accessScope ? { clientOptOut: status === "covered" && sidesOptedOut(clients, t.activeBuyerRoundId).length > 0 } : {}),
      pendingCount: pending?.count ?? 0,
      nextSendAt: pending?.next ?? null,
      issuesCount: issuesByFile.get(t.id) ?? 0,
    });
  }

  // Attention first: issues, then need-info, then paused, then covered; within
  // each, more issues / more pending first, then alphabetical for a stable feed.
  const rank = (r: FileAutomationRow): number =>
    r.issuesCount > 0 ? 0 : r.status === "needInfo" ? 1 : r.status === "paused" ? 2 : 3;
  rows.sort((a, b) =>
    rank(a) - rank(b) ||
    b.issuesCount - a.issuesCount ||
    b.pendingCount - a.pendingCount ||
    a.address.localeCompare(b.address),
  );

  // A restricted text report must never sign or return property images.
  if (visible) return rows;

  // Property photos — one query + batch-sign, so each file row shows its property.
  const photoByTx = await signPhotosByTx(rows.map((r) => r.txId));
  for (const r of rows) r.photoUrl = photoByTx.get(r.txId) ?? null;

  return rows;
}
