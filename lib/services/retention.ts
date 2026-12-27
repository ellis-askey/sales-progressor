/**
 * Retention email service for Sales Progressor.
 *
 * Two entry points:
 *   maybeFireFirstExchangeEmail  — called after exchange milestone commits
 *   runRetentionEmailSweep       — daily cron sweep for all other emails
 *
 * Hard constraints:
 *   - All sends go via lib/email.ts (existing SendGrid pipeline)
 *   - Reply-to is always inbox@thesalesprogressor.co.uk
 *   - From-address is updates@thesalesprogressor.co.uk (DEFAULT_FROM in lib/email.ts)
 *   - retentionEmailOptOut skips emails 4, 5, 6 only (1, 2, 3 are transactional)
 *   - RetentionEmailLog row written on success only — never on failure
 */

import { createHmac } from "crypto";
import { prisma } from "@/lib/prisma";
import { sendAgentEmail } from "@/lib/email/agent-log";
import { outsourcedIntakeEnabled } from "@/lib/progression/flags";
import { isFlatFiftyVersion, WELCOME_EXCHANGE_VERSION } from "@/lib/billing/pricing-version";
import { extractFirstName } from "@/lib/contacts/displayName";
import {
  buildRetentionEmail,
  type RetentionEmailKey,
  type PropertyCardVars,
  TRANSACTIONAL_EMAIL_KEYS,
} from "@/lib/emails/retention";
import { getSignedUrl } from "@/lib/supabase-storage";

const REPLY_TO = "inbox@thesalesprogressor.co.uk";
const SYSTEM_FROM_DOMAIN = "updates@thesalesprogressor.co.uk";

// ─── Token helpers ────────────────────────────────────────────────────────────

function signToken(userId: string): string {
  const secret = process.env.NEXTAUTH_SECRET ?? "";
  return createHmac("sha256", secret).update(userId).digest("hex") + "." + userId;
}

function verifyToken(token: string): string | null {
  const dotIndex = token.indexOf(".");
  if (dotIndex === -1) return null;
  const sig = token.slice(0, dotIndex);
  const userId = token.slice(dotIndex + 1);
  if (!userId) return null;
  const expected = createHmac("sha256", process.env.NEXTAUTH_SECRET ?? "")
    .update(userId)
    .digest("hex");
  return sig === expected ? userId : null;
}

export { verifyToken };

export function generateUnsubscribeUrl(userId: string): string {
  const token = signToken(userId);
  const base = process.env.NEXTAUTH_URL ?? "";
  return `${base}/api/retention/unsubscribe?token=${token}`;
}

// ─── Property card (stuck_day_3) ──────────────────────────────────────────────

const EMAIL_FALLBACK_PHOTO = "https://portal.thesalesprogressor.co.uk/emails/empty-chain-prop.png";
const PHOTO_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days — long enough that a later open still shows the photo

// Split "12 Oak Avenue, Kingston upon Thames, KT1 2AB" into line / town / postcode.
function parseAddress(full: string): { line: string; town: string; postcode: string } {
  const parts = full.split(",").map((s) => s.trim()).filter(Boolean);
  const ukPostcode = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;
  let postcode = "";
  if (parts.length > 1 && ukPostcode.test(parts[parts.length - 1])) postcode = parts.pop() ?? "";
  const line = parts.shift() ?? full;
  return { line, town: parts.join(", "), postcode };
}

async function buildPropertyCard(tx: {
  propertyAddress: string;
  purchasePrice: number | null;
  tenure: string | null;
  purchaseType: string | null;
  photoStoragePath: string | null;
  createdAt: Date;
}): Promise<PropertyCardVars> {
  const { line, town, postcode } = parseAddress(tx.propertyAddress);

  // The file's own photo (signed, long TTL) or the hosted fallback.
  let photoUrl = EMAIL_FALLBACK_PHOTO;
  if (tx.photoStoragePath) {
    photoUrl = await getSignedUrl(tx.photoStoragePath, PHOTO_TTL_SECONDS).catch(() => EMAIL_FALLBACK_PHOTO);
  }

  // Price (stored in pence) → "£525,000"; if none, fall back to the buyer's
  // method. Both cash types read "Cash" so the value stays short on mobile.
  const hasPrice = tx.purchasePrice != null;
  const saleLabel = hasPrice ? "Sale" : "Purchase";
  const saleValue = hasPrice
    ? `£${Math.round(tx.purchasePrice! / 100).toLocaleString("en-GB")}`
    : tx.purchaseType === "mortgage" ? "Mortgage" : "Cash";

  const tenure = tx.tenure === "leasehold" ? "Leasehold" : tx.tenure === "freehold" ? "Freehold" : "—";
  const added = tx.createdAt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });

  return { addressLine: line, town, postcode, photoUrl, saleLabel, saleValue, tenure, added };
}

// ─── Lifecycle/retention kill switch (Agency.retentionEmailsPaused) ───────────
// A paused agency gets NO welcome, nudge or celebration — for trial/managed
// customers who shouldn't be re-engaged. The sweep excludes them at the query
// (pausedAgencyIds); the event-fired celebrations + the welcome senders check
// isAgencyRetentionPaused directly, since those don't run through the sweep.

export async function isAgencyRetentionPaused(agencyId: string | null | undefined): Promise<boolean> {
  if (!agencyId) return false;
  const a = await prisma.agency.findUnique({ where: { id: agencyId }, select: { retentionEmailsPaused: true } });
  return !!a?.retentionEmailsPaused;
}

async function pausedAgencyIds(): Promise<string[]> {
  const rows = await prisma.agency.findMany({ where: { retentionEmailsPaused: true }, select: { id: true } });
  return rows.map((r) => r.id);
}

// ─── Internal send helper ─────────────────────────────────────────────────────

async function sendRetentionEmail({
  user,
  emailKey,
  vars,
}: {
  user: { id: string; email: string; name: string; agencyId: string | null };
  emailKey: RetentionEmailKey;
  vars: {
    address?: string;
    ctaUrl?: string;
    addSaleUrl?: string;
    welcome?: boolean;
    unsubscribeUrl?: string;
    property?: PropertyCardVars;
  };
}): Promise<void> {
  const firstName = extractFirstName(user.name);
  const unsubscribeUrl = generateUnsubscribeUrl(user.id);

  const template = buildRetentionEmail(emailKey, {
    firstName,
    welcome:vars.welcome,
    address: vars.address,
    addSaleUrl: vars.addSaleUrl,
    ctaUrl: vars.ctaUrl,
    unsubscribeUrl: vars.unsubscribeUrl ?? unsubscribeUrl,
    property: vars.property,
  });

  const from = `${template.fromDisplayName} <${SYSTEM_FROM_DOMAIN}>`;

  // Claim before sending (same pattern as the welcome email): write the "sent"
  // log row first, then send. This closes the window where a send succeeds but
  // the post-send write fails, causing a resend on the next run. Trade-off: a
  // send failure loses that one email rather than duplicating it — the right
  // call for a retention email.
  await prisma.retentionEmailLog.create({
    data: {
      userId: user.id,
      emailKey,
      agencyId: user.agencyId ?? "",
    },
  });

  await sendAgentEmail({
    to: user.email,
    subject: template.subject,
    text: template.text,
    html: template.html,
    from,
    replyTo: REPLY_TO,
    kind: "retention",
    userId: user.id,
    agencyId: user.agencyId,
    meta: { emailKey },
  });
}

// ─── 3a. Event-triggered — first exchange ────────────────────────────────────

// Internal-staff roles never receive an agency-facing celebration. They confirm
// outsourced files on the agency's behalf, so keying a celebration off "the
// confirmer" would land it on us, not the agency. (This is exactly the bug that
// sent a first-exchange email to an internal progressor.)
const INTERNAL_STAFF_ROLES = new Set(["sales_progressor", "admin", "superadmin"]);

/**
 * Called after exchange milestones (VM19 or PM26) commit, for SELF-MANAGED files.
 * Fires the `first_exchange` email (the "£0 — self-progressed sales are free"
 * celebration) if this user has never received it before. Ignores
 * retentionEmailOptOut — this is transactional/celebration.
 *
 * Outsourced first exchanges are NOT handled here — they use
 * maybeFireFirstOutsourcedFreeEmail (different copy, per-agency, agency agent).
 * The self-managed path stays keyed to the confirmer (on a self-managed file the
 * confirmer IS the agency's own agent), with an internal-staff guard for safety.
 */
export async function maybeFireFirstExchangeEmail(
  userId: string,
  transactionId: string
): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, agencyId: true, role: true },
    });
    if (!user?.email) return;
    if (INTERNAL_STAFF_ROLES.has(user.role)) return;
    if (await isAgencyRetentionPaused(user.agencyId)) return;

    // Check if user already received first_exchange
    const existing = await prisma.retentionEmailLog.findFirst({
      where: { userId, emailKey: "first_exchange" },
      select: { id: true },
    });
    if (existing) return;

    // Verify the transaction belongs to this user and is self-managed. Outsourced
    // files never fire this email — they route through the outsourced helper.
    const tx = await prisma.propertyTransaction.findFirst({
      where: {
        id: transactionId,
        OR: [{ agentUserId: userId }, { assignedUserId: userId }],
      },
      select: { id: true, propertyAddress: true, serviceType: true, agencyId:true, pricingVersion:true, isDemo:true, isMigrated:true },
    });
    if (!tx || tx.serviceType !== "self_managed") return;
    if(tx.isDemo || tx.isMigrated) return;
    const welcome = tx.pricingVersion === WELCOME_EXCHANGE_VERSION;
    if(isFlatFiftyVersion(tx.pricingVersion)){
      if(!welcome || !await prisma.agencyExchangeOffer.count({where:{agencyId:tx.agencyId,awardedSaleId:tx.id}})) return;
    }

    const base = process.env.NEXTAUTH_URL ?? "";
    const ctaUrl = `${base}/agent/transactions/${transactionId}`;

    await sendRetentionEmail({
      user,
      emailKey: "first_exchange",
      vars: { welcome, address: tx.propertyAddress, ctaUrl, addSaleUrl: `${base}/agent/transactions/new` },
    });
  } catch (err) {
    console.error("[retention] maybeFireFirstExchangeEmail error:", err);
  }
}

/**
 * Called after exchange milestones (VM19 or PM26) commit, for OUTSOURCED files.
 * Fires the `first_outsourced_free` email when the file was stamped
 * firstOutsourcedFree — i.e. the agency's first outsourced sale to reach
 * exchange, which is on us. Sent to the agency's OWN agent (the file's
 * agentUserId), never to internal staff, and deduped ONCE PER AGENCY.
 *
 * Eligibility (the pre-existing agencies that predate the giveaway) is enforced
 * upstream in billing-trigger.ts via Agency.firstOutsourcedFreeEligible: an
 * ineligible agency never gets the firstOutsourcedFree stamp, so it can never
 * reach this email. We gate purely on that stamp here so the rule stays in one
 * place.
 */
export async function maybeFireFirstOutsourcedFreeEmail(
  transactionId: string
): Promise<void> {
  try {
    const tx = await prisma.propertyTransaction.findUnique({
      where: { id: transactionId },
      select: {
        id: true,
        propertyAddress: true,
        serviceType: true,
        firstOutsourcedFree: true,
        agencyId: true,
        agentUser: { select: { id: true, email: true, name: true, agencyId: true, role: true } },
      },
    });
    if (!tx) return;
    if (tx.serviceType !== "outsourced" || !tx.firstOutsourcedFree) return;

    const agent = tx.agentUser;
    if (!agent?.email || INTERNAL_STAFF_ROLES.has(agent.role)) return;
    if (await isAgencyRetentionPaused(tx.agencyId)) return;

    // Per-agency dedup: once per agency, ever. (Matches the existing per-user
    // first_exchange pattern — a claim-before-send log row, no unique index;
    // safe at current scale where a single agency can't exchange two first
    // outsourced files concurrently.)
    if (tx.agencyId) {
      const existing = await prisma.retentionEmailLog.findFirst({
        where: { agencyId: tx.agencyId, emailKey: "first_outsourced_free" },
        select: { id: true },
      });
      if (existing) return;
    }

    const base = process.env.NEXTAUTH_URL ?? "";
    const ctaUrl = `${base}/agent/transactions/${transactionId}`;

    await sendRetentionEmail({
      user: { id: agent.id, email: agent.email, name: agent.name, agencyId: agent.agencyId },
      emailKey: "first_outsourced_free",
      vars: { address: tx.propertyAddress, ctaUrl, addSaleUrl: `${base}/agent/transactions/new` },
    });
  } catch (err) {
    console.error("[retention] maybeFireFirstOutsourcedFreeEmail error:", err);
  }
}

// ─── 3b. Daily sweep ──────────────────────────────────────────────────────────

type SweepResult = { sent: number; skipped: number; errors: number };

const CHUNK_SIZE = 25;

async function chunkSend(
  candidates: Array<{ id: string; email: string; name: string; agencyId: string | null }>,
  emailKey: RetentionEmailKey,
  getVars: (u: { id: string; email: string; name: string; agencyId: string | null }) => {
    address?: string;
    ctaUrl?: string;
    unsubscribeUrl?: string;
    property?: PropertyCardVars;
  }
): Promise<{ sent: number; errors: number }> {
  let sent = 0;
  let errors = 0;

  for (let i = 0; i < candidates.length; i += CHUNK_SIZE) {
    const chunk = candidates.slice(i, i + CHUNK_SIZE);
    const results = await Promise.all(
      chunk.map((u) =>
        sendRetentionEmail({ user: u, emailKey, vars: getVars(u) })
          .then(() => true)
          .catch((err) => {
            console.error(`[retention] failed to send ${emailKey} to ${u.id}:`, err);
            return false;
          })
      )
    );
    for (const ok of results) {
      if (ok) sent++;
      else errors++;
    }
  }
  return { sent, errors };
}

/**
 * Daily sweep — evaluates all users and sends one email per user per run
 * (highest-priority qualifying email only).
 *
 * Priority order (highest first):
 *   last_touch_60d → send_to_us_drop_21d → quiet_30d → claim_quiet_14d
 *   → stuck_day_3 → activation_day_1
 */
export async function runRetentionEmailSweep(): Promise<SweepResult> {
  const base = process.env.NEXTAUTH_URL ?? "";
  const now = new Date();

  const days = (n: number) => new Date(now.getTime() - n * 86400000);

  let totalSent = 0;
  let totalSkipped = 0;
  let totalErrors = 0;

  // Track which users have already been assigned an email this run, to enforce
  // the "one email per user per run" rule across priority bands.
  const assignedUserIds = new Set<string>();

  // Never let our own win-back / marketing emails reach an agency that belongs to
  // an external progression business — those are that business's clients, not ours
  // to re-engage (it would poach our customer's clients under our name). Release
  // audit B1. The link row survives archival, so a removed client stays excluded.
  const externalClientLinks = await prisma.progressionBusinessClient.findMany({
    where: { progressionBusiness: { isTsp: false } },
    select: { agencyId: true },
  });
  // Symmetric to B1: agencies connected to TSP's OWN progression team hand their
  // sales to us to progress. Their agents aren't "quiet" or lapsed — they've
  // outsourced the work, so "it's gone quiet, confirm your own progress / send us
  // another sale" is exactly wrong. These are managed customers, not re-engage
  // targets. Event-fired celebrations (first_outsourced_free etc.) still fire —
  // only the win-back/nudge sweep is suppressed.
  const tspConnectedAgencies = await prisma.agency.findMany({
    where: { connectedToTsp: true },
    select: { id: true },
  });
  // Suppressed = external-progression-business clients (B1, never ours to
  // re-engage) PLUS TSP-connected (outsourced-to-us) agencies PLUS agencies with
  // the lifecycle kill switch on (trial/managed).
  const suppressedAgencyIds = [...new Set([
    ...externalClientLinks.map((l) => l.agencyId),
    ...tspConnectedAgencies.map((a) => a.id),
    ...(await pausedAgencyIds()),
  ])];

  // Helper: get users who have NOT yet received a given emailKey
  // and have NOT been assigned an email this run
  async function getEligibleBase(emailKey: RetentionEmailKey, allowOptOut: boolean) {
    const isTransactional = (TRANSACTIONAL_EMAIL_KEYS as string[]).includes(emailKey);

    const users = await prisma.user.findMany({
      where: {
        agencyId: { not: null },
        email: { not: "" },
        ...(isTransactional || allowOptOut ? {} : { retentionEmailOptOut: false }),
        NOT: [
          { retentionEmailLogs: { some: { emailKey } } },
          // External-business clients (B1) + TSP-connected + lifecycle-paused agencies.
          ...(suppressedAgencyIds.length ? [{ agencyId: { in: suppressedAgencyIds } }] : []),
        ],
      },
      select: { id: true, email: true, name: true, agencyId: true },
    });
    return users.filter((u) => !assignedUserIds.has(u.id));
  }

  // ── Priority 1: last_touch_60d ──────────────────────────────────────────────
  {
    const emailKey: RetentionEmailKey = "last_touch_60d";
    const cutoff60d = days(60);
    const cutoff30d = days(30);

    // Candidates: most recent transaction created 60+ days ago AND user has received
    // an earlier winback (quiet_30d, claim_quiet_14d or send_to_us_drop_21d) AND
    // no new file since that earlier email
    const eligible = await getEligibleBase(emailKey, false);

    const candidates: typeof eligible = [];
    for (const user of eligible) {
      // Most recent transaction for this agent
      const latestTx = await prisma.propertyTransaction.findFirst({
        where: { agentUserId: user.id },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });
      if (!latestTx || latestTx.createdAt > cutoff60d) continue;

      // Must have received an earlier winback in the series
      const priorEmail = await prisma.retentionEmailLog.findFirst({
        where: { userId: user.id, emailKey: { in: ["quiet_30d", "claim_quiet_14d", "send_to_us_drop_21d"] } },
        orderBy: { sentAt: "desc" },
        select: { sentAt: true },
      });
      if (!priorEmail) continue;

      // No new file created in the 30+ days since that earlier email
      const newFileSinceEmail = await prisma.propertyTransaction.findFirst({
        where: { agentUserId: user.id, createdAt: { gte: priorEmail.sentAt } },
        select: { id: true },
      });
      if (newFileSinceEmail) continue;

      // Also verify no file in last 30d
      const recentFile = await prisma.propertyTransaction.findFirst({
        where: { agentUserId: user.id, createdAt: { gte: cutoff30d } },
        select: { id: true },
      });
      if (recentFile) continue;

      candidates.push(user);
    }

    const { sent, errors } = await chunkSend(candidates, emailKey, (u) => ({
      ctaUrl: `${base}/login`,
      unsubscribeUrl: generateUnsubscribeUrl(u.id),
    }));

    totalSent += sent;
    totalErrors += errors;
    totalSkipped += candidates.length - sent - errors;
    for (const u of candidates) assignedUserIds.add(u.id);
  }

  // ── Priority 2: send_to_us_drop_21d ────────────────────────────────────────
  // Outsourced-sunset: this is a "send us another sale" win-back. With TSP intake
  // gated off we stop soliciting new outsourcing, so the whole block is skipped.
  // Existing outsourced files are still serviced; we just don't chase for more.
  // Switch on (default) = unchanged.
  if (outsourcedIntakeEnabled()) {
    const emailKey: RetentionEmailKey = "send_to_us_drop_21d";
    const cutoff21d = days(21);

    // Candidates: user has at least 1 outsourced transaction AND most recent tx 21+ days ago
    const eligible = await getEligibleBase(emailKey, false);

    const candidates: typeof eligible = [];
    for (const user of eligible) {
      // Must have at least one outsourced file
      const outsourcedFile = await prisma.propertyTransaction.findFirst({
        where: { agentUserId: user.id, serviceType: "outsourced" },
        select: { id: true },
      });
      if (!outsourcedFile) continue;

      // Most recent transaction for this agent
      const latestTx = await prisma.propertyTransaction.findFirst({
        where: { agentUserId: user.id },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });
      if (!latestTx || latestTx.createdAt > cutoff21d) continue;

      candidates.push(user);
    }

    const { sent, errors } = await chunkSend(candidates, emailKey, (u) => ({
      unsubscribeUrl: generateUnsubscribeUrl(u.id),
    }));

    totalSent += sent;
    totalErrors += errors;
    totalSkipped += candidates.length - sent - errors;
    for (const u of candidates) assignedUserIds.add(u.id);
  }

  // ── Priority 3: quiet_30d ───────────────────────────────────────────────────
  {
    const emailKey: RetentionEmailKey = "quiet_30d";
    const cutoff30d = days(30);

    // Candidates: 3+ transactions total AND most recent tx 30+ days ago
    const eligible = await getEligibleBase(emailKey, false);

    const candidates: typeof eligible = [];
    for (const user of eligible) {
      const txCount = await prisma.propertyTransaction.count({
        where: { agentUserId: user.id },
      });
      if (txCount < 3) continue;

      const latestTx = await prisma.propertyTransaction.findFirst({
        where: { agentUserId: user.id },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });
      if (!latestTx || latestTx.createdAt > cutoff30d) continue;

      candidates.push(user);
    }

    const { sent, errors } = await chunkSend(candidates, emailKey, (u) => ({
      ctaUrl: `${base}/transactions/new`,
      unsubscribeUrl: generateUnsubscribeUrl(u.id),
    }));

    totalSent += sent;
    totalErrors += errors;
    totalSkipped += candidates.length - sent - errors;
    for (const u of candidates) assignedUserIds.add(u.id);
  }

  // ── Priority 4: claim_quiet_14d ────────────────────────────────────────────
  {
    const emailKey: RetentionEmailKey = "claim_quiet_14d";
    const cutoff14d = days(14);

    // Candidates: came in through the chain claim flow (claimed a link 14+
    // days ago) and haven't been back since — no new file and no milestone
    // completion on their files in the last 14 days. The quiet_30d ladder
    // needs 3+ files and send_to_us needs an outsourced one, so a claim-only
    // account qualifies for neither; this is their winback. Claimers who
    // reconciled history at claim are deliberately included: those completions
    // are stamped at claim time, outside the 14-day activity window.
    const eligible = await getEligibleBase(emailKey, false);

    const candidates: typeof eligible = [];
    const candidateAddresses: Map<string, string> = new Map();
    const candidateTransactionIds: Map<string, string> = new Map();

    for (const user of eligible) {
      // Earliest claim, 14+ days old. A null claimedAt never matches lte.
      const claimedLink = await prisma.chainLink.findFirst({
        where: { claimedByUserId: user.id, claimedAt: { lte: cutoff14d } },
        orderBy: { claimedAt: "asc" },
        select: { transactionId: true },
      });
      if (!claimedLink?.transactionId) continue;

      // A file created in the last 14 days means they're using the platform —
      // the standard ladders take over from there.
      const recentFile = await prisma.propertyTransaction.findFirst({
        where: { agentUserId: user.id, createdAt: { gte: cutoff14d } },
        select: { id: true },
      });
      if (recentFile) continue;

      // A milestone completed on any of their files in the last 14 days means
      // the sale is being progressed — no winback needed.
      const recentCompletion = await prisma.milestoneCompletion.findFirst({
        where: {
          transaction: { agentUserId: user.id },
          completedAt: { gte: cutoff14d },
        },
        select: { id: true },
      });
      if (recentCompletion) continue;

      // The claimed file itself, for the address + CTA. Ownership check keeps
      // the email pointing only at a file that is genuinely theirs.
      const tx = await prisma.propertyTransaction.findFirst({
        where: { id: claimedLink.transactionId, agentUserId: user.id },
        select: { id: true, propertyAddress: true },
      });
      if (!tx) continue;

      candidates.push(user);
      candidateAddresses.set(user.id, tx.propertyAddress);
      candidateTransactionIds.set(user.id, tx.id);
    }

    const { sent, errors } = await chunkSend(candidates, emailKey, (u) => ({
      address: candidateAddresses.get(u.id),
      ctaUrl: `${base}/agent/transactions/${candidateTransactionIds.get(u.id) ?? ""}`,
      unsubscribeUrl: generateUnsubscribeUrl(u.id),
    }));

    totalSent += sent;
    totalErrors += errors;
    totalSkipped += candidates.length - sent - errors;
    for (const u of candidates) assignedUserIds.add(u.id);
  }

  // ── Priority 5: stuck_day_3 ─────────────────────────────────────────────────
  {
    const emailKey: RetentionEmailKey = "stuck_day_3";
    const cutoff3d = days(3);

    // Candidates: at least 1 transaction, oldest created 3+ days ago, zero complete milestones
    // stuck_day_3 is transactional — send regardless of opt-out
    const eligible = await getEligibleBase(emailKey, true);

    const candidates: typeof eligible = [];
    const candidateAddresses: Map<string, string> = new Map();
    const candidateTransactionIds: Map<string, string> = new Map();
    const candidateProperty: Map<string, PropertyCardVars> = new Map();

    for (const user of eligible) {
      // Oldest transaction for this agent must be 3+ days old
      const oldestTx = await prisma.propertyTransaction.findFirst({
        where: { agentUserId: user.id },
        orderBy: { createdAt: "asc" },
        select: {
          id: true, createdAt: true, propertyAddress: true,
          purchasePrice: true, tenure: true, purchaseType: true, photoStoragePath: true,
        },
      });
      if (!oldestTx || oldestTx.createdAt > cutoff3d) continue;

      // Zero complete milestone completions on any of this user's ORGANIC
      // transactions (migrated files have bulk historical completions that
      // would falsely mark a user as "active" — but they haven't progressed
      // anything in-system yet, so the retention nudge still applies).
      const agentTxIds = await prisma.propertyTransaction.findMany({
        where: { agentUserId: user.id, isMigrated: false },
        select: { id: true },
      });
      const txIds = agentTxIds.map((t) => t.id);
      if (txIds.length === 0) continue;

      // PHASE 1 (b)-CLASS — fires comms (retention email to agent
      // when their oldest tx has zero complete milestones). Under-
      // scoping would let an archived round's completions hide a
      // stalling active round, so the retention email never goes out
      // when it should. Raw SQL with the per-tx OR clause matches
      // forRound semantics across the multi-tx IN list.
      const countRows = await prisma.$queryRaw<{ count: bigint }[]>`
        SELECT COUNT(*)::bigint AS count
        FROM "MilestoneCompletion" mc
        JOIN "PropertyTransaction" pt ON mc."transactionId" = pt.id
        WHERE mc."transactionId" = ANY(${txIds})
          AND mc.state = 'complete'
          AND (
            mc."buyerRoundId" IS NULL
            OR mc."buyerRoundId" = pt."activeBuyerRoundId"
          )
      `;
      const completionCount = Number(countRows[0]?.count ?? 0);
      if (completionCount > 0) continue;

      candidates.push(user);
      candidateAddresses.set(user.id, oldestTx.propertyAddress);
      candidateTransactionIds.set(user.id, oldestTx.id);
      candidateProperty.set(user.id, await buildPropertyCard(oldestTx));
    }

    const { sent, errors } = await chunkSend(candidates, emailKey, (u) => ({
      address: candidateAddresses.get(u.id),
      ctaUrl: `${base}/agent/transactions/${candidateTransactionIds.get(u.id) ?? ""}`,
      property: candidateProperty.get(u.id),
    }));

    totalSent += sent;
    totalErrors += errors;
    totalSkipped += candidates.length - sent - errors;
    for (const u of candidates) assignedUserIds.add(u.id);
  }

  // ── Priority 6: activation_day_1 ───────────────────────────────────────────
  {
    const emailKey: RetentionEmailKey = "activation_day_1";
    const cutoff1d = days(1);

    // Candidates: zero transactions AND account created 1+ days ago
    // activation_day_1 is transactional — send regardless of opt-out
    const eligible = await getEligibleBase(emailKey, true);

    const candidates: typeof eligible = [];
    for (const user of eligible) {
      const userData = await prisma.user.findUnique({
        where: { id: user.id },
        select: { createdAt: true, welcomeEmailSentAt: true },
      });
      if (!userData || userData.createdAt > cutoff1d) continue;
      // Skip users who already received the instant welcome from the
      // synchronous /api/register or completeOAuthSignup paths. Cron is the
      // fallback backstop only — instant send is the canonical path.
      if (userData.welcomeEmailSentAt) continue;

      const txCount = await prisma.propertyTransaction.count({
        where: { agentUserId: user.id },
      });
      if (txCount > 0) continue;

      candidates.push(user);
    }

    const { sent, errors } = await chunkSend(candidates, emailKey, () => ({
      ctaUrl: `${base}/transactions/new`,
    }));

    totalSent += sent;
    totalErrors += errors;
    totalSkipped += candidates.length - sent - errors;
    for (const u of candidates) assignedUserIds.add(u.id);
  }

  return { sent: totalSent, skipped: totalSkipped, errors: totalErrors };
}
