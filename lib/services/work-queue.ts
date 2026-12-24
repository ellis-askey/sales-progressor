import { agentAssignedTransactionWhere } from "@/lib/services/agent";
import { getSignedUrlMap } from "@/lib/supabase-storage";
import { prisma } from "@/lib/prisma";
import type { AgentVisibility } from "./agent";
import type { TransactionStatus, Prisma } from "@prisma/client";
import { roundScopedOR, loadActiveRoundIds } from "@/lib/services/round-scope";
import { TSP_ONLY_TX_WHERE } from "@/lib/security/access-scope";
import { VENDOR_SOLICITOR_CODES, PURCHASER_SOLICITOR_CODES } from "@/lib/solicitor-confirm/codes";
import { resolveSolicitorContactForAgency } from "@/lib/services/solicitor-cc";

const DRAFT = "draft" as TransactionStatus;

// Alert types + ALERT_CONFIG now live in the client-safe lib/services/work-queue-
// alerts module (so client components can import them without pulling this server
// module's graph into the browser bundle). Re-exported here so existing server-side
// importers of work-queue keep their import path unchanged.
export { ALERT_CONFIG } from "./work-queue-alerts";
export type { AlertType, WorkQueueItem } from "./work-queue-alerts";
import type { WorkQueueItem } from "./work-queue-alerts";
import { computeWorkQueueAlerts } from "./work-queue-alerts";

export function txWhereWorkQueue(vis: AgentVisibility): Prisma.PropertyTransactionWhereInput {
  // Internal staff paths — checked first; agent callers have internalMode undefined.
  // admin_all: filter to outsourced only. Internal team never progresses
  // self_managed files (those belong to the customer agency and appear on
  // the agency's own work queue). Fixed 2026-07-06 alongside the sibling
  // bug in lib/services/reminders.ts:260.
  // admin_all = TSP: only TSP's own outsourced files, never an external business's.
  if (vis.internalMode === "admin_all") return { serviceType: "outsourced", isDemo: false, ...TSP_ONLY_TX_WHERE }; // isDemo:false — finding A, paired with reminders.ts + agent.ts admin_all
  if (vis.internalMode === "assigned")  return agentAssignedTransactionWhere(vis);
  // Agent paths. serviceType: "self_managed" added 2026-08-09 (founder
  // rule): agencies only chase files they progress themselves — outsourced
  // files are the SP team's job, so their file-alerts / reminders don't
  // belong on the agency's work queue. Mirrors getAgentReminderLogs, whose
  // agent path already excludes outsourced files.
  // isDemo:false on every agent path — the demo showcase file is self_managed
  // and same-agency, so without this its seeded reminders would surface on the
  // director's cross-file work queue the moment they add a real self-managed
  // file. The demo is a teaching aid, never real work.
  if (vis.seeAll) {
    if (vis.firmName) {
      return { agencyId: vis.agencyId, serviceType: "self_managed" as const, isDemo: false, agentUser: { firmName: vis.firmName } };
    }
    return { agencyId: vis.agencyId, serviceType: "self_managed" as const, isDemo: false };
  }
  // "Just mine" = files I agreed (agentUserId) OR am assigned to progress
  // (assignedUserId), matching the Hub + reminders.ts so an in-house progressor's
  // work queue isn't empty.
  return { agencyId: vis.agencyId, OR: [{ agentUserId: vis.userId }, { assignedUserId: vis.userId }], serviceType: "self_managed" as const, isDemo: false };
}

// Lightweight {id, address} list of the files this user can attach a to-do to
// (their active / on-hold files). Feeds the property picker on the To-Do add form.
function attachableQuery(vis: AgentVisibility) {
  return {
    where: { ...txWhereWorkQueue(vis), status: { in: ["active", "on_hold"] } },
    orderBy: { propertyAddress: "asc" },
    take: 300,
  } satisfies Prisma.PropertyTransactionFindManyArgs;
}

export async function listAttachableFiles(vis: AgentVisibility): Promise<{ id: string; propertyAddress: string }[]> {
  return prisma.propertyTransaction.findMany({
    ...attachableQuery(vis),
    select: { id: true, propertyAddress: true },
  });
}

export async function listTaskProperties(vis: AgentVisibility) {
  const files = await prisma.propertyTransaction.findMany({
    ...attachableQuery(vis),
    select: { id: true, propertyAddress: true, photoStoragePath: true },
  });
  const paths = files.flatMap(file => file.photoStoragePath ? [file.photoStoragePath] : []);
  const signed = paths.length ? await getSignedUrlMap(paths).catch(() => null) : null;
  return files.map(({id, propertyAddress, photoStoragePath}) => ({
    id, propertyAddress, photoUrl: photoStoragePath ? signed?.get(photoStoragePath) ?? null : null,
  }));
}

export async function getWorkQueueItems(vis: AgentVisibility): Promise<WorkQueueItem[]> {
  const now = new Date();
  const staleThreshold = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
  const newFileGrace = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);

  const exchangeDefs = await prisma.milestoneDefinition.findMany({
    where: { code: { in: ["VM19", "PM26"] } },
    select: { id: true },
  });
  const exchangeDefIds = new Set(exchangeDefs.map((d) => d.id));

  // Stage-aware solicitor alert (Resilience audit PR 4, Trigger A). We only
  // alert about an unreachable solicitor once that side has a solicitor step
  // LIVE (available) — the point our chase engine would begin chasing them,
  // not from day one.
  const solicitorDefs = await prisma.milestoneDefinition.findMany({
    where: { code: { in: [...VENDOR_SOLICITOR_CODES, ...PURCHASER_SOLICITOR_CODES] } },
    select: { id: true, code: true },
  });
  const vendorSolicitorDefIds = new Set(solicitorDefs.filter((d) => VENDOR_SOLICITOR_CODES.has(d.code)).map((d) => d.id));
  const purchaserSolicitorDefIds = new Set(solicitorDefs.filter((d) => PURCHASER_SOLICITOR_CODES.has(d.code)).map((d) => d.id));
  const allSolicitorDefIds = solicitorDefs.map((d) => d.id);

  // Phase 4 (2026-09-18, PERF-12): computed once — this scan used to run
  // twice per request with byte-identical arguments (here and in the
  // available-solicitor-steps query below).
  const activeRoundIds = await loadActiveRoundIds({
    ...txWhereWorkQueue(vis),
    status: "active" as TransactionStatus,
  });

  const transactions = await prisma.propertyTransaction.findMany({
    where: {
      ...txWhereWorkQueue(vis),
      // On-hold files don't surface on the work queue — see lib/services/reminders.ts
      // getAgentReminderLogs for the matching exclusion.
      status: "active" as TransactionStatus,
    },
    select: {
      id: true,
      agencyId: true, // owning agency — keys the per-agency handler override
      propertyAddress: true,
      status: true,
      expectedExchangeDate: true,
      overridePredictedDate: true,
      vendorSolicitorFirmId: true,
      purchaserSolicitorFirmId: true,
      vendorSolicitorContact: { select: { id: true, email: true, secondaryEmail: true } },
      purchaserSolicitorContact: { select: { id: true, email: true, secondaryEmail: true } },
      createdAt: true,
      agentUser: { select: { id: true, name: true } },
      contacts: { select: { name: true, roleType: true } },
      // PHASE 1 (a)-CLASS resolved — Phase-3 OR scope below. The
      // archived-round PM26/VM19 of a relisted file no longer makes
      // hasExchanged read true; the OR clause restricts MC visibility
      // to file-level (vendor) + active-round rows.
      milestoneCompletions: {
        where: { state: "complete", OR: roundScopedOR(activeRoundIds) },
        select: {
          milestoneDefinitionId: true,
          completedAt: true,
          eventDate: true,
          reconciledAtExchange: true,
          reconciledAtClaim: true,
        },
        orderBy: { completedAt: "desc" },
      },
    },
  });

  // Which sides have a solicitor step currently AVAILABLE (live, awaiting
  // confirmation) — the "we'd be chasing this solicitor now" signal.
  const txIds = transactions.map((t) => t.id);
  const availableSolicitorSteps = txIds.length
    ? await prisma.milestoneCompletion.findMany({
        where: {
          transactionId: { in: txIds },
          milestoneDefinitionId: { in: allSolicitorDefIds },
          state: "available",
          OR: roundScopedOR(activeRoundIds),
        },
        select: { transactionId: true, milestoneDefinitionId: true },
      })
    : [];
  const solicitorStageByTx = new Map<string, { vendor: boolean; purchaser: boolean }>();
  for (const s of availableSolicitorSteps) {
    const e = solicitorStageByTx.get(s.transactionId) ?? { vendor: false, purchaser: false };
    if (vendorSolicitorDefIds.has(s.milestoneDefinitionId)) e.vendor = true;
    if (purchaserSolicitorDefIds.has(s.milestoneDefinitionId)) e.purchaser = true;
    solicitorStageByTx.set(s.transactionId, e);
  }

  const items: WorkQueueItem[] = [];

  for (const tx of transactions) {
    // Per-file alert rules now live in the client-safe lib/services/work-queue-
    // alerts module (computeWorkQueueAlerts) so the MCP get_work_queue tool can
    // produce byte-identical alerts through the restricted role. Effective last
    // activity (for "stale") = most recent of a genuine non-reconciled completion's
    // completedAt, a reconciledAtClaim completion's eventDate (backdated real-world
    // activity), and tx.createdAt — all computed inside computeWorkQueueAlerts.
    // Solicitor unreachable fires ONLY once that side has a solicitor step live AND
    // we still can't reach a solicitor there (recomputed live, self-clears).
    const solicitorStage = solicitorStageByTx.get(tx.id) ?? { vendor: false, purchaser: false };
    // The "solicitor unreachable" alert must judge reachability on the EFFECTIVE
    // email (the agency's override wins), so a handler the agency supplied an email
    // for doesn't raise a false "can't reach the solicitor" flag. Only resolve when
    // the shared email is missing, keeping the common path query-free.
    const vendorSolicitorEmail = tx.vendorSolicitorContact?.email
      ?? (tx.vendorSolicitorContact ? (await resolveSolicitorContactForAgency(tx.vendorSolicitorContact, tx.agencyId))?.email ?? null : null);
    const purchaserSolicitorEmail = tx.purchaserSolicitorContact?.email
      ?? (tx.purchaserSolicitorContact ? (await resolveSolicitorContactForAgency(tx.purchaserSolicitorContact, tx.agencyId))?.email ?? null : null);
    const alerts = computeWorkQueueAlerts(tx, {
      now,
      staleThreshold,
      newFileGrace,
      exchangeDefIds,
      solicitorStage,
      vendorSolicitorEmail,
      purchaserSolicitorEmail,
    });

    if (alerts.length === 0) continue;

    items.push({
      id: tx.id,
      propertyAddress: tx.propertyAddress,
      status: tx.status,
      expectedExchangeDate: tx.expectedExchangeDate,
      alerts,
      vendors: tx.contacts.filter((c) => c.roleType === "vendor").map((c) => c.name),
      purchasers: tx.contacts.filter((c) => c.roleType === "purchaser").map((c) => c.name),
      lastActivityAt: tx.milestoneCompletions[0]?.completedAt ?? null,
      agentUser: tx.agentUser,
      createdAt: tx.createdAt,
    });
  }

  // Sort: overdue exchange first, then by alert count
  return items.sort((a, b) => {
    const aOverdue = a.alerts.includes("overdue_exchange") ? 0 : 1;
    const bOverdue = b.alerts.includes("overdue_exchange") ? 0 : 1;
    if (aOverdue !== bOverdue) return aOverdue - bOverdue;
    return b.alerts.length - a.alerts.length;
  });
}
