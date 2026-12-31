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
import { reviewSearchDate } from "@/lib/services/mcp-search-dates";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpActor } from "@/lib/mcp/audit";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { randomUUID } from "node:crypto";
import { canonicalMilestones } from "@/lib/mcp/repo/canonical-detail";
import type { Prisma } from "@prisma/client";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { getMcpDeliveryMode } from "@/lib/services/mcp-controls";
import { createPersistentApproval, hashPayload, recordPersistentAudit, readPersistentApprovalStatus } from "@/lib/mcp/actions/persistence";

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
  snapshot: string;
  address: string;
  agencyId: string | null;
  offerConfirmed: boolean;
  live: boolean;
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

  // PM6/PM9 and PM11 belong to a buyer. Never pick a previous buyer's
  // provisional appointment or use their mortgage offer to suppress a message.
  async function position(tx: Prisma.TransactionClient, saleId: string, code: string) {
    const sale = await tx.propertyTransaction.findFirst({
      where: scopeOwnershipWhere(scope, saleId),
      select: { activeBuyerRoundId: true, agencyId: true, propertyAddress: true, status: true, serviceType: true, updatedAt: true },
    });
    if (!sale) return null;
    const rows = await tx.milestoneCompletion.findMany({
      where: { transactionId: saleId, buyerRoundId: sale.activeBuyerRoundId, milestoneDefinition: { code: { in: code === "PM6" ? [code, "PM11"] : [code] } } },
      select: { id: true, updatedAt: true, state: true, eventDate: true, keyCollectionRequired: true, awaitingBookingConfirmation: true, milestoneDefinition: { select: { code: true } } },
      orderBy: { id: "asc" },
    });
    const bookings = rows.filter(r => r.milestoneDefinition.code === code);
    if (bookings.length !== 1) return null;
    return { sale, row: bookings[0], offerConfirmed: rows.some(r => r.milestoneDefinition.code === "PM11" && r.state === "complete"),
      snapshot: hashPayload({ sale, rows, day: new Date().toISOString().slice(0, 10) }) };
  }

  // Scoped read of the booking milestone's checklist entry + its completion row.
  async function loadBooking(saleId: string, code: string): Promise<{ error: string; soft?: boolean } | BookingState> {
    const checklist = (await canonicalMilestones(mcp, scope, saleId)) as Checklist | null;
    if (!checklist) return { error: `No sale found for "${saleId}" within your permitted scope.` };
    const entry = [...checklist.vendor, ...checklist.purchaser].find((m) => m.code === code);
    if (!entry) return { error: `${code} is not applicable to this sale.`, soft: true };
    const side: "vendor" | "purchaser" = checklist.vendor.some((m) => m.code === code) ? "vendor" : "purchaser";
    const def = await mcp.withScope(scope, (tx) => tx.milestoneDefinition.findFirst({ where: { code }, select: { id: true } }));
    if (!def) return { error: `Milestone ${code} not found.` };
    const current = await mcp.withScope(scope, tx => position(tx, saleId, code));
    if (!current) return { error: "Couldn't identify one booking for the current buyer.", soft: true };
    const { row, sale, snapshot, offerConfirmed } = current;
    return {
      snapshot, offerConfirmed, address: sale.propertyAddress, agencyId: sale.agencyId,
      live: (await getMcpDeliveryMode().catch(() => "intercept")) === "live",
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
      milestoneConfirmStateVersion(tx, { agencyId: b.agencyId, side: b.side, transactionId: saleId, code, status: b.status }),
    );
    const bk = hashPayload({
      awaiting: b.awaitingBookingConfirmation,
      eventDate: b.eventDate ? b.eventDate.toISOString().slice(0, 10) : null,
      keys: b.keyCollectionRequired,
      state: b.state,
    }).slice(0, 12);
    return svWith(base, [`bk:${bk}`, b.snapshot, b.live ? "live" : "intercept"]);
  }

  function validDay(value: unknown): boolean {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const day = new Date(value);
    return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value;
  }

  const operationArg = {
    operation: z.enum(["confirm", "reschedule", "release", "expect_searches", "clear_searches", "options"]).describe(
      "options = preview only for PM9, list saved firms or current buyer quotes before preview_milestone_confirmation. No change or approval. expect_searches = set the date search results are expected (PM13 only), clear_searches = remove that date (PM13 only), confirm = confirm a buyer-logged provisional booking (releases the held client emails); reschedule = move a confirmed booking's date; release = resolve a provisional booking WITHOUT client emails (silent log, or not_required if it was never a genuine booking)",
    ),
  };
  const inputShape = {
    ...saleRef,
    milestoneCode: z.string().min(1).describe("PM9 (survey), PM6 (lender valuation) or PM13 (expected search results)"),
    ...operationArg,
    eventDate: z.string().optional().describe("confirm: the appointment date (ISO yyyy-mm-dd); omit to keep the date the buyer logged"),
    keyCollectionRequired: z.boolean().optional().describe("confirm (PM6/PM9): true = keys collected from the branch, false = straight to property"),
    desktop: z.boolean().optional().describe("confirm (PM6 only): a lender DESKTOP valuation with no physical visit — clears the date and swaps to desktop wording"),
    newDate: z.string().optional().describe("The new appointment or expected search results date (YYYY-MM-DD). Omit when clearing."),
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
      if (a.eventDate != null && !validDay(a.eventDate)) return { error: "Enter a valid appointment date in YYYY-MM-DD format." };
      if (a.desktop && (a.eventDate || a.keyCollectionRequired)) return { error: "A desktop valuation has no appointment or key collection. Check those details first." };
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
      // A buyer-logged PROVISIONAL booking is already state:complete but still awaiting OUR confirmation
      // (awaitingBookingConfirmation:true). Rescheduling that would move the date while the hold stands —
      // confusing and not what "reschedule" means. Require it be confirmed first (operation "confirm").
      // Preview and execute both go through planFor, so they agree on this distinction.
      if (b.awaitingBookingConfirmation) return { error: `This ${label(code)} was logged by the buyer and is still awaiting your confirmation — confirm it first (operation "confirm"), then reschedule if the date needs to change.` };
      if (!a.newDate) return { error: "Provide the new appointment date (newDate, ISO yyyy-mm-dd)." };
      if (!validDay(a.newDate)) return { error: "Pick a valid new date (ISO yyyy-mm-dd)." };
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
      title: "Preview an appointment change or expected search results date",
      description:
        "Use options with PM9 for firms and quotes. For a new appointment use preview_milestone_confirmation with booking. For PM13 only, use expect_searches with newDate or clear_searches with no date. This changes the portal date and rechecks chase timing without confirming receipt. Approve separately in TSP. Preview a survey (PM9) or lender-valuation (PM6) BOOKING action and, if it is applicable, mint a bound approval the user must confirm (you cannot approve it yourself). Three operations: confirm a buyer-logged provisional booking (releases the held buyer/seller confirmation emails and, for an outsourced file where keys come from the branch, the agent's booking-day diary email); reschedule a confirmed booking's date (moves the appointment, no client email, only the agency agent's rescheduled diary note); or release a provisional booking without client emails (silent log, or not_required when it was never a genuine booking — which also marks any dependent step, e.g. the survey report, not required). The preview states exactly which notifications will be released, held or suppressed (including the PM6 desktop-valuation wording, the PM6 mortgage-offer-already-confirmed suppression, and the past-date suppression) and whether a decision is recorded. If the action does not apply (nothing awaiting confirmation, or an unconfirmed booking you tried to reschedule) NO approval is minted. Nothing changes until approved and manage_booking is called.",
      inputSchema: inputShape,
    },
    async (a) => {
      if (a.operation === "options") {
        const { surveyOptions } = await import("@/lib/services/mcp-direct-booking");
        return surveyOptions({ mcp, scope, actor, baseUrl }, a);
      }
      if (a.operation === "expect_searches" || a.operation === "clear_searches") {
        return reviewSearchDate({ mcp, scope, actor, baseUrl }, a, false);
      }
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
      const rows: Array<{ label: string; value: string }> = [{ label: "Property", value: b.address }, { label: "Booking", value: `${b.title} (${label(code)})` }];

      if (plan.kind === "confirm" || plan.kind === "release_silent") {
        const outcome = plan.kind === "confirm" ? plan.outcome : "silent";
        const effDate = outcome === "desktop" ? null : plan.kind === "confirm" && plan.eventDate ? plan.eventDate : b.eventDate ? b.eventDate.toISOString().slice(0, 10) : null;
        // Suppression guards (match releaseProvisionalBooking exactly) — disclosed precisely.
        const offerConfirmed = b.offerConfirmed;
        const todayIso = new Date().toISOString().slice(0, 10);
        const pastDate = (effDate ?? b.eventDate?.toISOString().slice(0, 10) ?? todayIso) < todayIso;
        const suppressed = outcome === "silent" || offerConfirmed || pastDate || !b.live;
        const suppressReason = outcome === "silent" ? "you chose to log it silently" : offerConfirmed ? "the mortgage offer is already recorded (a valuation email now would contradict it)" : pastDate ? "the appointment date has passed" : null;
        if (!b.live && outcome !== "silent") {
          consequence = `Confirm this ${label(code)}${outcome === "desktop" ? " as a desktop valuation and clear the visit date" : effDate ? " for " + effDate : ""}. The booking will be saved. Delivery is paused so no client, portal or diary notifications will go out.`;
        } else if (plan.kind === "confirm" && outcome === "desktop" && !suppressed) {
          consequence = `Confirm this lender valuation as a DESKTOP valuation (no site visit): the booking's hold is released, the date is cleared, the buyer and seller get the desktop-valuation wording${offerConfirmed ? " — but client emails are suppressed because the mortgage offer is already recorded (an internal note is written instead)" : ""}. No agent diary email (desktop never needs keys).`;
        } else if (suppressed) {
          consequence = `${plan.kind === "confirm" ? "Confirm" : "Release"} this ${label(code)} booking${effDate ? ` for ${effDate}` : ""}: the hold is released and the step stands confirmed, but NO client emails are sent because ${suppressReason}. A single internal note records it. ${outcome === "silent" ? "" : "No agent diary email."}`;
        } else {
          consequence = `Confirm this ${label(code)} booking${effDate ? ` for ${effDate}` : ""}: releases the held buyer and seller confirmation emails (with the date) and a portal update${plan.kind === "confirm" && plan.keyCollectionRequired ? ", and — on an outsourced file where keys come from the branch — the agency agent's booking-day diary email with a calendar invite" : " (no agent diary email: keys are not collected from the branch)"}. The step is already complete; this lifts the \"awaiting confirmation\" hold. No authority change is recorded (the booking was logged when the buyer completed it).`;
        }
        Object.assign(disclosure, { outcome, eventDate: effDate, keyCollectionRequired: plan.kind === "confirm" ? plan.keyCollectionRequired : null, clientEmails: suppressed ? "suppressed" : "released", clientEmailsSuppressedReason: suppressReason, appendsDecision: false });
        rows.push({ label: "Operation", value: plan.kind === "confirm" ? (outcome === "desktop" ? "Confirm (desktop valuation)" : "Confirm provisional booking") : "Release (silent)" });
        if (effDate) rows.push({ label: "Appointment date", value: effDate });
        rows.push({ label: "Client notifications", value: suppressed ? suppressReason ?? "Delivery paused" : "released (buyer + seller)" });
        if (plan.kind === "confirm") rows.push({ label: "Collect keys from the branch", value: plan.keyCollectionRequired ? "Yes" : "No" });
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
      title: "Apply a reviewed appointment change or expected search results date",
      description:
        "For PM13 repeat the approved expect_searches or clear_searches request. Never treat the forecast as confirmation. Execute a user-approved survey (PM9) / lender-valuation (PM6) booking action through the canonical booking functions (releaseProvisionalBooking / changeBookingDateCore / markNotRequiredWithCascade), on a bound, single-use, connection-bound approval. The approval consume co-commits with the authoritative mutation in ONE transaction; tenant scope is re-checked at execution; refused if the booking state changed since preview (stale), if replayed, if the payload changed, or if it is not PM6/PM9. Post-commit, whichever client/agent notifications the file's settings trigger are raised and HELD (never sent) outside production; the response reports the observed outcome — it does not itself send or confirm delivery.",
      inputSchema: { ...inputShape, approvalRef: z.string().min(1).describe("From preview_manage_booking (must be user-confirmed)") },
    },
    async (a) => {
      if (a.operation === "options") return out("Options are read-only. Use preview_manage_booking.", { executed: false });
      if (a.operation === "expect_searches" || a.operation === "clear_searches") {
        return reviewSearchDate({ mcp, scope, actor, baseUrl }, a, true);
      }
      const saleId = String(a.saleRef);
      const code = String(a.milestoneCode);
      const op = String(a.operation);
      const approvalRef = String(a.approvalRef);
      if (!BOOKING_CODES.has(code)) return out(`manage_booking is for PM9 (survey) or PM6 (lender valuation).`, { executed: false });
      // Replay recognition BEFORE the applicability gate: a spent (already-executed) approval for this
      // exact action + sale is a clean duplicate no-op — the first, successful execution already changed
      // the booking state, so re-running would otherwise surface as a confusing "nothing awaiting"
      // refusal. The approval is single-use; a repeated call cannot repeat the mutation or correspondence.
      const prior = await readPersistentApprovalStatus(mcp, actor.userId, String(a.approvalRef)).catch(() => ({ status: "unknown" as const, action: undefined as string | undefined, saleId: undefined as string | undefined }));
      if (prior.status === "executed" && prior.action === "manage_booking" && prior.saleId === saleId) {
        return out(`That booking action was already applied — nothing changed again.`, { executed: false, duplicate: true });
      }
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
      const base = { ref: approvalRef, expected: binding, idempotencyKey: `manage_booking:${op}:${saleId}:${code}:${approvalRef}`, actorUserId: actor.userId, actorName, grantId: actor.grantId, scope, transactionId: saleId,
        completionId: b.completionId!, deliveryLive: b.live,
        assertCurrent: async (tx: Prisma.TransactionClient, id: string) => {
          const fresh = await position(tx, saleId, code);
          if (fresh?.snapshot !== b.snapshot || fresh.row.id !== id) throw new Error("The booking changed. Request a new preview.");
        },
      };
      await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_booking", action: "manage_booking", saleId, outcome: "attempted", resultSummary: `${op} ${code}` }).catch(() => {});

      // Booking confirmation/reschedule comms are the FILE's own emails (releaseProvisionalBooking's held
      // buyer/seller confirmations, the agent diary) — NOT MCP_-tagged, so they are not held by the ADR-021
      // MCP delivery boundary; their delivery follows the file's settings and this environment's email
      // configuration (sandboxed outside production). State that honestly; never claim MCP interception or
      // confirmed delivery for them. The agent diary is dispatched through getMcpDeliveryMode only in live.
      const deliveryFollowsFile = "their delivery follows the file's settings and this environment's email configuration (not delivered outside production); this response does not confirm delivery";

      try {
        if (plan.kind === "reschedule") {
          const { executeBookingRescheduleWithApproval } = await import("@/lib/services/mcp-booking");
          const res = await executeBookingRescheduleWithApproval({ ...base, completionId: b.completionId ?? "", newDate: plan.newDate });
          await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_booking", action: "manage_booking", saleId, outcome: "completed", resultSummary: "replay" in res ? "idempotent replay" : `rescheduled ${code}` }).catch(() => {});
          if ("replay" in res) return out(`That reschedule was already applied — nothing changed again.`, { executed: false, duplicate: true });
          if (!res.changed) return out(`The ${label(code)} is already on ${plan.newDate} — nothing changed and no email was sent.`, { executed: true, changed: false });
          // F2: the rescheduled diary email is the ONLY comm the tool itself dispatches. Run it RELIABLY
          // (awaited, not fire-and-forget) and gated on the ADR-021 MCP delivery mode, then report the
          // OBSERVED outcome — never a blanket "held/sent" the result doesn't support. In intercept mode
          // (default / non-production) it is NOT dispatched; in live mode it is sent and we report what
          // maybeSendBookingDiaryEmail actually did (it enforces outsourced + keys-from-branch + opt-in).
          const deliveryMode = b.live ? await getMcpDeliveryMode().catch(() => "intercept" as const) : "intercept";
          let diaryNote: string;
          let diaryOutcome: "sent" | "not_applicable" | "held";
          if (deliveryMode === "live") {
            const { maybeSendBookingDiaryEmail } = await import("@/lib/services/booking-reminders");
            const sent = await maybeSendBookingDiaryEmail({ transactionId: saleId, code: res.code, eventDate: res.newEventDate, keyCollectionRequired: res.keyCollectionRequired, rescheduled: true }).catch(() => false);
            diaryOutcome = sent ? "sent" : "not_applicable";
            diaryNote = sent
              ? "the agency agent's rescheduled diary email was sent for delivery (successful delivery is confirmed separately, not here)"
              : "no agent diary email applies to this file (it is sent only for an outsourced file where keys come from the branch and the agent has it enabled)";
          } else {
            diaryOutcome = "held";
            diaryNote = "the agency agent's rescheduled diary email was not dispatched in this environment (MCP delivery is intercepted); it would be sent once delivery is live";
          }
          return out(
            `Rescheduled the ${label(code)} to ${plan.newDate}. No client email is sent for a reschedule; ${diaryNote}. An internal note records the change; the morning-of reminder self-corrects.`,
            { executed: true, operation: "reschedule", code, newDate: plan.newDate, diaryOutcome },
          );
        }

        if (plan.kind === "release_not_required") {
          // F3: the not-required mutation + its append-only decision + the approval consume AND the
          // provisional hold-clear all co-commit in ONE transaction (no separate best-effort update).
          const { executeBookingNotRequiredWithApproval } = await import("@/lib/services/mcp-booking");
          const res = await executeBookingNotRequiredWithApproval({ ...base, milestoneDefinitionId: b.defId, reason: plan.reason });
          await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_booking", action: "manage_booking", saleId, outcome: "completed", resultSummary: "replay" in res ? "idempotent replay" : `not_required ${code}` }).catch(() => {});
          if ("replay" in res) return out(`That booking was already marked not required — nothing changed again.`, { executed: false, duplicate: true });
          return out(
            `Marked the ${label(code)} not required and cleared the pending-confirmation hold (atomically). Its dependent step (for a survey, the survey report) is marked not required too. No client emails were sent; your reason is recorded in the append-only decision history and an internal note.`,
            { executed: true, operation: "release", outcome: "not_required", code },
          );
        }

        // confirm / release(silent) → releaseProvisionalBooking (its comms are the file's own, dispatched
        // inside the canonical function — reported honestly, not claimed as MCP-held or delivered).
        const outcome = plan.kind === "confirm" ? plan.outcome : "silent";
        const keyCollectionRequired = plan.kind === "confirm" ? plan.keyCollectionRequired : false;
        const eventDate = plan.kind === "confirm" ? plan.eventDate : null;
        const { executeBookingReleaseWithApproval } = await import("@/lib/services/mcp-booking");
        const res = await executeBookingReleaseWithApproval({ ...base, milestoneDefinitionId: b.defId, outcome, eventDate, keyCollectionRequired });
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_booking", action: "manage_booking", saleId, outcome: "completed", resultSummary: "replay" in res ? "idempotent replay" : `${op} ${code} (${outcome})` }).catch(() => {});
        if ("replay" in res) return out(`That booking confirmation was already applied — nothing changed again.`, { executed: false, duplicate: true });
        if (outcome === "silent") {
          return out(`Released the ${label(code)} booking silently: the hold is lifted and the step stands confirmed, with NO client emails — a single internal note records it.`, { executed: true, operation: "release", outcome: "silent", code });
        }
        if (!b.live) return out(`Confirmed the ${label(code)}. Delivery is paused. No notifications were sent.`, { executed: true, operation: "confirm", outcome, code, notifications: "held" });
        return out(
          `Confirmed the ${label(code)} booking${outcome === "desktop" ? " as a desktop valuation" : eventDate ? ` for ${eventDate}` : ""}. The buyer/seller confirmation emails and portal update that were held at provisional-log time are now released into the file's normal delivery path${keyCollectionRequired ? ", along with the outsourced agent's booking-day diary email" : " (no agent diary — keys not collected from the branch)"}; ${deliveryFollowsFile}. If the mortgage offer was already recorded or the date has passed, those client emails are suppressed and only an internal note is written — check the file's correspondence for exactly what was raised. No authority change is recorded (the booking was logged when the buyer completed the step).`,
          { executed: true, operation: "confirm", outcome, code, eventDate },
        );
      } catch (err) {
        await recordPersistentAudit(mcp, { correlationId: corr, actorUserId: actor.userId, agencyId, tool: "manage_booking", action: "manage_booking", saleId, outcome: "failed", resultSummary: (err as Error).message }).catch(() => {});
        return out(`Not done: ${(err as Error).message}. If the booking changed since you previewed, preview again.`, { executed: false });
      }
    },
  );
}
