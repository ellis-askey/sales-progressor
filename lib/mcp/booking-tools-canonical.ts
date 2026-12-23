// lib/mcp/booking-tools-canonical.ts
//
// Phase 4 Batch 4C — MCP survey (PM9) / lender-valuation (PM6) BOOKING management
// (preview_manage_booking / manage_booking). One Class-C tool pair over three operations, each
// delegating to the EXACT canonical booking function behind a bound, single-use, human-confirmed,
// connection-bound approval (no parallel business logic — Law 7):
//   • confirm    → releaseProvisionalBooking (outcome "confirm", or "desktop" for a PM6 desktop valuation)
//   • reschedule → changeBookingDateCore
//   • release    → releaseProvisionalBooking (outcome "silent") | markNotRequiredWithCascade ("not_required")
//
// This file imports NO @/lib/prisma — reads are scoped through the restricted role (canonicalMilestones
// + mcp.withScope); the privileged canonical mutation runs behind the dynamically-imported bridge
// (lib/services/mcp-booking) which re-applies scopeOwnershipWhere at execution (B-1) and co-commits the
// approval consume with the mutation. Reversal/undo of a booking confirmation remains undo_milestone
// (Batch 4A); recording a brand-new booking that no buyer has logged remains confirm_milestone — this
// tool MANAGES buyer-logged provisional bookings and reschedules, which neither of those cover.
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { randomUUID } from "node:crypto";
import { canonicalMilestones } from "@/lib/mcp/repo/canonical-detail";
import { createPersistentApproval, hashPayload, recordPersistentAudit } from "@/lib/mcp/actions/persistence";

type MRow = { code: string; status: string; title: string; side: string; prerequisites: string[] };
type Checklist = { vendor: MRow[]; purchaser: MRow[] };
type ToolOutput = { content: Array<{ type: "text"; text: string }> };
function out(note: string, payload?: unknown): ToolOutput {
  return payload === undefined
    ? { content: [{ type: "text", text: note }] }
    : { content: [{ type: "text", text: note }, { type: "text", text: JSON.stringify(payload, null, 2) }] };
}

const BOOKING_CODES = new Set(["PM6", "PM9"]);
const label = (code: string) => (code === "PM6" ? "lender valuation" : "survey");

type BookingState = {
  completionId: string | null;
  state: string | null;
  eventDate: Date | null;
  keyCollectionRequired: boolean | null;
  awaitingBookingConfirmation: boolean;
  defId: string;
  title: string;
  side: "vendor" | "purchaser";
  status: string; // checklist status (available/complete/locked/not_required)
};

export function registerCanonicalBookingTools(server: McpServer, scope: AccessScope, actor: McpActor, mcp: McpPrisma, baseUrl?: string): void {
  const saleRef = { saleRef: z.string().min(1).describe("The sale id") };
  const agencyId = scope.kind === "agency" ? scope.agencyIds[0] : scope.kind === "business" ? scope.businessId : "";
  const approvalUrl = (ref: string): string | null => {
    if (!baseUrl) return null;
    const u = new URL("/confirm-action", baseUrl);
    u.searchParams.set("ref", ref);
    return u.href;
  };
  const svWith = (base: string, extras: string[]): string => [base, ...extras].join("|");

  // Scoped read of the booking milestone's checklist entry + its completion row.
  async function loadBooking(saleId: string, code: string): Promise<{ error: string; soft?: boolean } | BookingState> {
    const checklist = (await canonicalMilestones(mcp, scope, saleId)) as Checklist | null;
    if (!checklist) return { error: `No sale found for "${saleId}" within your permitted scope.` };
    const entry = [...checklist.vendor, ...checklist.purchaser].find((m) => m.code === code);
    if (!entry) return { error: `${code} is not applicable to this sale.`, soft: true };
    const side: "vendor" | "purchaser" = checklist.vendor.some((m) => m.code === code) ? "vendor" : "purchaser";
    const def = await mcp.withScope(scope, (tx) => tx.milestoneDefinition.findFirst({ where: { code }, select: { id: true } }));
    if (!def) return { error: `Milestone ${code} not found.` };
    const row = await mcp.withScope(scope, (tx) =>
      tx.milestoneCompletion.findFirst({
        where: { transactionId: saleId, milestoneDefinitionId: def.id },
        select: { id: true, state: true, eventDate: true, keyCollectionRequired: true, awaitingBookingConfirmation: true },
      }),
    );
    return {
      completionId: row?.id ?? null,
      state: row?.state ?? null,
      eventDate: row?.eventDate ?? null,
      keyCollectionRequired: row?.keyCollectionRequired ?? null,
      awaitingBookingConfirmation: row?.awaitingBookingConfirmation ?? false,
      defId: def.id,
      title: entry.title,
      side,
      status: entry.status,
    };
  }

  // The material booking state folded into the approval's stateVersion — so a change between preview
  // and execute (the buyer re-logs, another confirmer releases it, the date moves) makes the approval
  // stale (ABA), checked by the same milestoneConfirmStateVersion the other Phase-4 tools use.
  async function bookingStateVersion(saleId: string, code: string, b: BookingState): Promise<string> {
    const { milestoneConfirmStateVersion } = await import("@/lib/services/milestone-transition");
    const base = await mcp.withScope(scope, (tx) =>
      milestoneConfirmStateVersion(tx, { agencyId, side: b.side, transactionId: saleId, code, status: b.status }),
    );
    const bk = hashPayload({
      awaiting: b.awaitingBookingConfirmation,
      eventDate: b.eventDate ? b.eventDate.toISOString().slice(0, 10) : null,
      keys: b.keyCollectionRequired,
      state: b.state,
    }).slice(0, 12);
    return svWith(base, [`bk:${bk}`]);
  }

  // Is the mortgage offer (PM11) already confirmed? (PM6 release suppresses client comms if so.)
  async function mortgageOfferConfirmed(saleId: string): Promise<boolean> {
    const offer = await mcp.withScope(scope, (tx) =>
      tx.milestoneCompletion.findFirst({ where: { transactionId: saleId, milestoneDefinition: { code: "PM11" }, state: "complete" }, select: { id: true } }),
    );
    return !!offer;
  }

  const operationArg = {
    operation: z.enum(["confirm", "reschedule", "release"]).describe(
      "confirm = confirm a buyer-logged provisional booking (releases the held client emails); reschedule = move a confirmed booking's date; release = resolve a provisional booking WITHOUT client emails (silent log, or not_required if it was never a genuine booking)",
    ),
  };
  const inputShape = {
    ...saleRef,
    milestoneCode: z.string().min(1).describe("PM9 (survey) or PM6 (lender valuation)"),
    ...operationArg,
    eventDate: z.string().optional().describe("confirm: the appointment date (ISO yyyy-mm-dd); omit to keep the date the buyer logged"),
    keyCollectionRequired: z.boolean().optional().describe("confirm (PM6/PM9): true = keys collected from the branch, false = straight to property"),
    desktop: z.boolean().optional().describe("confirm (PM6 only): a lender DESKTOP valuation with no physical visit — clears the date and swaps to desktop wording"),
    newDate: z.string().optional().describe("reschedule: the new appointment date (ISO yyyy-mm-dd)"),
    outcome: z.enum(["silent", "not_required"]).optional().describe("release: silent = log it, no client emails; not_required = it was not a genuine booking (marks the step and its dependents not required)"),
    reason: z.string().optional().describe("release outcome=not_required: the user's reason WHY it is not a genuine booking (mandatory; recorded on the decision + audit). Ask the user; never invent it."),
  };

  // Shared validation → returns the applicable plan (what execution will do) or a soft refusal
  // (no approval minted). Keeps preview and execute in lock-step.
  function planFor(
    op: string,
    code: string,
    b: BookingState,
    a: { eventDate?: unknown; keyCollectionRequired?: unknown; desktop?: unknown; newDate?: unknown; outcome?: unknown; reason?: unknown },
  ): { error: string } | {
    kind: "confirm"; outcome: "confirm" | "desktop"; keyCollectionRequired: boolean; eventDate: string | null;
  } | {
    kind: "reschedule"; newDate: string;
  } | {
    kind: "release_silent";
  } | {
    kind: "release_not_required"; reason: string;
  } {
    if (op === "confirm") {
      if (!b.awaitingBookingConfirmation) {
        return { error: `There is no buyer-logged ${label(code)} booking awaiting confirmation on this sale${b.status === "complete" ? " (the step is already confirmed — use operation \"reschedule\" to change its date)" : ""}. To record a brand-new booking the buyer has not logged, use confirm_milestone.` };
      }
      const desktop = code === "PM6" && a.desktop === true;
      if (a.desktop === true && code !== "PM6") return { error: "A desktop valuation applies only to PM6 (lender valuation)." };
      // keyCollectionRequired is meaningful only for a real (non-desktop) confirm; desktop forces false.
      const kcr = desktop ? false : a.keyCollectionRequired === true;
      return { kind: "confirm", outcome: desktop ? "desktop" : "confirm", keyCollectionRequired: kcr, eventDate: a.eventDate ? String(a.eventDate) : null };
    }
    if (op === "reschedule") {
      if (b.state !== "complete") return { error: `This ${label(code)} booking isn't confirmed yet, so there is no date to reschedule.` };
      if (!a.newDate) return { error: "Provide the new appointment date (newDate, ISO yyyy-mm-dd)." };
      const d = new Date(`${String(a.newDate)}T00:00:00.000Z`);
      if (Number.isNaN(d.getTime())) return { error: "Pick a valid new date (ISO yyyy-mm-dd)." };
      return { kind: "reschedule", newDate: String(a.newDate) };
    }
    // release
    if (!b.awaitingBookingConfirmation) {
      return { error: `There is no buyer-logged ${label(code)} booking awaiting confirmation to release on this sale.` };
    }
    const outcome = a.outcome ? String(a.outcome) : "silent";
    if (outcome === "not_required") {
      const reason = a.reason ? String(a.reason).trim() : "";
      if (!reason) return { error: "A reason is required to mark a booking not required (it was logged in error / not a genuine booking). Ask the user why; never invent it." };
      return { kind: "release_not_required", reason };
    }
    return { kind: "release_silent" };
  }

  // ─────────────────────────────── PREVIEW ───────────────────────────────
  server.registerTool(
    "preview_manage_booking",
    {
      title: "Preview confirming / rescheduling / releasing a survey or lender-valuation booking + mint an approval",
      description:
        "Preview a survey (PM9) or lender-valuation (PM6) BOOKING action and, if it is applicable, mint a bound approval the user must confirm (you cannot approve it yourself). Three operations: confirm a buyer-logged provisional booking (releases the held buyer/seller confirmation emails and, for an outsourced file where keys come from the branch, the agent's booking-day diary email); reschedule a confirmed booking's date (moves the appointment, no client email, only the agency agent's rescheduled diary note); or release a provisional booking without client emails (silent log, or not_required when it was never a genuine booking — which also marks any dependent step, e.g. the survey report, not required). The preview states exactly which notifications will be released, held or suppressed (including the PM6 desktop-valuation wording, the PM6 mortgage-offer-already-confirmed suppression, and the past-date suppression) and whether a decision is recorded. If the action does not apply (nothing awaiting confirmation, or an unconfirmed booking you tried to reschedule) NO approval is minted. Nothing changes until approved and manage_booking is called.",
      inputSchema: inputShape,
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const code = String(a.milestoneCode);
      const op = String(a.operation);
      if (!BOOKING_CODES.has(code)) return out(`manage_booking is for PM9 (survey) or PM6 (lender valuation). No approval issued.`);
      const b = await loadBooking(saleId, code);
      if ("error" in b) return out(`${b.error} No approval issued.`, "soft" in b && b.soft ? { applicable: false } : undefined);

      const plan = planFor(op, code, b, a);
      if ("error" in plan) return out(`${plan.error} No approval issued.`, { applicable: false, requiresUserConfirmation: false });

      // Build the human-readable consequence + the scope-safe disclosure, accurate to what execute will do.
      let consequence = "";
      const disclosure: Record<string, unknown> = { operation: op, code, milestone: b.title };
      const rows: Array<{ label: string; value: string }> = [{ label: "Booking", value: `${b.title} (${label(code)})` }];

      if (plan.kind === "confirm" || plan.kind === "release_silent") {
        const outcome = plan.kind === "confirm" ? plan.outcome : "silent";
        const effDate = outcome === "desktop" ? null : plan.kind === "confirm" && plan.eventDate ? plan.eventDate : b.eventDate ? b.eventDate.toISOString().slice(0, 10) : null;
        // Suppression guards (match releaseProvisionalBooking exactly) — disclosed precisely.
        const offerConfirmed = code === "PM6" ? await mortgageOfferConfirmed(saleId) : false;
        const todayIso = new Date().toISOString().slice(0, 10);
        const pastDate = !!effDate && effDate < todayIso;
        const suppressed = outcome === "silent" || offerConfirmed || pastDate;
        const suppressReason = outcome === "silent" ? "you chose to log it silently" : offerConfirmed ? "the mortgage offer is already recorded (a valuation email now would contradict it)" : pastDate ? "the appointment date has passed" : null;
        if (plan.kind === "confirm" && outcome === "desktop") {
          consequence = `Confirm this lender valuation as a DESKTOP valuation (no site visit): the booking's hold is released, the date is cleared, the buyer and seller get the desktop-valuation wording${offerConfirmed ? " — but client emails are suppressed because the mortgage offer is already recorded (an internal note is written instead)" : ""}. No agent diary email (desktop never needs keys).`;
        } else if (suppressed) {
          consequence = `${plan.kind === "confirm" ? "Confirm" : "Release"} this ${label(code)} booking${effDate ? ` for ${effDate}` : ""}: the hold is released and the step stands confirmed, but NO client emails are sent because ${suppressReason}. A single internal note records it. ${outcome === "silent" ? "" : "No agent diary email."}`;
        } else {
          consequence = `Confirm this ${label(code)} booking${effDate ? ` for ${effDate}` : ""}: releases the held buyer and seller confirmation emails (with the date) and a portal update${plan.kind === "confirm" && plan.keyCollectionRequired ? ", and — on an outsourced file where keys come from the branch — the agency agent's booking-day diary email with a calendar invite" : " (no agent diary email: keys are not collected from the branch)"}. The step is already complete; this lifts the \"awaiting confirmation\" hold. No authority change is recorded (the booking was logged when the buyer completed it).`;
        }
        Object.assign(disclosure, { outcome, eventDate: effDate, keyCollectionRequired: plan.kind === "confirm" ? plan.keyCollectionRequired : null, clientEmails: suppressed ? "suppressed" : "released", clientEmailsSuppressedReason: suppressReason, appendsDecision: false });
        rows.push({ label: "Operation", value: plan.kind === "confirm" ? (outcome === "desktop" ? "Confirm (desktop valuation)" : "Confirm provisional booking") : "Release (silent)" });
        if (effDate) rows.push({ label: "Appointment date", value: effDate });
        rows.push({ label: "Client notifications", value: suppressed ? `suppressed (${suppressReason})` : "released (buyer + seller)" });
      } else if (plan.kind === "release_not_required") {
        consequence = `Mark this ${label(code)} step NOT REQUIRED (it was logged in error / not a genuine booking): the step and any dependent step (for a survey, its survey-report) are marked not required, the \"awaiting confirmation\" hold is cleared, a single internal note records your reason, and NO client emails are sent. This DOES record a decision in the append-only history.`;
        Object.assign(disclosure, { outcome: "not_required", reason: plan.reason, clientEmails: "none", appendsDecision: true });
        rows.push({ label: "Operation", value: "Release — not required" }, { label: "Reason", value: plan.reason }, { label: "Client notifications", value: "none" });
      } else {
        // reschedule
        const from = b.eventDate ? b.eventDate.toISOString().slice(0, 10) : "an unset date";
        const sameDay = b.eventDate && b.eventDate.toISOString().slice(0, 10) === plan.newDate;
        consequence = sameDay
          ? `The ${label(code)} is already dated ${plan.newDate} — rescheduling to the same day changes nothing and sends no email.`
          : `Reschedule this ${label(code)} from ${from} to ${plan.newDate}: moves the stored appointment date and writes an internal note. NO client email is sent${b.keyCollectionRequired ? "; on an outsourced file where keys come from the branch, the agency agent gets a \"rescheduled\" diary email with a fresh calendar invite" : " and no agent diary email (keys are not collected from the branch)"}. No authority change is recorded; the morning-of reminder self-corrects to the new day.`;
        Object.assign(disclosure, { from, newDate: plan.newDate, sameDay: !!sameDay, clientEmails: "none", appendsDecision: false });
        rows.push({ label: "Operation", value: "Reschedule" }, { label: "New date", value: plan.newDate }, { label: "Client notifications", value: "none (agent diary only, if applicable)" });
      }

      const stateVersion = await bookingStateVersion(saleId, code, b);
      const payloadHash = hashPayload({
        operation: op, code,
        eventDate: plan.kind === "confirm" ? plan.eventDate : null,
        keyCollectionRequired: plan.kind === "confirm" ? plan.keyCollectionRequired : null,
        outcome: plan.kind === "confirm" ? plan.outcome : plan.kind === "release_silent" ? "silent" : plan.kind === "release_not_required" ? "not_required" : null,
        newDate: plan.kind === "reschedule" ? plan.newDate : null,
        reason: plan.kind === "release_not_required" ? plan.reason : null,
      });
      const binding = { action: "manage_booking", agencyId, saleId, payloadHash, stateVersion };
      const display = { kind: "generic" as const, heading: `Manage ${label(code)} booking`, rows, body: consequence, bodyLabel: "Consequence" };
      const { ref, expiresInS } = await createPersistentApproval(mcp, actor.userId, binding, display, undefined, actor.grantId);
      const url = approvalUrl(ref);
      return out(
        `${consequence}\nNothing is changed yet. Give the user this approval link as a Markdown link labelled "Open for approval" (present the link, not the raw URL); you cannot approve it yourself:${url ? `\n[Open for approval](${url})` : ""}\nThen call manage_booking with the same arguments and this approvalRef. The approval expires in ${Math.round(expiresInS / 60)} minutes.`,
        { approvalRef: ref, approvalUrl: url, requiresUserConfirmation: true, applicable: true, booking: disclosure },
      );
    },
  );

  // ─────────────────────────────── EXECUTE ───────────────────────────────
  server.registerTool(
    "manage_booking",
    {
      title: "Confirm / reschedule / release a survey or lender-valuation booking — approved",
      description:
        "Execute a user-approved survey (PM9) / lender-valuation (PM6) booking action through the canonical booking functions (releaseProvisionalBooking / changeBookingDateCore / markNotRequiredWithCascade), on a bound, single-use, connection-bound approval. The approval consume co-commits with the authoritative mutation in ONE transaction; tenant scope is re-checked at execution; refused if the booking state changed since preview (stale), if replayed, if the payload changed, or if it is not PM6/PM9. Post-commit, whichever client/agent notifications the file's settings trigger are raised and HELD (never sent) outside production; the response reports the observed outcome — it does not itself send or confirm delivery.",
      inputSchema: { ...inputShape, approvalRef: z.string().min(1).describe("From preview_manage_booking (must be user-confirmed)") },
    },
    async (a) => {
      const saleId = String(a.saleRef);
      const code = String(a.milestoneCode);
      const op = String(a.operation);
      const approvalRef = String(a.approvalRef);
      if (!BOOKING_CODES.has(code)) return out(`manage_booking is for PM9 (survey) or PM6 (lender valuation).`, { executed: false });
      const b = await loadBooking(saleId, code);
      if ("error" in b) return out(b.error, { executed: false });
      const plan = planFor(op, code, b, a);
      if ("error" in plan) return out(plan.error, { executed: false });

      const stateVersion = await bookingStateVersion(saleId, code, b);
      const payloadHash = hashPayload({
        operation: op, code,
        eventDate: plan.kind === "confirm" ? plan.eventDate : null,
        keyCollectionRequired: plan.kind === "confirm" ? plan.keyCollectionRequired : null,
        outcome: plan.kind === "confirm" ? plan.outcome : plan.kind === "release_silent" ? "silent" : plan.kind === "release_not_required" ? "not_required" : null,
        newDate: plan.kind === "reschedule" ? plan.newDate : null,
        reason: plan.kind === "release_not_required" ? plan.reason : null,
      });
      const binding = { action: "manage_booking", agencyId, saleId, payloadHash, stateVersion };
      const identity = await mcp.readIdentity(actor.userId);
      const actorName = identity?.name ?? "";
      const corr = randomUUID();
      const base = { ref: approvalRef, expected: binding, idempotencyKey: `manage_booking:${op}:${saleId}:${code}:${approvalRef}`, actorUserId: actor.userId, actorName, grantId: actor.grantId, scope, transactionId: saleId };
      await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_booking", action: "manage_booking", saleId, outcome: "attempted", resultSummary: `${op} ${code}` }).catch(() => {});

      // ACTUAL runtime delivery mode (ADR-021): "live" only on production; staging/suspended force
      // "intercept". State it accurately; never claim the response returns or delivers the messages.
      async function deliveryNote(): Promise<string> {
        const { getMcpDeliveryMode } = await import("@/lib/services/mcp-controls");
        const mode = await getMcpDeliveryMode().catch(() => "intercept" as const);
        return mode === "live"
          ? "sent for delivery under the platform's live delivery setting (successful delivery is confirmed separately, not here)"
          : "intercepted (held, not sent) in this environment";
      }

      try {
        if (plan.kind === "reschedule") {
          const { executeBookingRescheduleWithApproval } = await import("@/lib/services/mcp-booking");
          const res = await executeBookingRescheduleWithApproval({ ...base, completionId: b.completionId ?? "", newDate: plan.newDate });
          await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_booking", action: "manage_booking", saleId, outcome: "completed", resultSummary: "replay" in res ? "idempotent replay" : `rescheduled ${code}` }).catch(() => {});
          if ("replay" in res) return out(`That reschedule was already applied — nothing changed again.`, { executed: false, duplicate: true });
          if (!res.changed) return out(`The ${label(code)} is already on ${plan.newDate} — nothing changed and no email was sent.`, { executed: true, changed: false });
          // Fire the canonical rescheduled diary email post-commit (outsourced + keys-from-branch only; the
          // helper enforces every guard). Not awaited into the response — it is a held/dispatched side-effect.
          const dn = await deliveryNote();
          import("@/lib/services/booking-reminders").then(({ maybeSendBookingDiaryEmail }) =>
            maybeSendBookingDiaryEmail({ transactionId: saleId, code: res.code, eventDate: res.newEventDate, keyCollectionRequired: res.keyCollectionRequired, rescheduled: true }).catch(() => {}),
          ).catch(() => {});
          return out(
            `Rescheduled the ${label(code)} to ${plan.newDate}. No client email is sent for a reschedule; the agency agent's "rescheduled" diary email (outsourced + keys-from-branch files only) was ${dn}. An internal note records the change; the morning-of reminder self-corrects.`,
            { executed: true, operation: "reschedule", code, newDate: plan.newDate },
          );
        }

        if (plan.kind === "release_not_required") {
          const { executeMarkNotRequiredWithApproval } = await import("@/lib/services/mcp-milestone-reverse");
          const res = await executeMarkNotRequiredWithApproval({ ...base, milestoneDefinitionId: b.defId, reason: plan.reason });
          if ("replay" in res) {
            await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_booking", action: "manage_booking", saleId, outcome: "completed", resultSummary: "idempotent replay" }).catch(() => {});
            return out(`That booking was already marked not required — nothing changed again.`, { executed: false, duplicate: true });
          }
          // Clear any lingering provisional hold so the row leaves the "to confirm" tray (mirrors
          // confirmProvisionalBookingAction). Best-effort, post-commit, scoped.
          await mcp.withScope(scope, (tx) => tx.milestoneCompletion.updateMany({ where: { transactionId: saleId, milestoneDefinitionId: b.defId, awaitingBookingConfirmation: true }, data: { awaitingBookingConfirmation: false } })).catch(() => {});
          await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_booking", action: "manage_booking", saleId, outcome: "completed", resultSummary: `not_required ${code}` }).catch(() => {});
          return out(
            `Marked the ${label(code)} not required and cleared the pending-confirmation hold. Its dependent step (for a survey, the survey report) is marked not required too. No client emails were sent; your reason is recorded in the append-only decision history and an internal note.`,
            { executed: true, operation: "release", outcome: "not_required", code },
          );
        }

        // confirm / release(silent) → releaseProvisionalBooking
        const outcome = plan.kind === "confirm" ? plan.outcome : "silent";
        const keyCollectionRequired = plan.kind === "confirm" ? plan.keyCollectionRequired : false;
        const eventDate = plan.kind === "confirm" ? plan.eventDate : null;
        const { executeBookingReleaseWithApproval } = await import("@/lib/services/mcp-booking");
        const res = await executeBookingReleaseWithApproval({ ...base, milestoneDefinitionId: b.defId, outcome, eventDate, keyCollectionRequired });
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_booking", action: "manage_booking", saleId, outcome: "completed", resultSummary: "replay" in res ? "idempotent replay" : `${op} ${code} (${outcome})` }).catch(() => {});
        if ("replay" in res) return out(`That booking confirmation was already applied — nothing changed again.`, { executed: false, duplicate: true });
        const dn = await deliveryNote();
        if (outcome === "silent") {
          return out(`Released the ${label(code)} booking silently: the hold is lifted and the step stands confirmed, with NO client emails — a single internal note records it.`, { executed: true, operation: "release", outcome: "silent", code });
        }
        return out(
          `Confirmed the ${label(code)} booking${outcome === "desktop" ? " as a desktop valuation" : eventDate ? ` for ${eventDate}` : ""}. Whichever buyer/seller confirmation emails, portal update and${keyCollectionRequired ? " outsourced agent diary email" : " (no agent diary — keys not from the branch)"} the file's settings trigger were raised and ${dn}. If the mortgage offer was already recorded or the date has passed, those client emails are suppressed and only an internal note is written — check the file's correspondence for exactly what went out. No authority change is recorded (the booking was logged when the buyer completed the step).`,
          { executed: true, operation: "confirm", outcome, code, eventDate },
        );
      } catch (err) {
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_booking", action: "manage_booking", saleId, outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
        return out(`Not done: ${(err as Error).message}. If the booking changed since you previewed, preview again.`, { executed: false });
      }
    },
  );
}
