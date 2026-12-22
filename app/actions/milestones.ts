"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";

function revalidateTx(id: string) {
  // "layout" (not "page") so EVERY tab under the file refreshes, not just the parent.
  // Confirming a step can unlock a counterpart step on another tab (e.g. seller
  // "management pack received" unlocks the buyer's step); with "page" that tab served
  // stale until its cache expired, so the newly-unlocked confirm button took a long
  // time to appear (critique: management pack slow to unlock).
  revalidatePath(`/transactions/${id}`, "layout");
  revalidatePath(`/agent/transactions/${id}`, "layout");
  // The All Files list caches for 5 min (unstable_dynamicStaleTime); a milestone
  // confirm moves the row's stage / pipeline column / forecast, so purge the list
  // and hub too (matching changeStatusAction). Without this the list showed the
  // old stage until the cache expired — "my confirmation didn't take".
  revalidatePath("/agent/transactions");
  revalidatePath("/agent/hub");
}
import { requireSession } from "@/lib/session";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { prisma } from "@/lib/prisma";
import { normalizePhone, cleanEmail } from "@/lib/utils";
import { saveCompletionDateAction } from "@/app/actions/transactions";
import type { PurchaseType, Prisma } from "@prisma/client";
import {
  completeMilestone,
  markNotRequiredWithCascade,
  reverseMilestoneWithCascade,
  bulkCompleteMilestones,
  getUndoImpact,
  executeUndoMilestone,
  unlockDirectDependents,
  maybeUnlockExchangeGate,
  maybeAutoCompleteTransaction,
} from "@/lib/services/milestones";
export type { UndoImpact, UndoImpactItem } from "@/lib/services/milestones";
import { pushToTransaction } from "@/lib/services/push";
import { getMilestoneCopy } from "@/lib/portal-copy";
import { trackServerEvent } from "@/lib/analytics/posthog-server";
import { forRound, milestoneScopeWhere } from "@/lib/services/milestone-scope";
import { applyMilestoneTransition, type MilestoneAuthorityState } from "@/lib/services/milestone-transition";
import { decisionsActive } from "@/lib/mcp/repo/evidence-decisions";
import { RETIRED_ENQUIRY_CODES } from "@/lib/milestone-prerequisites";
import { applyMigratedMilestoneCompletions } from "@/lib/services/migrate-milestones";
import { ANALYTICS_EVENTS } from "@/lib/analytics/events";
import {
  sendAdminMilestoneNotificationToPortal,
  computeHandoffDirection,
  isBilateralCounterpartComplete,
  roleToConfirmerRoute,
  fireAutoCounterpartEmails,
  scheduleOrSendCompletionPack,
} from "@/lib/services/portal";
import { isExchangeCompletionStale } from "@/lib/services/exchange-completion-rules";
import { getDisplayName } from "@/lib/contacts/displayName";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { maybeFireFirstExchangeEmail, maybeFireFirstOutsourcedFreeEmail } from "@/lib/services/retention";
import { notifyOutsourcedMilestoneConfirmed } from "@/lib/services/notifications";
import { maybeSendBookingDiaryEmail } from "@/lib/services/booking-reminders";
import { evaluateTransactionReminders, autoCompleteRemindersForMilestone } from "@/lib/services/reminders";
import { maybeSendReadyToExchangeEmail } from "@/lib/email/ready-to-exchange";
import { refreshExpectedExchangeDate } from "@/lib/services/exchange-prediction";

export type NotificationStatus = {
  role: "seller" | "buyer" | "agent" | "progressor";
  contactId: string | null;
  contactDisplayName: string;
  status: "queued" | "skipped_no_email" | "skipped_no_contact";
};

/**
 * Confirm a milestone (and any implied predecessors) for a transaction.
 * Equivalent to POST /api/milestones { action: "complete" } but runs as a
 * Server Action so Next.js automatically invalidates the Router Cache and
 * re-renders the page without a client-side router.refresh().
 *
 * The Route Handler at /api/milestones is kept alive for non-React callers.
 * Both paths call the same service functions — no business logic here.
 */
export async function confirmMilestoneAction(input: {
  transactionId: string;
  milestoneDefinitionId: string;
  eventDate?: string | null;
  // Survey (PM9) / lender valuation (PM6) only: true = keys collected from
  // the branch, false = straight to property. Left undefined for every other
  // step. Set by the agent/progressor confirming a booking directly.
  keyCollectionRequired?: boolean | null;
  // PM9 no-quote route: the surveyor firm the buyer booked outside our network,
  // captured inline on confirm (no modal). Saved to bookedSurveyorName so the
  // completed-step panel can show it. Ignored for other steps.
  surveyorName?: string | null;
  // PM6: the valuer / lender's surveyor firm, captured inline the same way.
  // Saved to bookedValuerName. Ignored for other steps.
  valuerName?: string | null;
  // PM9 only (critiques #211/#212): the survey level the buyer booked and the
  // surveyor's point-of-contact email + phone, captured on confirm. Saved to
  // surveyLevel / bookedSurveyorEmail / bookedSurveyorPhone. Ignored for other steps.
  surveyLevel?: "level_2" | "level_3" | null;
  surveyorEmail?: string | null;
  surveyorPhone?: string | null;
  // VM16/PM22 only (critique #3): the contract was signed in person with the solicitor.
  // Auto-completes the "returned" step and sends the in-person client emails instead of
  // the normal "ready to sign" + "signed and returned" ones.
  signedInPerson?: boolean | null;
}) {
  const session = await requireSession();
  const scope = getAccessScope(session);

  // Phase 4 perceived-performance (2026-09-18, PERF-12): the ownership guard
  // and the definition read are independent — run them concurrently. The def
  // select carries the full hint shape so completeMilestone below skips its
  // own definition re-read (definitions are immutable seed data).
  const [tx, def] = await Promise.all([
    prisma.propertyTransaction.findFirst({
      where: scopeOwnershipWhere(scope, input.transactionId),
      select: { id: true, propertyAddress: true, serviceType: true, assignedUserId: true, suppressPortalConfirmEmails: true, isDemo: true },
    }),
    prisma.milestoneDefinition.findUnique({
      where: { id: input.milestoneDefinitionId },
      select: { code: true, name: true, summaryTemplate: true, side: true },
    }),
  ]);
  if (!tx) throw new Error("Transaction not found");

  // Resolve counterpart definition before the transaction (read-only lookup;
  // full hint shape for the same reason as above)
  const BILATERAL_PAIRS: Record<string, string> = {
    VM19: "PM26", PM26: "VM19",
    VM20: "PM27", PM27: "VM20",
    // NB: PM20→VM21 (enquiries satisfied) is NOT here. That reflection now lives
    // inside completeMilestone itself, so it fires on every confirm path — this
    // map only carries the exchange/completion pairs that need caller-level
    // event-date + reconciliation handling.
  };
  const counterCode = def?.code ? BILATERAL_PAIRS[def.code] : undefined;
  let counterDef = null as Awaited<ReturnType<typeof prisma.milestoneDefinition.findFirst<{
    where: { code: string };
    select: { id: true; code: true; name: true; summaryTemplate: true; side: true };
  }>>>;
  if (counterCode) {
    counterDef = await prisma.milestoneDefinition.findFirst({
      where: { code: counterCode },
      select: { id: true, code: true, name: true, summaryTemplate: true, side: true },
    });
  }
  const counterDefId = counterDef?.id;

  // Primary + bilateral counterpart writes in a single atomic transaction.
  //
  // Prereq-gate UX (2026-06-05): completeMilestone throws a structured
  // `PREREQUISITES_NOT_COMPLETE` Error with { targetCode, missing } when
  // the user clicks Confirm on a milestone whose direct prereqs aren't yet
  // committed (the rapid-click race surfaced on 14 Cedar Green when VM5 was
  // clicked 6s after VM4). In production, Next.js wraps thrown Server
  // Action errors in a generic digest message — the structured `missing`
  // payload is stripped before it reaches the client, so the row would
  // show a useless "An error occurred in the Server Components render"
  // line. Catch that specific error here and convert it to a discriminated
  // failure return; the client can render "Confirm '<missing>' first."
  const confirmer = { kind: "user" as const, id: session.user.id, name: session.user.name ?? "" };
  let result;
  try {
    result = await prisma.$transaction(async (ptx) => {
    // Phase 4 (PERF-12): one round read for the whole transaction. The
    // primary completeMilestone, the bilateral already-done check and the
    // counterpart completeMilestone each used to issue their own copy of
    // this exact query inside the same ptx.
    const txRowForScope = await ptx.propertyTransaction.findUnique({
      where: { id: input.transactionId },
      select: { activeBuyerRoundId: true },
    });
    const activeBuyerRoundId = txRowForScope?.activeBuyerRoundId ?? null;

    const primary = await completeMilestone({
      transactionId: input.transactionId,
      milestoneDefinitionId: input.milestoneDefinitionId,
      confirmer,
      eventDate: input.eventDate ? new Date(input.eventDate) : null,
      keyCollectionRequired: input.keyCollectionRequired,
      signedInPerson: input.signedInPerson,
    }, ptx, { def: def ?? undefined, activeBuyerRoundId });

    // PM9: persist the inline survey details so the completed panel shows them
    // and the surveyor email can pre-fill. bookedSurveyorName is the "booked
    // outside our network" slot; surveyLevel + bookedSurveyorEmail are new
    // (critiques #211/#212).
    if (def?.code === "PM9" && (input.surveyorName || input.surveyLevel || input.surveyorEmail !== undefined || input.surveyorPhone !== undefined)) {
      await ptx.propertyTransaction.update({
        where: { id: input.transactionId },
        data: {
          ...(input.surveyorName ? { bookedSurveyorName: input.surveyorName } : {}),
          ...(input.surveyLevel ? { surveyLevel: input.surveyLevel } : {}),
          ...(input.surveyorEmail !== undefined ? { bookedSurveyorEmail: cleanEmail(input.surveyorEmail) } : {}),
          ...(input.surveyorPhone !== undefined ? { bookedSurveyorPhone: input.surveyorPhone?.trim() ? normalizePhone(input.surveyorPhone) : null } : {}),
        },
      });

      // Save the surveyor as a reusable company kept off referrals (critique
      // #211, phase 5). ProviderFirm is a shared directory (also read by the
      // public quote route via `prisma`), so this agent-side write is
      // legitimate — the normal client, not commandDb — and the firm is
      // `listed: false` so it never surfaces on the buyer quote picker. Deduped
      // by email so repeat confirms don't pile up rows.
      const sEmail = input.surveyorEmail?.trim().toLowerCase();
      const sPhone = input.surveyorPhone?.trim() || null;
      if (input.surveyorName?.trim() && sEmail) {
        const existing = await ptx.providerFirm.findFirst({
          where: { kind: "surveyor", email: sEmail },
          select: { id: true, phone: true },
        });
        if (!existing) {
          await ptx.providerFirm.create({
            data: { kind: "surveyor", name: input.surveyorName.trim(), email: sEmail, phone: sPhone, listed: false, active: true },
          });
        } else if (sPhone && !existing.phone) {
          // A later booking supplied a number the saved firm was missing —
          // quietly fill the gap so the next pick carries it.
          await ptx.providerFirm.update({ where: { id: existing.id }, data: { phone: sPhone } });
        }
      }
    }
    if (def?.code === "PM6" && input.valuerName) {
      await ptx.propertyTransaction.update({
        where: { id: input.transactionId },
        data: { bookedValuerName: input.valuerName },
      });
    }

    if (counterDefId) {
      const scope = forRound(activeBuyerRoundId, input.transactionId);
      const alreadyDone = await ptx.milestoneCompletion.findFirst({
        where: {
          transactionId: input.transactionId,
          milestoneDefinitionId: counterDefId,
          state: "complete",
          ...milestoneScopeWhere(scope),
        },
      });
      if (!alreadyDone) {
        await completeMilestone({
          transactionId: input.transactionId,
          milestoneDefinitionId: counterDefId,
          confirmer,
          reflected: true,
          eventDate: input.eventDate ? new Date(input.eventDate) : null,
        }, ptx, { def: counterDef ?? undefined, activeBuyerRoundId });
      }
    }

    // Exchange Forecast sync: lock in confirmed exchange date
    if ((def?.code === "VM19" || def?.code === "PM26") && input.eventDate) {
      await ptx.propertyTransaction.update({
        where: { id: input.transactionId },
        data: { expectedExchangeDate: new Date(input.eventDate) },
      });
    }

    return primary;
    }, {
      // Default 5s is too tight: completeMilestone fans out 6-10 queries per call
      // and bilateral VM19/PM26 doubles that. Pass 3b/3c + reminder-gate (f325046)
      // pushed staging over the budget; the failure was P2028 on the side-effect
      // chain reads. 30s gives the bilateral pair clear runway without changing
      // semantics. See Vercel runtime log digest 1190048595 (2026-06-07).
      timeout: 30000,
      maxWait: 10000,
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === "PREREQUISITES_NOT_COMPLETE") {
      const e = err as Error & { targetCode?: string; missing?: { code: string; name: string }[] };
      return {
        ok: false as const,
        kind: "prereqs_missing" as const,
        targetCode: e.targetCode,
        missing: e.missing ?? [],
      };
    }
    throw err;
  }

  // 2026-07-13 fix (Chunk 2a): sync re-eval so any reminder rules that
  // were dormant waiting on this milestone's eventDate (typically a
  // rule anchored on it with useEventDate=true) wake up immediately.
  // Previously deferred to the 04:00 cron - so if an agent set the
  // eventDate on confirmation and expected the follow-up chases to
  // start, they'd see nothing happen until the next day.
  //
  // 2026-08-08: pass anchorCodes so the engine loops over ~1-8 relevant
  // rules instead of all ~40. Same behavioural guarantee (any rule anchored
  // on this code, targeting this code, or exchange-gated is still checked);
  // 6-10 seconds cheaper per click.
  const anchorCodesForEval = [def?.code, counterCode].filter(
    (c): c is string => typeof c === "string",
  );

  // ── Perceived-performance Phase 1A (2026-09-17) ────────────────────────
  // The milestone write above is committed. Everything the response must
  // truthfully report stays awaited below (completion-date sync, status
  // auto-flip, notification-status build). The engine + notification work
  // moves into after() — same inputs, same guards, same logging, executed
  // post-response within the same invocation. The 04:00 cron remains the
  // durability backstop for reminder evaluation, unchanged.
  //
  // EXCEPTION — completion confirms (VM20/PM27) keep the reminder re-eval
  // synchronous, in its pre-1A position: evaluateTransactionReminders
  // early-returns on non-active files (reminders.ts status guard) and reads
  // tx.completionDate, so it must run BEFORE the completionDate sync and
  // the maybeAutoCompleteTransaction status flip below. Deferring it past
  // the flip would turn the pass into a no-op and change reminder state.
  const isCompletionConfirm = def?.code === "VM20" || def?.code === "PM27";

  // Demo files never run the reminder engine: it would write live
  // ReminderLog/ChaseTask rows that leak into the cross-file work queue
  // (work-queue.ts doesn't filter isDemo). The completion itself is already
  // written above, so the demo file still updates visually.
  if (!tx.isDemo && isCompletionConfirm) {
    await evaluateTransactionReminders(input.transactionId, {
      anchorCodes: anchorCodesForEval,
    }).catch((err) => {
      console.error("[confirmMilestoneAction] reminder re-eval failed", err);
    });
  }

  after(async () => {
    // Reminder re-eval for every non-completion confirm (same demo guard as
    // above; completion confirms already ran it synchronously).
    if (!tx.isDemo && !isCompletionConfirm) {
      await evaluateTransactionReminders(input.transactionId, {
        anchorCodes: anchorCodesForEval,
      }).catch((err) => {
        console.error("[confirmMilestoneAction] reminder re-eval failed", err);
      });
    }

    // Refresh the stored expectedExchangeDate from the live phase-aware
    // prediction so the hub/diary date self-adjusts as the file progresses.
    // Best-effort: a failure here must not break the confirm. No-op once the
    // file has exchanged (the VM19/PM26 sync above already wrote the real date).
    await refreshExpectedExchangeDate(input.transactionId).catch((err) => {
      console.error("[confirmMilestoneAction] expectedExchangeDate refresh failed", err);
    });

    // Demo confirms are not real product activity — no PostHog (unlike the
    // internal event log + activation events, PostHog isn't isDemo-filtered).
    if (!tx.isDemo) {
      await trackServerEvent(session.user.id, ANALYTICS_EVENTS.MILESTONE_CONFIRMED, {
        transactionId: input.transactionId,
        milestoneId:   input.milestoneDefinitionId,
        milestoneCode: def?.code ?? undefined,
        agencyId:      session.user.agencyId || undefined,
      }).catch((err) => {
        console.error("[confirmMilestoneAction] analytics capture failed", err);
      });
    }

    // Push to subscribed portal contacts + client/agent notification fan-out.
    //
    // Moved here from the request path (Phase 1A): recipients, conditions and
    // ordering are unchanged. The helpers were fire-and-forget before; inside
    // after() each is awaited (keeping its own .catch) so the invocation
    // stays alive until every send has actually been handed off — previously
    // they only survived because the awaited engine work gave them runway.
    //
    // Demo files emit NOTHING outbound: no push, no portal/counterpart/
    // completion-pack/ready-to-exchange emails, no retention email, no SP bell.
    // The reserved-@example.com backstop in lib/email.ts would drop the sends
    // anyway, but skipping the whole block avoids the wasted work + keeps demo
    // confirms side-effect-free. All the local DB writes (completion, status
    // flip, date syncs) already ran above, so the file still updates.
    if (def && !tx.isDemo) {
      const code  = def.code;
      const label = getMilestoneCopy(code).label;
      const short = tx.propertyAddress.split(",")[0];

      // Unified exchange / completion / ready-to-exchange strings — same copy
      // fires regardless of which code path (agent confirm, claim wizard, or
      // client self-confirm). See PUSH_NOTIF_STRINGS doc for the approved set.
      let title = "Milestone completed";
      let body: string | ((role: string | null) => string) = `${label} confirmed for ${short}.`;

      if (code === "VM19" || code === "PM26") {
        title = "Contracts exchanged!";
        body  = `Contracts have been exchanged on ${short}. Congratulations!`;
      } else if (code === "VM20" || code === "PM27") {
        title = "Completion confirmed!";
        body  = (role) => `Your ${role === "vendor" ? "sale" : "purchase"} of ${short} is complete. Congratulations!`;
      } else if (code === "VM18" || code === "PM25") {
        title = "Ready to exchange";
        body  = `${short} is ready for exchange. Contracts haven't been exchanged yet.`;
      } else if (input.eventDate) {
        const fmtDate = new Date(input.eventDate).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
        title = `${label} confirmed`;
        body  = `${short} · Scheduled for ${fmtDate}`;
      }

      await pushToTransaction(input.transactionId, {
        title,
        body,
        urlPath: "/progress",
      }).catch(() => {});

      // Ready-to-exchange email (audit #10): when this confirm was an exchange
      // gate, check whether BOTH sides are now cleared and, if so, send the
      // one-off "ready to exchange" email to clients. The helper re-checks
      // both gates and dedups the send.
      if (code === "VM18" || code === "PM25") {
        await maybeSendReadyToExchangeEmail(input.transactionId).catch(() => {});
      }

      // Email all vendor/purchaser portal contacts with a translated progress update.
      //
      // ── Skeleton-mode wiring (added 2026-05-27) ───────────────────────
      // Derive the confirmer's route (agent / sales_progressor) from
      // session.user.role and compute the bilateral handoff direction from
      // whether the paired milestone is already complete. Both pass through
      // to the assembler so route-varied and direction-gated Section
      // entries match correctly. Strictly no-op when the flag is off (the
      // assembler doesn't construct a FileShape at all in that case).
      const confirmerRoute_self = roleToConfirmerRoute(session.user.role);
      const counterpartComplete_self = await isBilateralCounterpartComplete(input.transactionId, code).catch(() => false);
      const handoffDirection_self = computeHandoffDirection(code, counterpartComplete_self);

      // Per-transaction debug toggle (suppressPortalConfirmEmails): when set
      // by internal staff, the portal confirm email is skipped. All other
      // side effects of a confirm (chain notifications, celebrations, SP
      // bell, reminder engine knock-on) still fire.
      if (!tx.suppressPortalConfirmEmails) {
        // Signed-in-person (critique #3): on a VM16/PM22 confirm with the tick, suppress
        // the "ready to sign" email and send the "signed and held on file" variant on the
        // auto-completed returned step (VM17/PM23) instead of the normal flow.
        const sip = !!input.signedInPerson && (code === "VM16" || code === "PM22");
        if (sip) {
          await sendAdminMilestoneNotificationToPortal(
            input.transactionId,
            code === "VM16" ? "VM17" : "PM23",
            input.eventDate ?? null,
            session.user.id,
            confirmerRoute_self,
            handoffDirection_self,
            true,
          ).catch(() => {});
        } else {
          await sendAdminMilestoneNotificationToPortal(
            input.transactionId,
            code,
            input.eventDate ?? null,
            session.user.id,
            confirmerRoute_self,
            handoffDirection_self,
          ).catch(() => {});

          // Auto-counterpart fan-out for the four exchange/completion codes
          // (VM19↔PM26, VM20↔PM27). The DB row for the counterpart was already
          // completed inside the prisma.$transaction above; this fires its
          // customer-facing email so the non-confirming side is notified.
          // Internal-to-internal call (NOT through sendAdminMilestoneNotificationToPortal)
          // to keep queue-bypass + staleness + suppression rules in one place.
          // Non-counterpart codes are a no-op inside the helper.
          await fireAutoCounterpartEmails(
            input.transactionId,
            code,
            session.user.id,
            confirmerRoute_self,
          ).catch(() => {});
        }

        // Completion-pack scheduling for exchange confirmations only.
        // Fires now (E2/E3), schedules for completionDate - 3 days (E1),
        // or skips if completion is in the past.
        if (code === "VM19" || code === "PM26") {
          await scheduleOrSendCompletionPack(input.transactionId, code).catch(() => {});
        }
      }

      // Retention email: self-managed → first-exchange celebration for the
      // confirming agency agent; outsourced first-free → the agency's own agent
      // (never internal staff). Mutually exclusive by service type.
      if (code === "VM19" || code === "PM26") {
        await maybeFireFirstExchangeEmail(session.user.id, input.transactionId).catch(() => {});
        await maybeFireFirstOutsourcedFreeEmail(input.transactionId).catch(() => {});
      }

      // SP bell notification: when an agency-side user (director/negotiator/viewer)
      // confirms a milestone on an outsourced file, ping the assigned Sales Progressor.
      // Skip when the confirmer IS the SP, or when there's no SP assigned.
      const isAgencyRole =
        session.user.role === "director" ||
        session.user.role === "negotiator" ||
        session.user.role === "viewer";
      if (
        tx.serviceType === "outsourced" &&
        tx.assignedUserId &&
        tx.assignedUserId !== session.user.id &&
        isAgencyRole
      ) {
        await notifyOutsourcedMilestoneConfirmed({
          spUserId: tx.assignedUserId,
          transactionId: input.transactionId,
          confirmerName: session.user.name ?? "An agent",
          milestoneLabel: label,
          milestoneCode: code,
        }).catch(() => {});
      }
    }

    // Booking-day "diary" email to the agency agent. The helper enforces
    // every guard (outsourced only, keys from us, real date, opt-out).
    // This is the direct-confirm path — a progressor confirming on an
    // outsourced file; the buyer-provisional path fires the same email from
    // releaseProvisionalBooking when we confirm it.
    if (def && !tx.isDemo && (def.code === "PM6" || def.code === "PM9")) {
      await maybeSendBookingDiaryEmail({
        transactionId: input.transactionId,
        code: def.code,
        eventDate: input.eventDate ? new Date(input.eventDate) : null,
        keyCollectionRequired: input.keyCollectionRequired ?? null,
      }).catch(() => {});
    }
  });

  // Single revalidate after all DB writes (primary + bilateral counterpart)
  revalidateTx(input.transactionId);
  revalidatePath("/portal", "layout");

  // Completion: sync the transaction completionDate if the confirmed date differs
  if ((def?.code === "VM20" || def?.code === "PM27") && input.eventDate) {
    try {
    const actualDate = new Date(input.eventDate);
    const txData = await prisma.propertyTransaction.findFirst({
      where: { id: input.transactionId },
      select: { completionDate: true },
    });
    const existingDate = txData?.completionDate;
    const dateMismatch = !existingDate ||
      Math.abs(actualDate.getTime() - existingDate.getTime()) > 12 * 3600 * 1000; // >12h apart
    if (dateMismatch) {
      await prisma.propertyTransaction.update({
        where: { id: input.transactionId },
        data: { completionDate: actualDate },
      });
      revalidateTx(input.transactionId);
    }
    } catch (err) {
      console.error("[confirmMilestoneAction] completionDate sync failed:", err);
    }
  }

  // Auto-flip tx.status to "completed" once both completion milestones land.
  // Triggered after VM20 or PM27 confirms (the bilateral counterpart auto-
  // completes inside the prisma.$transaction above, so by the time we get
  // here both rows are already in the DB on a normal happy-path confirm).
  // Without this the file is stuck at status="active" indefinitely — agents
  // had to remember to flip status manually from the StatusControl, and
  // forgetting hides the file from the Completed tab. Surfaced 2026-06-19
  // on 14-16 Wellcroft, Ivinghoe (cmpmgy87f005kdqf0ei7k0d3t — completed
  // 16 Jun, still "active" on 19 Jun) and 11 Muad Janes Close, same date.
  //
  // Status preconditions: only flip from "active". Withdrawn is terminal
  // (file failed); on_hold means the agent paused deliberately and must
  // re-activate first (locked decision 2026-06-19). Already-completed is
  // an idempotent no-op.
  // The gate + flip now lives in the shared maybeAutoCompleteTransaction so
  // every confirm path (and the nightly completion-safety-net cron) shares one
  // source of truth. Behaviour here is unchanged: only completion codes
  // trigger it, the helper is defensive (never throws), and we revalidate only
  // when it actually flipped.
  if (def?.code === "VM20" || def?.code === "PM27") {
    const flipped = await maybeAutoCompleteTransaction(input.transactionId, {
      actorUserId: session.user.id,
    });
    if (flipped) revalidateTx(input.transactionId);
  }

  // Push + client/agent notification fan-out for this confirm now lives in
  // the after() block above (Phase 1A) — same recipients, same conditions,
  // executed post-response.

  // Build intent-based notification status (check email addresses without blocking on send).
  // Wrapped in try/catch so any Prisma issue here can't bring the whole
  // action down with a 500 — the milestone has already saved by the time
  // we reach this block, and the notifications array is purely advisory
  // (the actual sends are fire-and-forget elsewhere). Sentry still captures
  // the error for later triage.
  const notifications: NotificationStatus[] = [];
  // When a completion/exchange is confirmed after the fact (recorded date already
  // in the past), the celebratory client emails are suppressed — so the toast
  // must NOT claim clients were notified. Days-since drives the honest message
  // ("No client emails were sent, as completion took place N days ago").
  let clientEmailsSuppressedDaysAgo: number | undefined;
  if (def) {
    try {
      const emailCopy = getMilestoneCopy(def.code).emailCopy ?? {};
      const notifTx = await prisma.propertyTransaction.findUnique({
        where: { id: input.transactionId },
        select: {
          serviceType:  true,
          completionDate: true,
          expectedExchangeDate: true,
          activeBuyerRoundId: true,
          assignedUser: { select: { id: true, name: true, email: true } },
          agentUser:    { select: { id: true, name: true, email: true } },
          contacts: {
            where: { roleType: { in: ["vendor", "purchaser"] } },
            select: { id: true, name: true, email: true, roleType: true, buyerRoundId: true },
          },
        },
      });
      if (notifTx) {
        const stale = isExchangeCompletionStale(def.code, {
          expectedExchangeDate: notifTx.expectedExchangeDate,
          completionDate: notifTx.completionDate,
        });
        if (stale) {
          const recorded = (def.code === "VM20" || def.code === "PM27")
            ? notifTx.completionDate
            : notifTx.expectedExchangeDate;
          if (recorded) {
            const startToday = new Date(); startToday.setHours(0, 0, 0, 0);
            const rd = new Date(recorded); rd.setHours(0, 0, 0, 0);
            clientEmailsSuppressedDaysAgo = Math.max(1, Math.round((startToday.getTime() - rd.getTime()) / 86_400_000));
          }
        }
        for (const c of notifTx.contacts) {
          // Don't list a superseded previous-round buyer as "notified" — they
          // aren't emailed (the send paths are round-guarded), so the toast must
          // not claim otherwise.
          if (!isActiveRoundContact(c, notifTx.activeBuyerRoundId)) continue;
          const role = c.roleType as "vendor" | "purchaser";
          if (!emailCopy[role]) continue;
          notifications.push({
            role: role === "vendor" ? "seller" : "buyer",
            contactId: c.id,
            contactDisplayName: getDisplayName({ name: c.name }),
            status: c.email ? "queued" : "skipped_no_email",
          });
        }
        // BUG2 mirror: skip agent notification display when agent is the confirmer (self-managed)
        const skipAgentNotif = notifTx.serviceType === "self_managed"
          && session.user.id === notifTx.agentUser?.id;
        if (emailCopy.vendorAgent && !skipAgentNotif) {
          if (notifTx.agentUser) {
            notifications.push({
              role: "agent",
              contactId: null,
              contactDisplayName: getDisplayName({ name: notifTx.agentUser.name }),
              status: notifTx.agentUser.email ? "queued" : "skipped_no_email",
            });
          } else {
            notifications.push({ role: "agent", contactId: null, contactDisplayName: "Agent", status: "skipped_no_contact" });
          }
        }
        // BUG2 mirror: skip progressor notification display when SP is the confirmer (outsourced)
        const skipProgressorNotif = notifTx.serviceType === "outsourced"
          && session.user.id === notifTx.assignedUser?.id;
        if (emailCopy.progressor && !skipProgressorNotif) {
          if (notifTx.assignedUser) {
            notifications.push({
              role: "progressor",
              contactId: null,
              contactDisplayName: getDisplayName({ name: notifTx.assignedUser.name }),
              status: notifTx.assignedUser.email ? "queued" : "skipped_no_email",
            });
          }
        }
      }
    } catch (err) {
      console.error("[confirmMilestoneAction] notifications-status build failed:", err);
    }
  }

  // Booking-day "diary" email (PM6/PM9) also moved into the after() block
  // above (Phase 1A) — same guards, executed post-response.

  const isExchangeCode = def?.code === "VM19" || def?.code === "PM26";
  return {
    ok: true as const,
    triggeredCelebration: isExchangeCode,
    propertyAddress: isExchangeCode ? tx.propertyAddress : undefined,
    notifications,
    // Set when the client emails were suppressed because this confirm was a
    // backfill — drives the honest "no client emails were sent" toast.
    clientEmailsSuppressedDaysAgo,
  };
}

/**
 * Move the date of an already-confirmed survey (PM9) or lender valuation (PM6)
 * booking, without undoing and re-confirming. Updates the stored appointment
 * date, tells the agency agent it moved (the "rescheduled" diary email + fresh
 * calendar invite — guarded to outsourced files where keys come from us), and
 * logs an internal note. The morning-of reminder is date-driven, so it
 * self-corrects to the new day with no extra work.
 */
export async function changeBookingDateAction(input: {
  transactionId: string;
  completionId: string;
  newDate: string; // yyyy-mm-dd
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await requireSession();
  const scope = getAccessScope(session);

  // Ownership: the transaction must be in the caller's scope.
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: { id: true },
  });
  if (!tx) return { ok: false, error: "Transaction not found." };

  const completion = await prisma.milestoneCompletion.findFirst({
    where: { id: input.completionId, transactionId: input.transactionId },
    select: {
      id: true,
      state: true,
      eventDate: true,
      keyCollectionRequired: true,
      milestoneDefinition: { select: { code: true } },
    },
  });
  if (!completion) return { ok: false, error: "Booking not found." };

  const code = completion.milestoneDefinition.code;
  if (code !== "PM6" && code !== "PM9") {
    return { ok: false, error: "Only a survey or valuation booking can be rescheduled." };
  }
  if (completion.state !== "complete") {
    return { ok: false, error: "This booking isn't confirmed yet." };
  }

  const newEventDate = new Date(`${input.newDate}T00:00:00.000Z`);
  if (Number.isNaN(newEventDate.getTime())) return { ok: false, error: "Pick a valid date." };

  const oldDate = completion.eventDate;
  if (oldDate && oldDate.toISOString().slice(0, 10) === input.newDate) {
    return { ok: true }; // same day — nothing to change
  }

  await prisma.milestoneCompletion.update({
    where: { id: completion.id },
    data: { eventDate: newEventDate },
  });

  // Tell the agent it moved. The helper enforces every guard (outsourced only,
  // keys from us, a real date, opt-out). Phase 1 (2026-09-17): was awaited on
  // the response path; now post-response via after() — same args, same
  // swallow-on-error semantics, guaranteed execution.
  after(async () => {
    await maybeSendBookingDiaryEmail({
      transactionId: input.transactionId,
      code,
      eventDate: newEventDate,
      keyCollectionRequired: completion.keyCollectionRequired,
      rescheduled: true,
    }).catch(() => {});
  });

  const noun = code === "PM6" ? "lender valuation" : "survey";
  const fmt = (d: Date | null) =>
    d ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" }).format(d) : "an unset date";
  await prisma.outboundMessage.create({
    data: {
      transactionId: input.transactionId,
      type: "internal_note",
      contactIds: [],
      content: `${noun.charAt(0).toUpperCase()}${noun.slice(1)} date changed from ${fmt(oldDate)} to ${fmt(newEventDate)}.`,
      createdById: session.user.id,
      isAuditNote: true,
    },
  });

  revalidateTx(input.transactionId);
  return { ok: true };
}

/**
 * Confirm exchange or completion straight from the hub diary. Resolves the
 * vendor side of the bilateral pair (VM19 = exchange, VM20 = completion) and
 * delegates to confirmMilestoneAction, which owns ALL the downstream: ownership
 * scoping, the VM19↔PM26 / VM20↔PM27 counterpart fan-out, billing
 * (maybeStampExchange), party notifications, reminder re-eval, status auto-flip
 * and prereq-gating. Returns confirmMilestoneAction's result verbatim, so the
 * caller gets the same { ok:true, notifications } or { ok:false, missing }.
 */
export async function confirmDiaryEventAction(input: {
  transactionId: string;
  kind: "exchange" | "completion";
  // Required on an exchange confirm from the hub (critique: the modal never
  // asked for it). Persisted BEFORE the confirm below so the exchange emails,
  // which read completionDate, include the date rather than "a date to be
  // confirmed".
  completionDate?: string | null;
}) {
  const code = input.kind === "exchange" ? "VM19" : "VM20";
  const def = await prisma.milestoneDefinition.findFirst({
    where: { code },
    select: { id: true },
  });
  if (!def) {
    return { ok: false as const, kind: "prereqs_missing" as const, missing: [] as { code: string; name: string }[] };
  }
  if (input.kind === "exchange" && input.completionDate) {
    // Own ownership check inside; runs first so the completion date is on the
    // file when the exchange confirmation emails are composed.
    await saveCompletionDateAction(input.transactionId, input.completionDate);
  }
  return confirmMilestoneAction({
    transactionId: input.transactionId,
    milestoneDefinitionId: def.id,
    eventDate: new Date().toISOString(),
  });
}

export async function markNotRequiredAction(input: {
  transactionId: string;
  milestoneDefinitionId: string;
  reason: string;
  purchaseType?: PurchaseType;
}) {
  const session = await requireSession();
  const scope = getAccessScope(session);

  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");

  const result = await markNotRequiredWithCascade({
    transactionId: input.transactionId,
    milestoneDefinitionId: input.milestoneDefinitionId,
    completedById: session.user.id,
    completedByName: session.user.name ?? "",
    reason: input.reason,
    purchaseType: input.purchaseType,
  });

  revalidateTx(input.transactionId);

  return result;
}

export async function reverseMilestoneAction(input: {
  transactionId: string;
  milestoneDefinitionId: string;
  reason?: string;
  downstreamIds?: string[];
  newPurchaseType?: PurchaseType;
}) {
  const session = await requireSession();
  const scope = getAccessScope(session);

  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: { id: true, isDemo: true },
  });
  if (!tx) throw new Error("Transaction not found");

  await reverseMilestoneWithCascade({
    transactionId: input.transactionId,
    milestoneDefinitionId: input.milestoneDefinitionId,
    completedById: session.user.id,
    completedByName: session.user.name ?? "",
    reason: input.reason,
    downstreamIds: input.downstreamIds,
    newPurchaseType: input.newPurchaseType,
  });

  // Phase 1A (2026-09-17): the reversal write above is committed; the engine
  // re-eval + prediction refresh move post-response via after(). Deliberately
  // still the FULL rule pass (no anchorCodes): a reversal cascade can touch an
  // arbitrary downstream set, and narrowed-set equivalence has not been proven
  // for reversals. Same work, same order, same logging — off the click.
  after(async () => {
    // Re-evaluate reminders so freshly-reinstated milestones (and any
    // cascaded reinstatements) get their chase rules re-seeded immediately.
    // Without this, the user has to wait for the next cron tick — but the
    // click on "Reinstate" is an explicit request for the chase to resume.
    // Demo files skip this (and the PostHog event below) for the same reasons
    // as confirmMilestoneAction: no leaked reminder rows, no polluted metrics.
    if (!tx.isDemo) {
      await evaluateTransactionReminders(input.transactionId).catch((err) => {
        console.error(`[reverseMilestoneAction] evaluate failed:`, err);
      });

      await trackServerEvent(session.user.id, ANALYTICS_EVENTS.MILESTONE_UNCONFIRMED, {
        transactionId: input.transactionId,
        milestoneId:   input.milestoneDefinitionId,
        agencyId:      session.user.agencyId || undefined,
      }).catch((err) => {
        console.error("[reverseMilestoneAction] analytics capture failed", err);
      });
    }

    // Reversing a milestone lengthens the remaining critical path — refresh the
    // stored prediction so the hub date pushes back out. Best-effort.
    await refreshExpectedExchangeDate(input.transactionId).catch((err) => {
      console.error("[reverseMilestoneAction] expectedExchangeDate refresh failed", err);
    });
  });

  revalidateTx(input.transactionId);
}

// Reinstate a mortgage step on a buyer previously recorded as cash, switching
// them to mortgage-funded. When the offer is already in place, back-fill the
// three mortgage steps (applied → valuation → offer) in one go. That back-fill
// is client-silent (no step emails) but flagged backfilledCompletion so the
// timeframes analytics ignores its fake ~0-day gaps, and it leaves an internal
// note on the activity log.
export async function reinstateAsMortgageBuyerAction(input: {
  transactionId: string;
  milestoneDefinitionId: string;
  offerAlreadyReceived: boolean;
}) {
  const session = await requireSession();
  const scope = getAccessScope(session);

  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: { id: true, isDemo: true },
  });
  if (!tx) throw new Error("Transaction not found");

  // 1. Reinstate the clicked step + switch the buyer to mortgage-funded.
  await reverseMilestoneWithCascade({
    transactionId: input.transactionId,
    milestoneDefinitionId: input.milestoneDefinitionId,
    completedById: session.user.id,
    completedByName: session.user.name ?? "",
    newPurchaseType: "mortgage",
  });

  // 2. Offer already in place → back-fill applied/valuation/offer at once.
  if (input.offerAlreadyReceived) {
    const mortgageDefs = await prisma.milestoneDefinition.findMany({
      where: { side: "purchaser", code: { in: ["PM5", "PM6", "PM11"] } },
      select: { id: true },
    });
    if (mortgageDefs.length > 0) {
      await bulkCompleteMilestones(
        mortgageDefs.map((d) => d.id),
        input.transactionId,
        session.user.id,
        session.user.name ?? "",
        true, // backfilled — excluded from the timeframes analytics
      );
    }
    // Client-silent, but the file should record what happened.
    await prisma.outboundMessage.create({
      data: {
        transactionId: input.transactionId,
        type: "internal_note",
        contactIds: [],
        content: `Purchase changed to mortgage-funded. Mortgage application, valuation and offer marked complete, as the offer was already in place.`,
        createdById: session.user.id,
        createdByRole: session.user.role,
        // System change-log, not a written note — files under Audit trail even
        // though it carries a createdByRole (which the fallback heuristic treats
        // as "written"). The explicit flag is why this lands correctly.
        isAuditNote: true,
      },
    });
  }

  // Phase 1A (2026-09-17): all reinstate/back-fill writes above are committed;
  // engine re-eval (still the full rule pass — see reverseMilestoneAction) +
  // prediction refresh run post-response. Same guards, order and logging.
  after(async () => {
    if (!tx.isDemo) {
      await evaluateTransactionReminders(input.transactionId).catch((err) => {
        console.error(`[reinstateAsMortgageBuyerAction] evaluate failed:`, err);
      });
    }

    await refreshExpectedExchangeDate(input.transactionId).catch((err) => {
      console.error("[reinstateAsMortgageBuyerAction] expectedExchangeDate refresh failed", err);
    });
  });

  revalidateTx(input.transactionId);
}

// ─── Undo milestone (two-step: impact read + atomic write) ───────────────────

export async function getUndoImpactAction(input: {
  transactionId: string;
  milestoneDefinitionId: string;
}) {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");
  return getUndoImpact(input.transactionId, input.milestoneDefinitionId);
}

export async function executeUndoMilestoneAction(input: {
  transactionId: string;
  milestoneDefinitionId: string;
  mode: "target_only" | "cascade";
  reason?: string;
}) {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");

  // The canonical executeUndoMilestone enforces the mandatory exchange-reversal reason server-side
  // (EXCHANGE_REVERSAL_REASON_REQUIRED) — we simply forward it; we never substitute a default here.
  await executeUndoMilestone({
    transactionId: input.transactionId,
    milestoneDefinitionId: input.milestoneDefinitionId,
    mode: input.mode,
    completedById: session.user.id,
    completedByName: session.user.name ?? "",
    reason: input.reason,
  });

  // Undoing the survey-booked step reopens any quotes we flipped when it was
  // confirmed, so the "Get a survey quote" prompt reappears and the Command
  // Centre no longer shows a stale "booked". Never touches a `won` quote (a
  // settled referral fee). See recordSurveyBooking.
  const undoneDef = await prisma.milestoneDefinition.findUnique({
    where: { id: input.milestoneDefinitionId },
    select: { code: true },
  });
  if (undoneDef?.code === "PM9") {
    await prisma.quoteRequest.updateMany({
      where: {
        transactionId: input.transactionId,
        // Only the rows our booking flow set — never an independently-set loss
        // or a settled (won) quote.
        OR: [
          { status: { in: ["booked", "not_chosen"] } },
          { status: "lost", statusReason: "Booked outside our network" },
        ],
      },
      data: { status: "pending", bookedAt: null, statusReason: null, statusChangedAt: new Date(), statusChangedById: session.user.id },
    }).catch(() => {});
  }

  // Phase 1A (2026-09-17): the undo writes (and the PM9 quote reopen above)
  // are committed; the engine re-eval + prediction refresh run post-response.
  // Still the FULL rule pass — an undo cascade can reopen an arbitrary
  // downstream set, so no anchorCodes narrowing here. Same work, same logging.
  after(async () => {
    // 2026-07-13 fix (Chunk 2b): re-eval after an undo. executeUndoMilestone
    // cancels any active logs whose target/anchor is one of the reversed
    // milestones, but it does NOT create new logs for rules whose target is
    // now uncompleted again (e.g., undoing an NR flips the target back to
    // "available", which the engine reads as "not done yet" and would spin
    // up a fresh chase for on the next 04:00 pass). We spin them up now so
    // the timeline stays coherent with the user's action.
    await evaluateTransactionReminders(input.transactionId).catch((err) => {
      console.error("[executeUndoMilestoneAction] reminder re-eval failed", err);
    });

    // Undoing a milestone lengthens the remaining critical path — refresh the
    // stored prediction so the hub date pushes back out. Best-effort.
    await refreshExpectedExchangeDate(input.transactionId).catch((err) => {
      console.error("[executeUndoMilestoneAction] expectedExchangeDate refresh failed", err);
    });
  });

  revalidateTx(input.transactionId);
}

// ─── Exchange / Completion reconciliation ────────────────────────────────────

const BILATERAL_PAIRS: Record<string, string> = {
  VM19: "PM26", PM26: "VM19",
  VM20: "PM27", PM27: "VM20",
};

export async function getExchangeReconciliationList(input: {
  transactionId: string;
  milestoneDefinitionId: string;
}): Promise<{
  outstanding: { id: string; name: string; side: string; code: string; eventDateRequired: boolean }[];
  counterDefId: string | null;
  skipModal: boolean;
}> {
  const session = await requireSession();
  const scope = getAccessScope(session);

  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");

  return computeExchangeReconciliationList(input.transactionId, input.milestoneDefinitionId);
}

// Phase 4 Batch 4B — behaviour-preserving extraction of the reconciliation-list computation so the
// MCP exchange/completion preview can reuse the IDENTICAL canonical list (outstanding = not yet
// complete/not-required, retired enquiry codes excluded, completion codes excluded on an exchange
// confirm, round-scoped). Callers are responsible for the ownership guard (the action above keeps
// scopeOwnershipWhere; the MCP tool proves scope via its restricted-role read first).
export async function computeExchangeReconciliationList(
  transactionId: string,
  milestoneDefinitionId: string,
  db: typeof prisma = prisma,
): Promise<{
  outstanding: { id: string; name: string; side: string; code: string; eventDateRequired: boolean }[];
  counterDefId: string | null;
  skipModal: boolean;
}> {
  const input = { transactionId, milestoneDefinitionId };
  const def = await db.milestoneDefinition.findUnique({
    where: { id: input.milestoneDefinitionId },
    select: { code: true },
  });
  if (!def) throw new Error("Milestone definition not found");

  const counterCode = BILATERAL_PAIRS[def.code];
  let counterDefId: string | null = null;
  if (counterCode) {
    const counterDef = await db.milestoneDefinition.findFirst({
      where: { code: counterCode },
      select: { id: true },
    });
    counterDefId = counterDef?.id ?? null;
  }

  let excludeIds = [input.milestoneDefinitionId, counterDefId].filter(Boolean) as string[];

  // Exchange flow: completion milestones (VM20/PM27) can't have occurred yet —
  // they require exchange as a prerequisite. Exclude them so they don't appear
  // in the reconciliation list when confirming VM19 or PM26.
  if (def.code === "VM19" || def.code === "PM26") {
    const completionDefs = await db.milestoneDefinition.findMany({
      where: { code: { in: ["VM20", "PM27"] } },
      select: { id: true },
    });
    excludeIds = [...excludeIds, ...completionDefs.map((d) => d.id)];
  }

  // Enquiries rework: the granular enquiry sub-steps (PM15-19 / VM11-15) are
  // retired — "raised" then "satisfied" now covers both sides, with the back-and-
  // forth handled on the enquiries page. On files relisted before the rework the
  // old rows linger in `available`, so without this exclusion they'd be presented
  // as outstanding at exchange (and swept to complete). Every other surface
  // already filters them; this one was missed.
  const allDefs = await db.milestoneDefinition.findMany({
    where: { id: { notIn: excludeIds }, code: { notIn: [...RETIRED_ENQUIRY_CODES] } },
    select: { id: true, name: true, side: true, code: true, eventDateRequired: true, orderIndex: true },
    orderBy: [{ side: "asc" }, { orderIndex: "asc" }],
  });

  // Round-scoped: the reconciliation list filters out already-done
  // milestones so a relisted file's archived PMs aren't presented as
  // already-done on the new round.
  const txRowForReconScope = await db.propertyTransaction.findUnique({
    where: { id: input.transactionId },
    select: { activeBuyerRoundId: true },
  });
  const reconScope = forRound(txRowForReconScope?.activeBuyerRoundId ?? null, input.transactionId);
  const completions = await db.milestoneCompletion.findMany({
    where: {
      transactionId: input.transactionId,
      state: { in: ["complete", "not_required"] },
      ...milestoneScopeWhere(reconScope),
    },
    select: { milestoneDefinitionId: true },
  });
  const doneIds = new Set(completions.map((c) => c.milestoneDefinitionId));

  const outstanding = allDefs
    .filter((d) => !doneIds.has(d.id))
    .map(({ id, name, side, code, eventDateRequired }) => ({ id, name, side, code, eventDateRequired }));

  return { outstanding, counterDefId, skipModal: outstanding.length === 0 };
}

export async function confirmExchangeReconciliationAction(input: {
  transactionId: string;
  milestoneDefinitionId: string;
  eventDate?: string | null;
  outstandingIds: string[];
  outstandingDates: Record<string, string>;
  completionDate?: string;
}) {
  const session = await requireSession();
  const scope = getAccessScope(session);

  // Ownership guard stays HERE (the flow below is caller-guarded, like createSaleFlow).
  const txGuard = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: { id: true },
  });
  if (!txGuard) throw new Error("Transaction not found");

  // Phase 4 Batch 4B: the whole operation is extracted BEHAVIOUR-PRESERVINGLY into
  // confirmExchangeReconciliationFlow (the createSaleFlow pattern): the UI path passes the session
  // actor + Next's after() for the deferred fan-out and keeps its revalidates; the MCP bridge passes
  // its own actor + an immediate-await deferred runner + the approval hook. One implementation.
  const result = await confirmExchangeReconciliationFlow(
    { userId: session.user.id, userName: session.user.name ?? "", role: session.user.role ?? null },
    input,
    { runDeferred: (fn) => after(fn) },
  );

  revalidateTx(input.transactionId);
  revalidatePath("/portal", "layout");
  return result;
}

// Phase 4 Batch 4B — the canonical exchange/completion confirmation + reconciliation sweep, extracted
// verbatim from the action above. `opts.mcp` (bridge path) consumes the bound approval INSIDE the
// same 30s transaction BEFORE any mutation and threads decisionApprovalRef onto every decision the
// operation appends (sweep + primary + counterpart). `opts.runDeferred` carries the post-response
// fan-out (push + portal/auto-counterpart emails + completion pack + exchange reminder re-eval):
// the UI passes Next's after(); the bridge awaits it inline. Revalidates live in the ACTION wrapper.
export async function confirmExchangeReconciliationFlow(
  actor: { userId: string; userName: string; role: string | null },
  input: {
    transactionId: string;
    milestoneDefinitionId: string;
    eventDate?: string | null;
    outstandingIds: string[];
    outstandingDates: Record<string, string>;
    completionDate?: string;
  },
  opts?: {
    runDeferred?: (fn: () => Promise<void>) => void;
    mcp?: {
      db: typeof prisma;
      approvalHook: (tx: Prisma.TransactionClient) => Promise<{ replay: boolean }>;
      decisionApprovalRef: string | null;
    };
  },
): Promise<{ triggeredCelebration: boolean; propertyAddress?: string; replay?: boolean }> {
  const db = opts?.mcp?.db ?? prisma;
  const deferred: Array<() => Promise<void>> = [];
  const runDeferred = opts?.runDeferred ?? ((fn: () => Promise<void>) => { deferred.push(fn); });
  const decisionApprovalRef = opts?.mcp?.decisionApprovalRef ?? null;

  const [tx, def] = await Promise.all([
    db.propertyTransaction.findUnique({
      where: { id: input.transactionId },
      select: { id: true, propertyAddress: true },
    }),
    db.milestoneDefinition.findUnique({
      where: { id: input.milestoneDefinitionId },
      select: { code: true, name: true, summaryTemplate: true, side: true },
    }),
  ]);
  if (!tx) throw new Error("Transaction not found");
  if (!def) throw new Error("Milestone definition not found");

  const counterCode = BILATERAL_PAIRS[def.code];
  let counterDef = null as Awaited<ReturnType<typeof prisma.milestoneDefinition.findFirst<{
    where: { code: string };
    select: { id: true; code: true; name: true; summaryTemplate: true; side: true };
  }>>>;
  if (counterCode) {
    counterDef = await db.milestoneDefinition.findFirst({
      where: { code: counterCode },
      select: { id: true, code: true, name: true, summaryTemplate: true, side: true },
    });
  }
  const counterDefId = counterDef?.id;

  const outstandingDefs = input.outstandingIds.length > 0
    ? await db.milestoneDefinition.findMany({
        where: { id: { in: input.outstandingIds } },
        select: { id: true, code: true },
      })
    : [];

  const now = new Date();

  let replayed = false;
  await db.$transaction(async (ptx) => {
    // MCP path: consume the bound, single-use approval (fail-closed on missing evidence infra) BEFORE
    // any mutation, in THIS transaction — approval consume + sweep + confirmations co-commit
    // atomically. A replay (already-executed approval) returns having changed nothing.
    if (opts?.mcp) {
      const r = await opts.mcp.approvalHook(ptx);
      if (r.replay) { replayed = true; return; }
    }
    // Phase 4 (PERF-12): one round read for the whole transaction — the
    // sweep, the bilateral check and both completeMilestone calls each used
    // to issue their own copy of this query inside the same ptx.
    const txRowForRound = await ptx.propertyTransaction.findUnique({
      where: { id: input.transactionId },
      select: { activeBuyerRoundId: true },
    });
    const activeBuyerRoundId = txRowForRound?.activeBuyerRoundId ?? null;

    // 1. Sweep outstanding milestones FIRST so prerequisite chains are satisfied
    //    before completeMilestone runs its prereq guard for the counterpart
    //    (e.g. PM25 must be complete before completeMilestone(PM26) checks it).
    if (input.outstandingIds.length > 0) {
      // Compound upsert key dropped in Phase 1 commit 1; preserves the
      // create-if-missing branch inside the existing $transaction ptx.
      // Phase 1 commit 4e: round-scope the find + def-side-aware stamp
      // on the create branch.
      const activeBuyerRoundIdSweep = activeBuyerRoundId;
      const sweepScope = forRound(activeBuyerRoundIdSweep, input.transactionId);
      const sweepDefs = await ptx.milestoneDefinition.findMany({
        where: { id: { in: input.outstandingIds } },
        select: { id: true, side: true, code: true },
      });
      const sweepSideById = new Map(sweepDefs.map((d) => [d.id, d.side]));
      const sweepCodeById = new Map(sweepDefs.map((d) => [d.id, d.code]));
      const sweepAgencyId = (await ptx.propertyTransaction.findUnique({ where: { id: input.transactionId }, select: { agencyId: true } }))?.agencyId ?? null;
      const sweepDecisionsEnabled = await decisionsActive(ptx);
      await Promise.all(
        input.outstandingIds.map(async (defId, i) => {
          const dateStr = input.outstandingDates[defId];
          const existing = await ptx.milestoneCompletion.findFirst({
            where: {
              transactionId: input.transactionId,
              milestoneDefinitionId: defId,
              ...milestoneScopeWhere(sweepScope),
            },
            select: { id: true, state: true },
          });
          // Exchange-reconciliation sweep: an agent explicitly reconciling outstanding steps to complete.
          const sweepCtx = { agencyId: sweepAgencyId, side: (sweepSideById.get(defId) ?? "vendor") as "vendor" | "purchaser", code: sweepCodeById.get(defId) ?? "", transactionId: input.transactionId, mechanism: "manual" as const, actorUserId: actor.userId, reason: "reconciled at exchange", approvalRef: decisionApprovalRef };
          if (existing) {
            return (await applyMilestoneTransition(
              ptx,
              {
                update: {
                  id: existing.id,
                  data: {
                    state: "complete",
                    completedAt: new Date(now.getTime() + i),
                    eventDate: dateStr ? new Date(dateStr) : null,
                    completedById: actor.userId,
                    notRequiredReason: null,
                    // 2026-07-13 (Chunk 6a): if the row was previously NR'd,
                    // reconciling it to "complete" should drop the NR
                    // attribution too. Without this the timeline would say
                    // "Sam marked not required" alongside "auto-reconciled
                    // at exchange" — contradictory.
                    notRequiredById: null,
                    notRequiredAt: null,
                    reconciledAtExchange: true,
                  },
                },
              },
              "complete",
              sweepCtx,
              { decisionsEnabled: sweepDecisionsEnabled, priorState: existing.state as MilestoneAuthorityState | "locked" },
            )).completion;
          }
          return (await applyMilestoneTransition(
            ptx,
            {
              create: {
                data: {
                  transactionId: input.transactionId,
                  milestoneDefinitionId: defId,
                  state: "complete",
                  completedAt: new Date(now.getTime() + i),
                  eventDate: dateStr ? new Date(dateStr) : null,
                  completedById: actor.userId,
                  reconciledAtExchange: true,
                  buyerRoundId: sweepSideById.get(defId) === "purchaser" ? activeBuyerRoundIdSweep : null,
                },
              },
            },
            "complete",
            sweepCtx,
            { decisionsEnabled: sweepDecisionsEnabled },
          )).completion;
        })
      );

      // Cancel pending chase tasks + complete reminder logs for swept milestones
      const sweptCodes = outstandingDefs.map((d) => d.code);
      const logs = await ptx.reminderLog.findMany({
        where: {
          transactionId: input.transactionId,
          status: "active",
          reminderRule: { targetMilestoneCode: { in: sweptCodes } },
        },
        select: { id: true },
      });

      if (logs.length > 0) {
        const logIds = logs.map((l) => l.id);
        await ptx.chaseTask.updateMany({
          where: { reminderLogId: { in: logIds }, status: "pending" },
          data: { status: "cancelled" },
        });
        await ptx.reminderLog.updateMany({
          where: { id: { in: logIds } },
          data: { status: "completed", statusReason: "Exchange confirmed" },
        });
      }
    }

    // 2. Primary milestone
    const sweepConfirmer = { kind: "user" as const, id: actor.userId, name: actor.userName };
    await completeMilestone({
      transactionId: input.transactionId,
      milestoneDefinitionId: input.milestoneDefinitionId,
      confirmer: sweepConfirmer,
      eventDate: input.eventDate ? new Date(input.eventDate) : null,
      decisionApprovalRef,
    }, ptx, { def, activeBuyerRoundId });

    // 3. Bilateral counterpart — prereqs now satisfied by the sweep above
    if (counterDefId) {
      const bilateralScope = forRound(activeBuyerRoundId, input.transactionId);
      const alreadyDone = await ptx.milestoneCompletion.findFirst({
        where: {
          transactionId: input.transactionId,
          milestoneDefinitionId: counterDefId,
          state: "complete",
          ...milestoneScopeWhere(bilateralScope),
        },
      });
      if (!alreadyDone) {
        await completeMilestone({
          transactionId: input.transactionId,
          milestoneDefinitionId: counterDefId,
          confirmer: sweepConfirmer,
          eventDate: input.eventDate ? new Date(input.eventDate) : null,
          decisionApprovalRef,
        }, ptx, { def: counterDef ?? undefined, activeBuyerRoundId });
      }
    }

    // 4. Exchange Forecast sync
    if ((def.code === "VM19" || def.code === "PM26") && input.eventDate) {
      await ptx.propertyTransaction.update({
        where: { id: input.transactionId },
        data: { expectedExchangeDate: new Date(input.eventDate) },
      });
    }

    // D-8.2: re-confirming exchange withdraws any OPEN billing-adjustment request for this file — the
    // reason to adjust is gone (the file is exchanged again). Atomic with the re-exchange. Critical:
    // the approve stale-guard alone would NOT catch this (reconfirm leaves billedAtExchange unchanged),
    // so without this withdrawal a stale pending request could later credit a currently-exchanged file.
    if (def.code === "VM19" || def.code === "PM26") {
      const { withdrawOpenExchangeAdjustments } = await import("@/lib/services/billing-adjustment");
      await withdrawOpenExchangeAdjustments(ptx, input.transactionId, "Exchange re-confirmed — adjustment no longer applicable");
    }
  }, {
    // Default 5s is too tight: this block does the outstanding sweep, both
    // bilateral completeMilestone fan-outs (6-10 queries each), and the
    // expectedExchangeDate update. The staging deploy hit P2028 at 5333ms
    // (Vercel log digest 1190048595, 2026-06-07). 30s clears the bilateral
    // exchange pair without changing semantics.
    timeout: 30000,
    maxWait: 10000,
  });

  if (replayed) return { triggeredCelebration: false, replay: true };

  // 2026-07-13 fix (Chunk 2a): sync re-eval so any reminder rules that
  // were dormant waiting on the reconciled milestones' eventDate wake up
  // immediately. Reconciliation sets eventDates on VM19/PM26 (or their
  // bilateral counterparts) and any earlier milestones the sweep closed;
  // without this call a follow-up chase anchored on those events would
  // sit idle until the next 04:00 cron.
  //
  // 2026-08-08: pass anchorCodes (primary + bilateral counterpart + every
  // outstanding code the sweep just closed) so the engine loops over the
  // relevant rules instead of all ~40. Same behavioural guarantee — any
  // exchange-gated rule is still checked because the filter always includes
  // requiresExchangeReady=true rules.
  const anchorCodesForEval = [
    def.code,
    counterCode,
    ...outstandingDefs.map((d) => d.code),
  ].filter((c): c is string => typeof c === "string");

  // Phase 1A (2026-09-17): same split as confirmMilestoneAction. Completion
  // reconciliations (VM20/PM27) keep the engine synchronous in its pre-1A
  // position — evaluateTransactionReminders early-returns on non-active files
  // and reads tx.completionDate, so it must run BEFORE the completionDate
  // sync + maybeAutoCompleteTransaction status flip below. Exchange
  // reconciliations (VM19/PM26) defer it to after().
  const isCompletionConfirm = def.code === "VM20" || def.code === "PM27";
  if (isCompletionConfirm) {
    await evaluateTransactionReminders(input.transactionId, {
      anchorCodes: anchorCodesForEval,
    }).catch((err) => {
      console.error("[confirmExchangeReconciliationAction] reminder re-eval failed", err);
    });
  }

  runDeferred(async () => {
    if (!isCompletionConfirm) {
      await evaluateTransactionReminders(input.transactionId, {
        anchorCodes: anchorCodesForEval,
      }).catch((err) => {
        console.error("[confirmExchangeReconciliationAction] reminder re-eval failed", err);
      });
    }

    // Push notifications + client email fan-out, moved here from the request
    // path (Phase 1A) — same recipients, conditions and relative order; each
    // helper awaited (keeping its own .catch) so after() holds the invocation
    // open until the sends are handed off.
    const code  = def.code;
    const label = getMilestoneCopy(code).label;
    const short = tx.propertyAddress.split(",")[0];

    // Unified exchange / completion strings — matches Site 8 + the portal
    // confirm path; see PUSH_NOTIF_STRINGS for the approved set.
    let title = "Milestone completed";
    let body: string | ((role: string | null) => string) = `${label} confirmed for ${short}.`;

    if (code === "VM19" || code === "PM26") {
      title = "Contracts exchanged!";
      body  = `Contracts have been exchanged on ${short}. Congratulations!`;
    } else if (code === "VM20" || code === "PM27") {
      title = "Completion confirmed!";
      body  = (role) => `Your ${role === "vendor" ? "sale" : "purchase"} of ${short} is complete. Congratulations!`;
    }

    await pushToTransaction(input.transactionId, { title, body, urlPath: "/progress" }).catch(() => {});

    // Skeleton-mode wiring (added 2026-05-27) — see equivalent comment block
    // at the top callsite of sendAdminMilestoneNotificationToPortal above.
    // isBilateralCounterpartComplete cannot be allowed to throw — defaults to
    // false on error, which means the email assembler uses the pre-handoff
    // Section set (safer than the post-handoff one if state is unclear).
    const confirmerRoute_re = roleToConfirmerRoute(actor.role ?? undefined);
    const counterpartComplete_re = await isBilateralCounterpartComplete(input.transactionId, code).catch(() => false);
    const handoffDirection_re = computeHandoffDirection(code, counterpartComplete_re);

    await sendAdminMilestoneNotificationToPortal(
      input.transactionId,
      code,
      input.eventDate ?? null,
      actor.userId,
      confirmerRoute_re,
      handoffDirection_re,
    ).catch(() => {});

    // Auto-counterpart fan-out + completion-pack scheduling on the
    // reconciliation path too — same rules as the standard confirm path.
    await fireAutoCounterpartEmails(
      input.transactionId,
      code,
      actor.userId,
      confirmerRoute_re,
    ).catch(() => {});
    if (code === "VM19" || code === "PM26") {
      await scheduleOrSendCompletionPack(input.transactionId, code).catch(() => {});
    }
  });

  // (Revalidates live in the ACTION wrapper — the flow is transport-agnostic.)

  // Completion date sync for VM20/PM27 (confirmed at completion).
  // Wrapped — the milestone is already saved by this point; the date
  // sync is a polish step and must not bring the whole action down.
  if ((def.code === "VM20" || def.code === "PM27") && input.eventDate) {
    try {
      const actualDate = new Date(input.eventDate);
      const txData = await db.propertyTransaction.findFirst({
        where: { id: input.transactionId },
        select: { completionDate: true },
      });
      const existingDate = txData?.completionDate;
      const dateMismatch = !existingDate ||
        Math.abs(actualDate.getTime() - existingDate.getTime()) > 12 * 3600 * 1000;
      if (dateMismatch) {
        await db.propertyTransaction.update({
          where: { id: input.transactionId },
          data: { completionDate: actualDate },
        });
      }
    } catch (err) {
      console.error("[confirmExchangeReconciliationAction] completionDate sync failed:", err);
    }
  }

  // Auto-flip tx.status to "completed" once both completion milestones land.
  // The reconciliation path writes VM20 + PM27 (bilateral) inside the
  // $transaction above; without this call the file stays "active" until the
  // 03:45 UTC completion-safety-net cron catches it. Surfaced 2026-08-08 on
  // four files completed via this action (18 Commissioner, 17 Bushy,
  // 29 Sears, 54 Launcelot) — all four sat in the Active tab while both
  // completion milestones were already ticked. Same helper + same gate as
  // confirmMilestoneAction line 232.
  if (def.code === "VM20" || def.code === "PM27") {
    await maybeAutoCompleteTransaction(input.transactionId, {
      actorUserId: actor.userId,
    });
  }

  // Expected completion date captured at exchange time (VM19/PM26).
  // Same protection — the exchange already wrote, the predicted-completion
  // update is a downstream polish step.
  if ((def.code === "VM19" || def.code === "PM26") && input.completionDate) {
    try {
      await db.propertyTransaction.update({
        where: { id: input.transactionId },
        data: { completionDate: new Date(input.completionDate) },
      });
    } catch (err) {
      console.error("[confirmExchangeReconciliationAction] expected completionDate update failed:", err);
    }
  }

  // Push + email fan-out for this reconciliation now lives in the after()
  // block above (Phase 1A) — same recipients and conditions, post-response.

  // Bridge path (no runDeferred passed): run the collected fan-out NOW, awaited, best-effort — the
  // same content the UI defers via after(). Each helper carries its own .catch.
  for (const fn of deferred) {
    await fn().catch((err) => console.error("[confirmExchangeReconciliationFlow] deferred fan-out failed:", err));
  }

  const isExchangeCode = def.code === "VM19" || def.code === "PM26";
  return {
    triggeredCelebration: isExchangeCode,
    propertyAddress: isExchangeCode ? tx.propertyAddress : undefined,
  };
}

// ── Reconciliation-on-claim ───────────────────────────────────────────────────
// Called immediately after /api/claim succeeds when the agent selected
// "Already in progress" on the claim form. Marks the ticked milestones complete
// with the agent-supplied real-world eventDate (may be null) and the
// reconciledAtClaim=true flag so analytics, predictions, and reminders treat
// these as backdated catch-up rather than real-time activity.
//
// Per Stage 1 design (memory/project_reconciliation_arc.md):
//   - completedAt = now (when the agent ticked)
//   - eventDate   = agent-supplied real-world date, or null if unknown
//   - reconciledAtClaim = true
//   - state = "complete"
//   - completedById = claiming agent
//   - unlockDirectDependents() called for each (so downstream milestones unlock)
//
// Failure semantics: if any single completion errors, throw. /api/claim catches
// and treats the whole reconciliation as best-effort — agent lands on file with
// whatever was successfully applied (or none if early failure). Not fatal to the
// claim itself.
export async function reconcileClaimMilestonesAction(input: {
  transactionId: string;
  completions: Array<{ milestoneDefinitionId: string; eventDate?: string | null }>;
}): Promise<{ applied: number }> {
  const session = await requireSession();
  const scope = getAccessScope(session);

  // Ownership check: the caller must have access to this transaction.
  // Since this is called immediately after claim, the user just became the agent on it.
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");

  if (input.completions.length === 0) return { applied: 0 };

  // Look up the milestone codes so we can call unlockDirectDependents per milestone.
  // Also load side so the create-branch buyerRoundId stamp is def-side-aware.
  const defIds = input.completions.map((c) => c.milestoneDefinitionId);
  const defs = await prisma.milestoneDefinition.findMany({
    where: { id: { in: defIds } },
    select: { id: true, code: true, side: true },
  });
  const codeById = new Map(defs.map((d) => [d.id, d.code]));
  const sideById = new Map(defs.map((d) => [d.id, d.side]));

  const txRowForReconClaim = await prisma.propertyTransaction.findUnique({
    where: { id: input.transactionId },
    select: { activeBuyerRoundId: true, agencyId: true },
  });
  const reconClaimRoundId = txRowForReconClaim?.activeBuyerRoundId ?? null;
  const reconClaimAgencyId = txRowForReconClaim?.agencyId ?? null;
  const reconClaimDecisionsEnabled = await decisionsActive(prisma);
  const reconClaimScope = forRound(reconClaimRoundId, input.transactionId);

  const now = new Date();
  let applied = 0;

  // Apply each completion individually so a single failure doesn't roll back the
  // whole batch — agent gets partial reconciliation rather than none.
  for (let i = 0; i < input.completions.length; i++) {
    const c = input.completions[i]!;
    const code = codeById.get(c.milestoneDefinitionId);
    if (!code) continue; // Unknown definitionId — skip silently

    // Generic summary text — must NOT use the milestone's regular template
    // (which would say "Sarah confirmed X" for work Sarah didn't do — misleading
    // in the activity feed). Per ruling F: structure now, voice polish later.
    const eventDateObj = c.eventDate ? new Date(c.eventDate) : null;
    const summaryText = eventDateObj
      ? `Recorded on claim — happened on ${eventDateObj.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`
      : `Recorded on claim — actual date unknown`;

    try {
      // Wrapped in $transaction so the find→(update|create) for this
      // row is atomic; the partial unique index catches concurrent races.
      await prisma.$transaction(async (ptx) => {
        const existing = await ptx.milestoneCompletion.findFirst({
          where: {
            transactionId: input.transactionId,
            milestoneDefinitionId: c.milestoneDefinitionId,
            ...milestoneScopeWhere(reconClaimScope),
          },
          select: { id: true, state: true },
        });
        // Claim reconciliation: an agent recording historically-complete steps on claiming a file.
        const claimCtx = { agencyId: reconClaimAgencyId, side: (sideById.get(c.milestoneDefinitionId) ?? "vendor") as "vendor" | "purchaser", code: code ?? "", transactionId: input.transactionId, mechanism: "manual" as const, actorUserId: session.user.id, reason: "recorded on claim" };
        if (existing) {
          await applyMilestoneTransition(
            ptx,
            {
              update: {
                id: existing.id,
                data: {
                  state: "complete",
                  completedAt: new Date(now.getTime() + i),
                  eventDate: eventDateObj,
                  completedById: session.user.id,
                  notRequiredReason: null,
                  // 2026-07-13 (Chunk 6a): drop stale NR attribution on the
                  // rare case of NR'd row being claim-reconciled to complete.
                  notRequiredById: null,
                  notRequiredAt: null,
                  reconciledAtClaim: true,
                  summaryText,
                },
              },
            },
            "complete",
            claimCtx,
            { decisionsEnabled: reconClaimDecisionsEnabled, priorState: existing.state as MilestoneAuthorityState | "locked" },
          );
          return;
        }
        await applyMilestoneTransition(
          ptx,
          {
            create: {
              data: {
                transactionId: input.transactionId,
                milestoneDefinitionId: c.milestoneDefinitionId,
                state: "complete",
                completedAt: new Date(now.getTime() + i), // Tiny offset to preserve ordering
                eventDate: eventDateObj,
                completedById: session.user.id,
                reconciledAtClaim: true,
                summaryText,
                buyerRoundId: sideById.get(c.milestoneDefinitionId) === "purchaser" ? reconClaimRoundId : null,
              },
            },
          },
          "complete",
          claimCtx,
          { decisionsEnabled: reconClaimDecisionsEnabled },
        );
      });

      // Unlock direct dependents so the downstream milestones become available.
      // Stage 1 design rule — exchange reconciliation has a known bug here; we
      // explicitly avoid repeating it.
      await unlockDirectDependents(input.transactionId, code).catch((err) =>
        console.error(`[reconcileClaimMilestonesAction] unlock failed for ${code}:`, err),
      );

      applied++;
    } catch (err) {
      console.error(
        `[reconcileClaimMilestonesAction] failed to apply ${code} on tx ${input.transactionId}:`,
        err,
      );
      // Continue with the rest — partial reconciliation is better than none
    }
  }

  // Flag the file as claimed-while-in-progress once any past milestone was
  // reconciled. This is the single chokepoint both reconciliation paths run
  // through (inline claim route + deferred ReconcileLaterBanner), so setting
  // it here catches every case. Date-derived velocity metrics (velocity
  // medians, days-to-exchange, solicitor averages) read claimedInProgress the
  // same way they read isMigrated and exclude the file: its createdAt is the
  // claim day, not the day the sale was agreed. Best-effort — a failed flag
  // write must not fail the reconciliation.
  if (applied > 0) {
    await prisma.propertyTransaction
      .update({
        where: { id: input.transactionId },
        data: { claimedInProgress: true },
      })
      .catch((err) => {
        console.error("[reconcileClaimMilestonesAction] claimedInProgress flag write failed", err);
      });
  }

  // Phase 1A (2026-09-17): all reconciliation writes above are committed and
  // `applied` is already known — the engine pass runs post-response.
  after(async () => {
    // 2026-07-13 fix (Chunk 2a): re-eval so any reminder rules that
    // were dormant waiting on a reconciled milestone's eventDate wake up
    // immediately. reconcile-on-claim writes eventDate on every applied code
    // - without this call any follow-up chases anchored on those events
    // would only start after the next 04:00 cron.
    await evaluateTransactionReminders(input.transactionId).catch((err) => {
      console.error("[reconcileClaimMilestonesAction] reminder re-eval failed", err);
    });
  });

  revalidateTx(input.transactionId);
  return { applied };
}

// ─── Admin migration: backdated bulk tick ──────────────────────────────────
// Admin-only. Marks a batch of milestones complete with HISTORICAL dates from
// the old system. Designed to leave the file INDISTINGUISHABLE from a natively-
// created one in the UI:
//   - completedById attributed to the chosen agent (not admin); null when no
//     agent is picked (renders as "Auto-confirmed" like portal confirmations)
//   - summaryText left null so the timeline renders the milestone's normal
//     name without any "[Migrated]" marker
//   - NO OutboundMessage rows written — MilestoneCompletion already surfaces
//     in the Updates feed via getActivityTimeline (lib/services/comms.ts:47),
//     so writing internal_notes would duplicate every entry
//   - lastActivityAt set to the latest backdated event so the file doesn't
//     read as "Just added" on activity-driven widgets
//   - one evaluateTransactionReminders pass at the end to recompute reminders
//
// Caller (the migration page) is expected to call createTransactionAction first
// with migrationCreatedAt + migrationAgentUserId set, then call this with the
// same agentUserId for the historical milestone ticks.
export async function migrateCompleteMilestonesAction(input: {
  transactionId: string;
  completions: Array<{ milestoneDefinitionId: string; eventDate: string }>;
  agentUserId?: string;
}): Promise<{ applied: number }> {
  const session = await requireSession();
  if (session.user.role !== "admin") {
    throw new Error("Forbidden: migration action requires admin role");
  }

  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: input.transactionId },
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");

  if (input.completions.length === 0) return { applied: 0 };

  // Attribute completions to the chosen agent. Null when not supplied — better
  // than the admin's id (which renders as "Admin confirmed X" in the timeline).
  // The silent backdated-tick core is shared with the Boardwalk self-service
  // migration flow (lib/services/migrate-milestones.ts) — identical behaviour,
  // each caller gates itself.
  const { applied } = await applyMigratedMilestoneCompletions({
    transactionId: input.transactionId,
    completions: input.completions,
    completerId: input.agentUserId ?? null,
  });

  revalidateTx(input.transactionId);
  return { applied };
}

// Critique #23: agent/SP sets (or clears) the "searches expected back" date on
// the searches-results step (PM13). Writes MilestoneCompletion.expectedDate,
// which re-anchors the PM13 chase (ReminderRule.useExpectedDate) and shows on
// both clients' portals. Mirrors the client/solicitor expectedDate write, with
// the agent access-scope guard. Scoped to PM13 so it can't be misused to date
// arbitrary steps from this control.
export async function setSearchesExpectedBackAction(input: {
  transactionId: string;
  milestoneDefinitionId: string;
  expectedDate: string | null;
}): Promise<{ ok: boolean }> {
  const session = await requireSession();
  const scope = getAccessScope(session);

  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: { id: true, activeBuyerRoundId: true },
  });
  if (!tx) throw new Error("Transaction not found");

  const def = await prisma.milestoneDefinition.findUnique({
    where: { id: input.milestoneDefinitionId },
    select: { id: true, code: true },
  });
  if (!def || def.code !== "PM13") throw new Error("Milestone not found");

  const date = input.expectedDate ? new Date(input.expectedDate) : null;
  if (date && Number.isNaN(date.getTime())) throw new Error("Please choose a valid date.");

  const roundScope = forRound(tx.activeBuyerRoundId, tx.id);
  const existing = await prisma.milestoneCompletion.findFirst({
    where: { transactionId: tx.id, milestoneDefinitionId: def.id, ...milestoneScopeWhere(roundScope) },
    select: { id: true },
  });
  if (existing) {
    await prisma.milestoneCompletion.update({ where: { id: existing.id }, data: { expectedDate: date } });
  } else {
    // PM13 is purchaser-side — stamp the active buyer round, matching the portal
    // + solicitor writers.
    await prisma.milestoneCompletion.create({
      data: {
        transactionId: tx.id,
        milestoneDefinitionId: def.id,
        state: "available",
        expectedDate: date,
        buyerRoundId: tx.activeBuyerRoundId,
      },
    });
  }

  // Re-time the chase now (so the work queue reflects the new anchor without
  // waiting for the next cron pass), then refresh the file surfaces.
  await evaluateTransactionReminders(tx.id).catch(() => {});
  revalidateTx(tx.id);
  return { ok: true };
}
