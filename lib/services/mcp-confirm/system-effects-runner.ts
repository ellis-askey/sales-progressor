// lib/services/mcp-confirm/system-effects-runner.ts
//
// Completion-package slice 3 — the PRIVILEGED, confirmation-specific runner for the
// post-commit side effects of an MCP milestone confirmation. Deliberately lives OUTSIDE
// lib/mcp/** (the restricted-data layer): it is privileged system code invoked BY the
// MCP confirm, not part of the restricted MCP data path — so the MCP no-privileged-
// fallback guard stays blanket-strict, and this runner's privilege is explicit.
// post-commit SYSTEM side effects an MCP milestone confirmation must produce to match
// a TSP-UI confirmation: the transaction status flip, chain-mate notifications, the
// onward-chain cascade, the celebration, the Command Centre events, and the client
// milestone notification (full/short per the I-6 matrix).
//
// WHY privileged: these effects use the module `prisma` / `commandDb` and touch
// cross-scope data (the onward file) + external systems (email, CC) — they cannot run
// on the restricted tsp_mcp connection. This runner is the ONE sanctioned privileged
// confirmation-side-effect path; it is NOT a general gateway. It trusts only the
// durable effect ledger (written atomically inside the restricted confirm tx) + the
// authoritative DB, never live MCP caller params.
//
// Durability model (per-effect ledger, McpConfirmationEffect):
//   • createConfirmationEffects() runs INSIDE the restricted confirm tx, so the effect
//     set exists iff the confirmation committed (UNIQUE(confirmation_key,effect_kind) =>
//     a retried confirm never duplicates the set).
//   • processConfirmationEffects() runs PRIVILEGED — inline right after commit, and
//     swept hourly by the EXISTING outbound drain (recovery only; no new cron). It
//     CLAIMS each row (FOR UPDATE SKIP LOCKED) so concurrent runners never collide.
//   • Per-effect idempotency (investigated per effect):
//       status_flip / chain_notifications / onward_cascade / celebration — naturally
//         idempotent (status guard / queue-unique / step-exists / celebrationSentAt),
//         so retryable; bounded retries then terminal 'failed'.
//       cc_events — recordEvent has NO unique key, so the runner writes the event rows
//         AND the done-marker in ONE transaction => exactly-once, retry re-runs cleanly.
//       client_notification — the client EMAIL is durable + exactly-recoverable: the
//         canonical OutboundEmailQueue carries a deterministic contact idempotency key
//         (@@unique([emailType, sourceId, recipientContactId]) + enqueueEmail's P2002
//         swallow), so re-enqueuing the SAME (type, sale:code, contact) is a safe no-op.
//         The effect is therefore RETRYABLE with done recorded AFTER the send: a crash
//         before the done-marker re-runs on recovery and re-enqueues idempotently — the
//         email is neither lost nor duplicated. (The in-app push / SP-bell inside the
//         shipped notifier remain best-effort fire-and-forget, exactly as a UI confirm —
//         a rare crash-retry may re-ping them; they are not durable client comms.)
//   • A terminal 'failed' effect stays discoverable (status + last_error + attempts)
//     for the future Admin-Centre surface (docs/active/connected-intelligence/
//     19-operational-visibility.md) and manual recovery.

import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { EventType } from "@prisma/client";
import { isMcpDeliveryLive } from "@/lib/services/mcp-controls";
import { extractFirstName } from "@/lib/contacts/displayName";

// ADR-021: the effect kinds that produce EXTERNAL comms (client email + inline push +
// agent emails / chain emails / celebration). In "intercept" delivery mode these are HELD
// (not dispatched) so NO MCP-originated communication reaches a real recipient; the
// internal-consistency kinds (cc_events / status_flip / onward_cascade) still run, so the
// confirmed milestone is never left internally inconsistent. MCP-specific: this runner only
// ever handles MCP confirmations, so normal agent-confirm comms are untouched.
const EXTERNAL_EFFECT_KINDS: ReadonlySet<string> = new Set(["client_notification", "chain_notifications", "celebration"]);

const EXCHANGE_CODES = new Set(["VM19", "PM26"]);
const COMPLETION_CODES = new Set(["VM20", "PM27"]);

export type EffectKind =
  | "cc_events"
  | "client_notification"
  | "chain_notifications"
  | "onward_cascade"
  | "celebration"
  | "status_flip";

// Retryable effects back off (bounded) then go terminal; the external send is NOT
// retried (at-most-once — a retry would risk a duplicate client email).
const EFFECT_POLICY: Record<EffectKind, { retryable: boolean }> = {
  cc_events: { retryable: true }, // co-transacted with the marker => safe to re-run
  chain_notifications: { retryable: true },
  onward_cascade: { retryable: true },
  celebration: { retryable: true },
  status_flip: { retryable: true },
  client_notification: { retryable: true }, // client email idempotent via the queue's contact unique key
};

const MAX_ATTEMPTS = 5;
export const EFFECT_STALE_MS = 10 * 60 * 1000; // a claim older than this is assumed crashed

export interface CreateEffectsInput {
  confirmationKey: string; // stable per confirmation (confirm:<saleId>:<code>)
  transactionId: string;
  milestoneCode: string;
  counterpartCode: string | null; // the bilateral counterpart completed in the same confirm
  side: string;
  actorUserId: string;
  agencyId: string;
}

/** The effect kinds a given confirmation produces (mirrors completeMilestone's gated block). */
function effectKindsFor(code: string, counterpartCode: string | null): EffectKind[] {
  const codes = [code, ...(counterpartCode ? [counterpartCode] : [])];
  const isExchange = codes.some((c) => EXCHANGE_CODES.has(c));
  const isCompletion = codes.some((c) => COMPLETION_CODES.has(c));
  const kinds: EffectKind[] = ["cc_events", "client_notification"];
  if (isExchange) kinds.push("chain_notifications", "onward_cascade");
  if (isCompletion) kinds.push("chain_notifications", "celebration", "status_flip");
  return Array.from(new Set(kinds));
}

/**
 * Create the pending effect rows INSIDE the restricted confirm transaction (so they
 * are atomic with the confirmation). Idempotent via UNIQUE(confirmation_key, kind).
 */
export async function createConfirmationEffects(tx: Prisma.TransactionClient, input: CreateEffectsInput): Promise<void> {
  for (const kind of effectKindsFor(input.milestoneCode, input.counterpartCode)) {
    await tx.$executeRaw`
      INSERT INTO "McpConfirmationEffect"
        (id, confirmation_key, transaction_id, milestone_code, counterpart_code, side, actor_user_id, agency_id, effect_kind, status)
      VALUES (${randomUUID()}, ${input.confirmationKey}, ${input.transactionId}, ${input.milestoneCode}, ${input.counterpartCode}, ${input.side}, ${input.actorUserId}, ${input.agencyId}, ${kind}, 'pending')
      ON CONFLICT (confirmation_key, effect_kind) DO NOTHING`;
  }
}

type EffectRow = {
  id: string; confirmation_key: string; transaction_id: string; milestone_code: string;
  counterpart_code: string | null; side: string; actor_user_id: string; agency_id: string;
  effect_kind: EffectKind; status: string; attempts: number;
};

export interface ProcessResult { claimed: number; done: number; failed: number; retried: number; held: number }

/**
 * Process pending/stale effects (privileged). `confirmationKey` scopes an inline
 * run to one confirmation; omit it for the hourly recovery sweep. `limit` bounds the
 * batch. Concurrency-safe: each row is claimed via FOR UPDATE SKIP LOCKED so two
 * runners never execute the same effect.
 */
export async function processConfirmationEffects(opts: { confirmationKey?: string; limit?: number; db?: PrismaClient } = {}): Promise<ProcessResult> {
  const db = opts.db ?? prisma;
  const limit = opts.limit ?? 50;
  const token = randomUUID();
  const staleCutoff = new Date(Date.now() - EFFECT_STALE_MS);

  // Atomic claim of a bounded batch — pending rows never claimed, or claimed but stale
  // (a crashed runner). FOR UPDATE SKIP LOCKED => concurrent runners take disjoint rows.
  const claimed = opts.confirmationKey
    ? await db.$queryRaw<EffectRow[]>`
        UPDATE "McpConfirmationEffect" SET claimed_at = now(), claim_token = ${token}, attempts = attempts + 1, updated_at = now()
        WHERE id IN (
          SELECT id FROM "McpConfirmationEffect"
          WHERE status = 'pending' AND confirmation_key = ${opts.confirmationKey}
            AND (claimed_at IS NULL OR claimed_at < ${staleCutoff})
          ORDER BY created_at ASC LIMIT ${limit} FOR UPDATE SKIP LOCKED
        )
        RETURNING id, confirmation_key, transaction_id, milestone_code, counterpart_code, side, actor_user_id, agency_id, effect_kind, status, attempts`
    : await db.$queryRaw<EffectRow[]>`
        UPDATE "McpConfirmationEffect" SET claimed_at = now(), claim_token = ${token}, attempts = attempts + 1, updated_at = now()
        WHERE id IN (
          SELECT id FROM "McpConfirmationEffect"
          WHERE status = 'pending' AND (claimed_at IS NULL OR claimed_at < ${staleCutoff})
          ORDER BY created_at ASC LIMIT ${limit} FOR UPDATE SKIP LOCKED
        )
        RETURNING id, confirmation_key, transaction_id, milestone_code, counterpart_code, side, actor_user_id, agency_id, effect_kind, status, attempts`;

  const res: ProcessResult = { claimed: claimed.length, done: 0, failed: 0, retried: 0, held: 0 };
  // ADR-021: read the MCP delivery mode once per batch. Fail-closed: anything but a live
  // production flag => intercept, so external effects are held.
  const deliveryLive = await isMcpDeliveryLive();

  for (const row of claimed) {
    // Interception at the boundary: hold external-sending effects when not live. The
    // milestone stays internally consistent (cc_events/status_flip/onward_cascade still run);
    // nothing is delivered. Held rows are terminal (not re-claimed) until explicitly released.
    if (!deliveryLive && EXTERNAL_EFFECT_KINDS.has(row.effect_kind)) {
      await db.$executeRaw`UPDATE "McpConfirmationEffect" SET status = 'held', last_error = 'delivery intercepted (MCP delivery mode = intercept)', updated_at = now() WHERE id = ${row.id}`;
      res.held++;
      continue;
    }
    // Authoritative re-validation (never trust caller params): the transaction must
    // exist and the milestone must actually be complete before any effect fires.
    const valid = await validateConfirmation(db, row);
    if (!valid) {
      await markFailed(db, row.id, "confirmation no longer valid (transaction/milestone state)");
      res.failed++;
      continue;
    }

    try {
      if (row.effect_kind === "cc_events") {
        // Exactly-once: write every event row AND the done-marker in ONE transaction.
        await db.$transaction(async (tx) => {
          await writeConfirmationEvents(tx, row);
          await tx.$executeRaw`UPDATE "McpConfirmationEffect" SET status = 'done', updated_at = now() WHERE id = ${row.id}`;
        });
        res.done++;
      } else {
        // Idempotent effects (incl. client_notification — the client email is deduped
        // by the queue's contact unique key): RUN, then record done. A crash before the
        // done-marker re-runs on recovery and re-enqueues/-applies idempotently, so
        // nothing is lost or duplicated.
        if (row.effect_kind === "client_notification") await runClientNotification(db, row);
        else await runIdempotentEffect(db, row);
        await db.$executeRaw`UPDATE "McpConfirmationEffect" SET status = 'done', updated_at = now() WHERE id = ${row.id}`;
        res.done++;
      }
    } catch (err) {
      const msg = (err as Error).message?.slice(0, 500) ?? "unknown";
      const policy = EFFECT_POLICY[row.effect_kind];
      if (!policy.retryable || row.attempts >= MAX_ATTEMPTS) {
        await markFailed(db, row.id, msg);
        res.failed++;
      } else {
        // Leave pending (claim cleared) for a bounded retry on a later tick.
        await db.$executeRaw`UPDATE "McpConfirmationEffect" SET status = 'pending', claimed_at = NULL, claim_token = NULL, last_error = ${msg}, updated_at = now() WHERE id = ${row.id}`;
        res.retried++;
      }
    }
  }
  return res;
}

async function markFailed(db: PrismaClient, id: string, error: string): Promise<void> {
  await db.$executeRaw`UPDATE "McpConfirmationEffect" SET status = 'failed', last_error = ${error}, updated_at = now() WHERE id = ${id}`;
}

async function validateConfirmation(db: PrismaClient, row: EffectRow): Promise<boolean> {
  if (row.milestone_code === "PM6" || row.milestone_code === "PM9") {
    const { bookingNotice } = await import("./client-notification");
    const notice = await bookingNotice(db, row.transaction_id, row.milestone_code);
    return !!notice && row.confirmation_key.endsWith(":visit:" + notice.fingerprint);
  }
  const t = await db.propertyTransaction.findUnique({ where: { id: row.transaction_id }, select: { id: true, isDemo: true } });
  if (!t || t.isDemo) return false;
  const done = await db.milestoneCompletion.findFirst({
    where: { transactionId: row.transaction_id, milestoneDefinition: { code: row.milestone_code }, state: "complete" },
    select: { id: true },
  });
  return !!done;
}

// ── executors ────────────────────────────────────────────────────────────────

async function runIdempotentEffect(db: PrismaClient, row: EffectRow): Promise<void> {
  const codes = [row.milestone_code, ...(row.counterpart_code ? [row.counterpart_code] : [])];
  switch (row.effect_kind) {
    case "status_flip": {
      const { maybeAutoCompleteTransaction } = await import("@/lib/services/milestones");
      await maybeAutoCompleteTransaction(row.transaction_id, { actorUserId: row.actor_user_id });
      return;
    }
    case "chain_notifications": {
      const { enqueueChainMilestoneNotifications } = await import("@/lib/email/chainNotifications");
      if (codes.some((c) => EXCHANGE_CODES.has(c))) await enqueueChainMilestoneNotifications(row.transaction_id, "EXCHANGE");
      if (codes.some((c) => COMPLETION_CODES.has(c))) await enqueueChainMilestoneNotifications(row.transaction_id, "COMPLETION");
      return;
    }
    case "onward_cascade": {
      const { cascadeOnwardExchange } = await import("@/lib/services/onward");
      if (codes.includes("VM19")) await cascadeOnwardExchange(row.transaction_id, "onward_purchase");
      if (codes.includes("PM26")) await cascadeOnwardExchange(row.transaction_id, "related_sale");
      return;
    }
    case "celebration": {
      const { maybeEnqueueCelebration } = await import("@/lib/email/chainNotifications");
      await maybeEnqueueCelebration(row.transaction_id);
      return;
    }
    default:
      throw new Error(`not an idempotent effect: ${row.effect_kind}`);
  }
}

// CC events, co-transacted with the done-marker. Fires milestone_confirmed for each
// completed side + the exchange/completion event, gated to the vendor-side code so
// each real-world occurrence emits exactly once across the bilateral pair (matches
// completeMilestone's gating). Event has no unique key, so the enclosing transaction
// is the exactly-once guarantee.
async function writeConfirmationEvents(tx: Prisma.TransactionClient, row: EffectRow): Promise<void> {
  const t = await tx.propertyTransaction.findUnique({ where: { id: row.transaction_id }, select: { agencyId: true } });
  const codes = [row.milestone_code, ...(row.counterpart_code ? [row.counterpart_code] : [])];
  for (const code of codes) {
    await tx.event.create({
      data: {
        type: EventType.milestone_confirmed,
        userId: row.actor_user_id,
        entityType: "PropertyTransaction",
        entityId: row.transaction_id,
        metadata: { code, confirmedByMcp: true },
      },
    });
  }
  if (codes.includes("VM19")) {
    await tx.event.create({ data: { type: EventType.contracts_exchanged, userId: row.actor_user_id, entityType: "PropertyTransaction", entityId: row.transaction_id, agencyId: t?.agencyId ?? undefined } });
  }
  if (codes.includes("VM20")) {
    await tx.event.create({ data: { type: EventType.sale_completed, userId: row.actor_user_id, entityType: "PropertyTransaction", entityId: row.transaction_id, agencyId: t?.agencyId ?? undefined } });
  }
}

// The client milestone notification — the I-6 matrix, per recipient, buyer/seller
// INDEPENDENT, revalidating prefs + transaction state before executing. FULL goes
// through the shipped sendMilestoneConfirmationNotifications (with a per-recipient skip
// set — no parallel rendering); SHORT/HELD go through the I-6 canonical paths.
async function runClientNotification(db: PrismaClient, row: EffectRow): Promise<void> {
  const { resolveClientNotificationPlan, applyClientNotificationPlan } = await import("@/lib/services/mcp-confirm/client-notification");
  const plan = await resolveClientNotificationPlan(db, row.transaction_id, row.milestone_code);
  await applyClientNotificationPlan(db, row, plan);
}

// ── Plain-English description of a confirmation's downstream effects ──────────────
// Read-only. Reads the effect ledger + resolves the per-recipient client-notification
// outcome (WITHOUT sending) so confirm_milestone can report the ACTUAL persisted outcome
// of each effect — completed / held / suppressed / pending / failed — and never describe
// an intercepted notification as sent or delivered.
const EFFECT_LABELS: Record<string, string> = {
  cc_events: "Internal activity log",
  client_notification: "Client notifications",
  status_flip: "Completion status update",
  onward_cascade: "Onward-chain cascade",
  chain_notifications: "Chain-party notifications",
  celebration: "Chain completion celebration",
};
function mapEffectStatus(s: string): "completed" | "held" | "pending" | "failed" {
  return s === "done" ? "completed" : s === "held" ? "held" : s === "failed" ? "failed" : "pending";
}
export interface ConfirmationEffectReport {
  effects: Array<{ effect: string; label: string; status: "completed" | "held" | "pending" | "failed" }>;
  notifications: {
    delivery: "intercepted_held" | "live";
    recipients: Array<{ party: "seller" | "buyer"; name: string; outcome: "notified" | "held" | "suppressed" | "pending"; reason?: string }>;
  } | null;
}
export async function describeConfirmationEffects(confirmationKey: string, db: PrismaClient = prisma): Promise<ConfirmationEffectReport> {
  const rows = await db.mcpConfirmationEffect.findMany({
    where: { confirmationKey },
    select: { effectKind: true, status: true, transactionId: true, milestoneCode: true },
    orderBy: { createdAt: "asc" },
  });
  const effects = rows.map((r) => ({ effect: r.effectKind, label: EFFECT_LABELS[r.effectKind] ?? r.effectKind, status: mapEffectStatus(r.status) }));

  let notifications: ConfirmationEffectReport["notifications"] = null;
  const notif = rows.find((r) => r.effectKind === "client_notification");
  if (notif) {
    const deliveryLive = await isMcpDeliveryLive();
    const { resolveClientNotificationPlan } = await import("@/lib/services/mcp-confirm/client-notification");
    const plan = await resolveClientNotificationPlan(db, notif.transactionId, notif.milestoneCode); // read-only; does NOT send
    const recipients = plan.recipients.map((r) => {
      const party = (r.side === "vendor" ? "seller" : "buyer") as "seller" | "buyer";
      const first = extractFirstName(r.name) || party;
      if (r.decision === "suppressed") return { party, name: first, outcome: "suppressed" as const, reason: r.suppressionReason ?? "opted out or paused" };
      // Held wholesale when delivery isn't live (staging / intercept) — never reported as sent.
      if (notif.status === "failed") return { party, name: first, outcome: "suppressed" as const, reason: "Confirmation delivery failed" };
      if (!deliveryLive || notif.status === "held") return { party, name: first, outcome: "held" as const, reason: "intercepted on this environment (generated, held, not sent)" };
      if (notif.status !== "done") return { party, name: first, outcome: "pending" as const, reason: "Delivery still pending" };
      return { party, name: first, outcome: (r.decision === "deferred" ? "pending" : "notified") as "pending" | "notified" };
    });
    notifications = { delivery: deliveryLive ? "live" : "intercepted_held", recipients };
  }
  return { effects, notifications };
}
