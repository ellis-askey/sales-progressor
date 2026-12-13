// The experiment send-state lifecycle (Build Order H). Reuses the existing
// SendGrid transport (sendProspectOutreach) but wraps it in a strict state machine
// so no experiment email can be sent twice, and an ambiguous outcome is never
// blindly retried.
//
// sendState on ProspectEmail:
//   pending                    row created, NOT yet dispatched (safe to send)
//   sending                    committed immediately before the SendGrid call
//                              (the point of no certainty)
//   accepted                   SendGrid returned 2xx (or resolved by event webhook)
//   failed_before_acceptance   SendGrid errored BEFORE accepting (safe to retry)
//   uncertain                  a `sending` row whose outcome we never recorded
//                              (crash/timeout after dispatch). NEVER auto-retried.
//   skipped_suppressed         assigned prospect became ineligible at send time;
//                              skipped, NOT replaced.
//
// Idempotency: sendDedupeKey = "<experimentId>:<prospectId>:<stepIndex>" is @unique,
// so the DB physically refuses a duplicate. We prefer a missed email over a
// possible duplicate.

import { commandDb } from "@/lib/command/prisma";
import { randomUUID } from "crypto";
import { extractFirstName } from "@/lib/contacts/displayName";
import { advanceFlowAfterSend, haltActiveFlows } from "@/lib/prospects/flow-ops";
import { sendProspectOutreach } from "@/lib/prospects/send";
import { verifyEmailDeliverable } from "@/lib/prospects/email-verify";
import { buildProspectUnsubscribeUrl } from "@/lib/email/unsubscribe";
import { aiOutreachSender, startOfLondonDay, OUTREACH_SEND_LIMITS } from "./send-limits";

export class AISenderMissingError extends Error {
  constructor() {
    super("AI_OUTREACH_FROM_EMAIL is not set or invalid; experiment sends are blocked (no fallback to the manual sender).");
    this.name = "AISenderMissingError";
  }
}

// Injectable transport (tests pass a mock; production uses SendGrid).
export type SendTransport = (args: {
  to: string;
  subject: string;
  text: string;
  replyToken: string;
  prospectEmailId: string;
  from: { email: string; name: string };
  unsubscribeUrl?: string;
}) => Promise<{ sgMessageId: string | null }>;

const defaultTransport: SendTransport = (a) => sendProspectOutreach(a);

export type StepSendOutcome =
  | "accepted"
  | "uncertain_submission" // ambiguous provider result — consumes allowance, NEVER auto-retried
  | "deferred_allowance"   // post-claim atomic check lost: cap reached under concurrency; step left pending
  | "failed_before_acceptance"
  | "skipped_suppressed"
  | "in_flight"
  | "already_terminal";

/**
 * Post-claim atomic allowance enforcement (Batch 5 §3.1). The DB-unique claim
 * serialises writers; counting AFTER our own claim means every competing
 * worker sees everyone's claims, so collectively the cap cannot be exceeded —
 * whichever claims land beyond the cap self-revert to pending (a later cycle
 * sends them). Conservative: sending + uncertain + accepted all count.
 * Exported for the isolated-DB concurrency test.
 */
export async function enforceAllowanceAfterClaim(
  peId: string,
  dailyCap: number,
  dayStart: Date,
): Promise<"within" | "deferred"> {
  const used = await commandDb.prospectEmail.count({
    where: {
      experimentId: { not: null },
      OR: [
        { sendState: "accepted", acceptedAt: { gte: dayStart } },
        { sendState: { in: ["sending", "uncertain"] }, dispatchStartedAt: { gte: dayStart } },
      ],
    },
  });
  if (used <= dailyCap) return "within";
  // Over cap including our own claim → release OURS back to pending (not
  // failed: nothing happened; a later cycle may send it within allowance).
  await commandDb.prospectEmail.updateMany({
    where: { id: peId, sendState: "sending" },
    data: { sendState: "pending", dispatchStartedAt: null },
  });
  return "deferred";
}

function personalise(text: string, firstName: string, agencyName: string): string {
  return text
    .replace(/\{\{\s*firstName\s*\}\}/g, firstName || "there")
    .replace(/\{\{\s*agencyName\s*\}\}/g, agencyName || "your agency");
}

// Send ONE due step of an experiment flow through the lifecycle. Idempotent and
// crash-safe: safe to call repeatedly for the same step.
export async function sendExperimentStep(params: {
  stepId: string;
  transport?: SendTransport;
  now?: Date;
  /** Today's mailbox-wide cap (warm-up tier). When provided, the step performs
   *  the post-claim atomic allowance check (§3.1) before transporting. */
  dailyCap?: number;
}): Promise<StepSendOutcome> {
  const transport = params.transport ?? defaultTransport;
  const now = params.now ?? new Date();

  const step = await commandDb.prospectFlowStep.findUnique({
    where: { id: params.stepId },
    include: { flow: true },
  });
  if (!step || !step.flow.experimentId || step.flow.status !== "active") return "already_terminal";
  if (step.status === "sent" || step.status === "skipped") return "already_terminal";
  if (!step.toEmail || !step.subject || !step.body) return "already_terminal";

  const experimentId = step.flow.experimentId;
  const prospectId = step.flow.prospectId;
  const dedupeKey = `${experimentId}:${prospectId}:${step.stepIndex}`;

  // Sender: HARD requirement; no fallback to the manual identity.
  const sender = aiOutreachSender();
  if (!sender) throw new AISenderMissingError();

  // Send-time suppression + stopping-condition re-check (cohort freeze: skip,
  // never replace). Archived counts as suppressed. Option-D stop conditions
  // (Batch 4B, G11): a reply, a conversion, any post-contact status, or a
  // manual sales touch in the last 7 days stops the automated sequence — human
  // activity always outranks automation.
  const MANUAL_TOUCH_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
  const prospect = await commandDb.prospect.findUnique({
    where: { id: prospectId },
    select: {
      optedOutAt: true, bouncedAt: true, archivedAt: true, convertedAgencyId: true,
      status: true, agencyName: true,
      activities: {
        where: { type: "call_logged", occurredAt: { gte: new Date(now.getTime() - MANUAL_TOUCH_WINDOW_MS) } },
        select: { id: true },
        take: 1,
      },
      contacts: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }], take: 1, select: { name: true } },
    },
  });
  const stoppedByHuman =
    !!prospect &&
    (prospect.convertedAgencyId !== null ||
      ["replied", "interested", "trial", "active", "lost"].includes(prospect.status) ||
      prospect.activities.length > 0);
  const suppressed = !prospect || prospect.optedOutAt || prospect.bouncedAt || prospect.archivedAt || stoppedByHuman;

  // Locate or create the dedupe-keyed ProspectEmail.
  const existing = await commandDb.prospectEmail.findUnique({ where: { sendDedupeKey: dedupeKey } });
  if (existing) {
    if (["accepted", "uncertain", "skipped_suppressed"].includes(existing.sendState ?? "")) return "already_terminal";
    if (existing.sendState === "sending") return "in_flight";
  }

  if (suppressed) {
    // Record a terminal skipped_suppressed row (or flip an existing pending one).
    const pe = existing
      ? await commandDb.prospectEmail.update({ where: { id: existing.id }, data: { sendState: "skipped_suppressed", failReason: "suppressed at send time" } })
      : await commandDb.prospectEmail.create({
          data: {
            prospectId, toEmail: step.toEmail, subject: step.subject, body: step.body,
            experimentId, variantId: step.flow.variantId, contactId: step.contactId,
            sendDedupeKey: dedupeKey, sendState: "skipped_suppressed", failReason: "suppressed at send time",
            replyToken: randomUUID().replace(/-/g, ""),
          },
        });
    await commandDb.prospectFlowStep.update({ where: { id: step.id }, data: { status: "skipped", skippedAt: now, prospectEmailId: pe.id } });
    await advanceFlowAfterSend(step.flowId, step.stepIndex);
    return "skipped_suppressed";
  }

  // Deliverability gate: never send to an address whose domain can't receive
  // mail — the top bounce driver on a fresh domain. A definitive miss skips the
  // step and halts the flow (every later step would fail the same way); a
  // transient DNS "unknown" is allowed through rather than block a real prospect.
  const deliver = await verifyEmailDeliverable(step.toEmail);
  if (deliver.status === "invalid") {
    const failReason = `undeliverable: ${deliver.reason ?? "invalid email"}`;
    const pe = existing
      ? await commandDb.prospectEmail.update({ where: { id: existing.id }, data: { sendState: "skipped_suppressed", failReason } })
      : await commandDb.prospectEmail.create({
          data: {
            prospectId, toEmail: step.toEmail, subject: step.subject, body: step.body,
            experimentId, variantId: step.flow.variantId, contactId: step.contactId,
            sendDedupeKey: dedupeKey, sendState: "skipped_suppressed", failReason,
            replyToken: randomUUID().replace(/-/g, ""),
          },
        });
    await commandDb.prospectFlowStep.update({ where: { id: step.id }, data: { status: "skipped", skippedAt: now, prospectEmailId: pe.id } });
    await haltActiveFlows(prospectId, "invalid_email");
    return "skipped_suppressed";
  }

  const firstName = prospect.contacts[0]?.name ? extractFirstName(prospect.contacts[0].name) : "";
  const subject = personalise(step.subject, firstName, prospect.agencyName);
  const body = personalise(step.body, firstName, prospect.agencyName);

  // Create (pending) or reuse a retryable ProspectEmail.
  const pe =
    existing ??
    (await commandDb.prospectEmail.create({
      data: {
        prospectId, toEmail: step.toEmail, subject, body,
        experimentId, variantId: step.flow.variantId, contactId: step.contactId,
        sendDedupeKey: dedupeKey, sendState: "pending", replyToken: randomUUID().replace(/-/g, ""),
      },
    }));

  // Atomic claim pending|failed_before_acceptance -> sending. dispatchStartedAt is
  // the point of no certainty. Only the winner proceeds (concurrency guard).
  const claim = await commandDb.prospectEmail.updateMany({
    where: { id: pe.id, sendState: { in: ["pending", "failed_before_acceptance"] } },
    data: { sendState: "sending", dispatchStartedAt: now, attemptCount: { increment: 1 } },
  });
  if (claim.count === 0) return "in_flight"; // someone else claimed it

  // §3.1 post-claim atomic allowance check: the warm-up cap is shared across
  // campaigns, steps and workers; the planner's pre-read of "remaining" is
  // advisory only. Counting AFTER our claim is the authoritative admission.
  if (typeof params.dailyCap === "number") {
    const admission = await enforceAllowanceAfterClaim(pe.id, params.dailyCap, startOfLondonDay(now));
    if (admission === "deferred") return "deferred_allowance";
  }

  try {
    const { sgMessageId } = await transport({ to: step.toEmail, subject, text: body, replyToken: pe.replyToken!, prospectEmailId: pe.id, from: sender, unsubscribeUrl: buildProspectUnsubscribeUrl(prospectId) });
    await commandDb.prospectEmail.update({ where: { id: pe.id }, data: { sendState: "accepted", acceptedAt: new Date(), sgMessageId } });
    await commandDb.prospectFlowStep.update({ where: { id: step.id }, data: { status: "sent", sentAt: new Date(), prospectEmailId: pe.id } });
    await advanceFlowAfterSend(step.flowId, step.stepIndex);
    return "accepted";
  } catch (e) {
    // AMBIGUOUS failure (§3.3): the Graph transport throws a tagged
    // UncertainSendError when the SEND call failed AFTER a draft was created —
    // the provider may have dispatched it. This is TERMINAL-until-evidence:
    // the row parks as `uncertain` (holding its allowance slot and its
    // provider draft id), the flow step stays visibly un-sent, and ONLY
    // reconcileUncertainSends (mailbox lookup by immutable id) or explicit
    // human resolution can move it. It must never fall through to the
    // retryable branch below — that would be the double-send path.
    if (e instanceof Error && e.name === "UncertainSendError") {
      const m = /^UNCERTAIN_SEND:([^:]+):/.exec(e.message);
      await commandDb.prospectEmail.update({
        where: { id: pe.id },
        data: {
          sendState: "uncertain",
          sgMessageId: m?.[1] ?? undefined, // immutable draft id when captured — reconciliation's lookup key
          failReason: e.message.slice(0, 200),
        },
      });
      return "uncertain_submission";
    }
    // The transport threw BEFORE acceptance -> known-not-sent -> safe to retry.
    await commandDb.prospectEmail.update({
      where: { id: pe.id },
      data: { sendState: "failed_before_acceptance", failReason: e instanceof Error ? e.message.slice(0, 200) : "send failed" },
    });
    return "failed_before_acceptance";
  }
}

// Crash recovery: a `sending` row older than the uncertain threshold with no
// acceptance recorded is marked `uncertain` (potentially dispatched). NEVER
// auto-retried. Returns how many rows were marked. A row still `pending` is
// definitely-never-dispatched and is left retryable.
export async function recoverStaleSending(now: Date = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - OUTREACH_SEND_LIMITS.UNCERTAIN_THRESHOLD_MS);
  const res = await commandDb.prospectEmail.updateMany({
    where: { sendState: "sending", dispatchStartedAt: { lt: cutoff }, acceptedAt: null },
    data: { sendState: "uncertain" },
  });
  return res.count;
}
