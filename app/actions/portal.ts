"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/session";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { canAgentAccessFile } from "@/lib/security/agent-file-access";
import { portalCompleteMilestone, portalMarkNotRequired, portalUnmarkNotRequired, PORTAL_AGENT_ONLY_ERROR, PORTAL_DATE_REQUIRED_ERROR } from "@/lib/services/portal";
import { sendClientPortalMessage, sendProgressorPortalReply } from "@/lib/services/portal-messages";
import { prisma } from "@/lib/prisma";
import { recordPortalEvent } from "@/lib/services/portal-events";
import type { EventType } from "@prisma/client";
import { getMilestoneCopy } from "@/lib/portal-copy";
import { notifyPortalExpectedDateSet, notifyPortalChaseNote } from "@/lib/services/notifications";
import { setUkChaseTime } from "@/lib/services/reminders";
import { toUKDateStr } from "@/lib/utils";
import { forRound, milestoneScopeWhere } from "@/lib/services/milestone-scope";
import { getSurveyBookingOptionsForTx, applySurveyBooking, type SurveyBookingOption, type SurveyBookingChoice } from "@/lib/services/survey-booking";
import { assertLivePortalRound } from "@/lib/portal/round-guard";
import { recordFeatureUse } from "@/lib/command/feature-usage-write";
import { isAgentPortalView } from "@/lib/portal/preview";
import { confirmCheckpoint } from "@/lib/services/checkpoints";

// Discriminated result so the portal UI can render the B1 hard-block
// gracefully instead of treating it as a server error.
export type PortalConfirmResult =
  | { ok: true }
  | { ok: false; reason: "agent_only" }
  | { ok: false; reason: "date_required" };

export async function portalConfirmMilestoneAction(input: {
  token: string;
  milestoneDefinitionId: string;
  eventDate?: string | null;
  // Where the confirm came from, for background attribution: "chase" when the
  // client arrived via a chase-email link (the respond page), "app" for the
  // in-portal progress / next-step surfaces. Defaults to "app" — only the
  // respond-page wrapper passes "chase". Recorded on the confirm Event so we can
  // report the split going forward.
  source?: "app" | "chase";
  // Onward-mirror only: when this list is the neighbour file's steps nested inside
  // another portal (the "Your onward" tab), `token` is the neighbour's token, so
  // revalidating it won't refresh the page the client is actually on. This is that
  // page's token — revalidated too, so the confirmed tick sticks instead of
  // reverting to the source page's stale render.
  mirrorSourceToken?: string;
}): Promise<PortalConfirmResult> {
  // Read-only window backstop: a write arriving from an agent session is never
  // the client — refuse it so viewing can't confirm a step. The client UI
  // already skips the call; this covers any path that slips through.
  if (await isAgentPortalView()) return { ok: true };
  try {
    await portalCompleteMilestone(input);
  } catch (err) {
    // B1 hard-block: surface the agent-only refusal as a structured result
    // so the bottom-sheet renders the explanatory copy instead of a generic
    // 500. Any other error rethrows (the UI still falls back to its generic
    // error path for genuine failures — invalid token, prereq guard, etc.).
    if (err instanceof Error && err.message === PORTAL_AGENT_ONLY_ERROR) {
      return { ok: false, reason: "agent_only" };
    }
    // Provisional booking confirmed with no date — surface it so the UI can
    // ask for the date inline rather than showing a generic error.
    if (err instanceof Error && err.message === PORTAL_DATE_REQUIRED_ERROR) {
      return { ok: false, reason: "date_required" };
    }
    throw err;
  }

  // Portal Engagement v2 (Phase 1): a client confirmed a step via their portal.
  // Single emit point for every confirm path (recap, next-step card, progress
  // list), so return->action can be measured. Best-effort.
  try {
    const c = await prisma.contact.findFirst({
      where: { portalToken: input.token, portalEligible: true },
      select: { id: true },
    });
    if (c) await recordPortalEvent("portal_action_confirmed", c.id, { milestoneDefinitionId: input.milestoneDefinitionId, source: input.source ?? "app" });
  } catch {
    /* telemetry is best-effort */
  }

  revalidatePath(`/portal/${input.token}`, "page");
  revalidatePath(`/portal/${input.token}/progress`, "page");
  revalidatePath(`/portal/${input.token}/updates`, "page");
  // Refresh the page the client is actually on when this is a nested onward mirror.
  if (input.mirrorSourceToken && input.mirrorSourceToken !== input.token) {
    revalidatePath(`/portal/${input.mirrorSourceToken}/progress`, "page");
  }

  return { ok: true };
}

// A client confirms a checkpoint ("Things to confirm") from their portal. Token
// is the auth: it resolves to the contact, whose roleType picks the party. The
// checkpoint must live on their file and be shown to their side. Mirrors the
// milestone-confirm path (critique #21 + #23).
export async function portalConfirmCheckpointAction(input: {
  token: string;
  checkpointId: string;
  eventDate?: string | null;
}): Promise<{ ok: boolean }> {
  // Read-only agent window never writes.
  if (await isAgentPortalView()) return { ok: true };

  const contact = await prisma.contact.findUnique({
    where: { portalToken: input.token },
    select: { id: true, name: true, roleType: true, propertyTransactionId: true },
  });
  if (!contact || (contact.roleType !== "vendor" && contact.roleType !== "purchaser")) return { ok: false };

  try {
    await assertLivePortalRound(input.token);
  } catch {
    return { ok: false };
  }

  const side = contact.roleType; // "vendor" | "purchaser"
  const cp = await prisma.checkpoint.findFirst({
    where: { id: input.checkpointId, transactionId: contact.propertyTransactionId, archivedAt: null },
    select: { id: true, showTo: true },
  });
  if (!cp) return { ok: false };
  if (cp.showTo !== "both" && cp.showTo !== side) return { ok: false };

  await confirmCheckpoint({
    checkpointId: cp.id,
    party: side,
    by: { kind: "contact", id: contact.id, name: contact.name },
    eventDate: input.eventDate ?? null,
  });

  revalidatePath(`/portal/${input.token}`, "page");
  revalidatePath(`/portal/${input.token}/progress`, "page");
  return { ok: true };
}

// The client's OTHER files with this agency — matched by their email across the
// agency's live files. Powers the portal property switcher: a client on 2+ of
// your files (buying onward, selling + buying, buying two, selling two…) can hop
// between them. Email is the only reliable "same person" key; a contact with no
// email can't be matched, and files with a different agency never appear (we
// don't hold their portal). (critique 2026-09-30)
export type LinkedProperty = {
  token: string;
  line1: string;      // first line of the address (bigger)
  rest: string;       // town + postcode (subtext)
  photoUrl: string | null;
  role: "sale" | "purchase";
};

export async function getMyLinkedPropertiesAction(token: string): Promise<LinkedProperty[]> {
  const me = await prisma.contact.findUnique({
    where: { portalToken: token },
    select: { email: true, propertyTransactionId: true, transaction: { select: { agencyId: true } } },
  });
  if (!me?.email || !me.transaction?.agencyId) return [];

  const others = await prisma.contact.findMany({
    where: {
      email: { equals: me.email, mode: "insensitive" },
      portalEligible: true,
      portalToken: { not: null },
      roleType: { in: ["vendor", "purchaser"] },
      propertyTransactionId: { not: me.propertyTransactionId },
      transaction: { agencyId: me.transaction.agencyId, status: { not: "withdrawn" } },
    },
    select: {
      portalToken: true,
      roleType: true,
      transaction: { select: { id: true, propertyAddress: true, photoStoragePath: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  // Dedup by transaction (the same person could be >1 contact on a file).
  const seen = new Set<string>();
  const rows = others.filter((o) => {
    if (!o.portalToken || !o.transaction || seen.has(o.transaction.id)) return false;
    seen.add(o.transaction.id);
    return true;
  });
  if (rows.length === 0) return [];

  const { getSignedUrlMap } = await import("@/lib/supabase-storage");
  const photoMap = await getSignedUrlMap(rows.map((r) => r.transaction!.photoStoragePath), 3600).catch(() => new Map<string, string>());

  return rows.map((r) => {
    const addr = r.transaction!.propertyAddress ?? "";
    const parts = addr.split(",").map((s) => s.trim()).filter(Boolean);
    const path = r.transaction!.photoStoragePath;
    return {
      token: r.portalToken!,
      line1: parts[0] ?? addr,
      rest: parts.slice(1).join(", "),
      photoUrl: path ? photoMap.get(path) ?? null : null,
      role: (r.roleType === "vendor" ? "sale" : "purchase") as "sale" | "purchase",
    };
  });
}

// Portal Engagement v2 (Phase 1): the client tapped an item (or the footer) in
// the "Since you were last here" recap. Fire-and-forget from the client; used
// to measure whether the recap drives engagement. Best-effort, no revalidate.
export async function portalTrackRecapClickAction(token: string): Promise<void> {
  try {
    const c = await prisma.contact.findFirst({
      where: { portalToken: token, portalEligible: true },
      select: { id: true },
    });
    if (c) await recordPortalEvent("portal_recap_item_clicked", c.id);
  } catch {
    /* telemetry is best-effort */
  }
}

// Portal Engagement v2 (Phase 2): install / notification prompt funnel, fired
// from PortalOnboardingToasts. Maps a small client-side kind to its EventType so
// the client never passes a raw enum. `variant` records which ask it was (A1/A2/
// A3 for install, B1/B2 for notifications). Best-effort.
type OnboardingTrackKind =
  | "install_prompt_shown"
  | "install_completed"
  | "install_dismissed"
  | "notif_prompt_shown"
  | "notif_enabled"
  | "notif_dismissed";

const ONBOARDING_EVENT: Record<OnboardingTrackKind, EventType> = {
  install_prompt_shown: "portal_install_prompt_shown",
  install_completed:    "portal_install_completed",
  install_dismissed:    "portal_install_dismissed",
  notif_prompt_shown:   "portal_notif_prompt_shown",
  notif_enabled:        "portal_notif_enabled",
  notif_dismissed:      "portal_notif_dismissed",
};

export async function portalTrackOnboardingAction(
  token: string,
  kind: OnboardingTrackKind | "install_interested",
  variant?: string,
): Promise<void> {
  try {
    if (await isAgentPortalView()) return;
    if (kind === "install_interested") {
      const owner = await prisma.contact.findFirst({
        where: { portalToken: token, portalEligible: true },
        select: { id: true, propertyTransactionId: true, transaction: { select: { agencyId: true } } },
      });
      if (owner) await recordFeatureUse({feature:"portal_install_interest",surface:"portal",actorType:"client",
        actorId:owner.id,transactionId:owner.propertyTransactionId,agencyId:owner.transaction.agencyId});
      return;
    }
    if (!Object.hasOwn(ONBOARDING_EVENT, kind)) return;
    const type = ONBOARDING_EVENT[kind];
    const c = await prisma.contact.findFirst({
      where: { portalToken: token, portalEligible: true },
      select: { id: true },
    });
    if (c) await recordPortalEvent(type, c.id, variant ? { variant } : {});
  } catch {
    /* telemetry is best-effort */
  }
}

// Portal Engagement v2 (item B): the "something you can do" task-prompt funnel,
// fired from PortalTaskPrompt. `prompt` records which one it was (e.g.
// "information"), so later prompts can be told apart. Best-effort.
type TaskPromptTrackKind = "shown" | "clicked" | "dismissed";

const TASK_PROMPT_EVENT: Record<TaskPromptTrackKind, EventType> = {
  shown:     "portal_task_prompt_shown",
  clicked:   "portal_task_prompt_clicked",
  dismissed: "portal_task_prompt_dismissed",
};

export async function portalTrackTaskPromptAction(
  token: string,
  kind: TaskPromptTrackKind,
  prompt: string,
): Promise<void> {
  try {
    const type = TASK_PROMPT_EVENT[kind];
    if (!type) return;
    const c = await prisma.contact.findFirst({
      where: { portalToken: token, portalEligible: true },
      select: { id: true },
    });
    if (c) await recordPortalEvent(type, c.id, { prompt });
  } catch {
    /* telemetry is best-effort */
  }
}

export async function portalMarkNotRequiredAction(input: {
  token: string;
  milestoneDefinitionId: string;
  // See portalConfirmMilestoneAction — the onward-mirror source page's token.
  mirrorSourceToken?: string;
}) {
  if (await isAgentPortalView()) return;
  await portalMarkNotRequired(input);

  revalidatePath(`/portal/${input.token}`, "page");
  revalidatePath(`/portal/${input.token}/progress`, "page");
  revalidatePath(`/portal/${input.token}/updates`, "page");
  if (input.mirrorSourceToken && input.mirrorSourceToken !== input.token) {
    revalidatePath(`/portal/${input.mirrorSourceToken}/progress`, "page");
  }
}

// Undo a "not required" (e.g. the client changed their mind about skipping the
// survey). Puts the steps back on their progress.
export async function portalMarkRequiredAction(input: {
  token: string;
  milestoneDefinitionId: string;
}) {
  if (await isAgentPortalView()) return;
  await portalUnmarkNotRequired(input);

  revalidatePath(`/portal/${input.token}`, "page");
  revalidatePath(`/portal/${input.token}/progress`, "page");
  revalidatePath(`/portal/${input.token}/updates`, "page");
}

// Survey-booking picker for the buyer's own confirm flow. Token-scoped: the
// contact is resolved from their portal token. Shares the status rules with the
// agent path via lib/services/survey-booking.ts.
export async function getPortalSurveyBookingOptions(token: string): Promise<SurveyBookingOption[]> {
  const contact = await prisma.contact.findFirst({
    where: { portalToken: token },
    select: { propertyTransactionId: true },
  });
  if (!contact) return [];
  return getSurveyBookingOptionsForTx(contact.propertyTransactionId);
}

export async function recordPortalSurveyBookingAction(input: {
  token: string;
  choice: SurveyBookingChoice;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (await isAgentPortalView()) return { ok: true };
  // Dead-round guard (P1-4): a superseded buyer can't book against the live round.
  try {
    await assertLivePortalRound(input.token);
  } catch {
    return { ok: false, error: "That link isn't valid." };
  }

  const contact = await prisma.contact.findFirst({
    where: { portalToken: input.token },
    select: { propertyTransactionId: true },
  });
  if (!contact) return { ok: false, error: "That link isn't valid." };

  const result = await applySurveyBooking(contact.propertyTransactionId, input.choice, null);
  if (result.ok) {
    revalidatePath(`/portal/${input.token}`, "page");
    revalidatePath("/command/money");
  }
  return result;
}

export async function portalSendMessageAction(input: {
  token: string;
  content: string;
}) {
  if (await isAgentPortalView()) return;
  if (!input.content.trim()) throw new Error("Message cannot be empty");
  await sendClientPortalMessage(input.token, input.content.trim());
  revalidatePath(`/portal/${input.token}/updates`, "page");
}

export async function replyPortalMessageAction(input: {
  transactionId: string;
  contactId: string;
  content: string;
}) {
  const session = await requireSession();
  if (!input.content.trim()) throw new Error("Reply cannot be empty");
  const scope = getAccessScope(session);

  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: { id: true, assignedUserId: true, agentUserId: true },
  });
  if (!tx || !await canAgentAccessFile(session, tx)) throw new Error("Transaction not found");

  await sendProgressorPortalReply(
    input.transactionId,
    input.contactId,
    input.content.trim(),
    session.user.id,
    session.user.name ?? "Your team"
  );

  revalidatePath(`/transactions/${input.transactionId}`, "page");
}

// ─── B5 of the client-chase arc — respond-page actions ──────────────────────
//
// Three actions a client can take on /portal/{token}/respond. Each one
// resolves the contact via the existing token lookup, validates the
// milestone belongs to the contact's side (mirror of the portalCompleteMilestone
// guard), then writes the appropriate state. ENGAGEMENT TRACKING is the
// common thread: every action bumps ClientChaseState.lastEngagedAt so the
// 14-day silence window restarts.
//
// COPY STATUS: any user-facing strings in here are DRAFT pending the
// pre-B7 copy batch. The action signatures + state writes are final.

// 1. Confirm — full A1 unified cascade (via existing portalConfirmMilestoneAction),
//    then mark ClientChaseState row as "completed" so B7's cron stops chasing.
//    Inherits the B1 hard-block protection on the six bilateral codes.
export async function portalConfirmFromRespondAction(input: {
  token: string;
  milestoneCode: string;
  milestoneDefinitionId: string;
  eventDate?: string | null;
}) {
  if (await isAgentPortalView()) return { ok: true } as PortalConfirmResult;
  const result = await portalConfirmMilestoneAction({
    token: input.token,
    milestoneDefinitionId: input.milestoneDefinitionId,
    eventDate: input.eventDate,
    source: "chase", // arrived via the chase-email link (the respond page)
  });

  if (result.ok) {
    const contact = await prisma.contact.findUnique({
      where: { portalToken: input.token },
      select: { id: true, propertyTransactionId: true },
    });
    if (contact) {
      await prisma.clientChaseState.updateMany({
        where: {
          transactionId: contact.propertyTransactionId,
          contactId: contact.id,
          milestoneCode: input.milestoneCode,
          status: "active",
        },
        // 2026-07-13 (Chunk 6f/7): plain-English reason so the chase-
        // history panel reads WYSIWYG.
        data: { status: "completed", statusReason: "Client confirmed via the portal" },
      });
    }
  }

  revalidatePath(`/portal/${input.token}/respond`, "page");
  return result;
}

// 2. Set expected date — writes MilestoneCompletion.expectedDate (B2) but
//    leaves state="available" (the milestone is NOT marked complete). The
//    client's "I think it'll happen on X" is recorded as speculation; the
//    chase continues, but the silence window resets.
export async function portalSetExpectedDateAction(input: {
  token: string;
  milestoneCode: string;
  milestoneDefinitionId: string;
  expectedDate: string;
}) {
  if (await isAgentPortalView()) return;
  if (!input.expectedDate) throw new Error("Date required");
  // Dead-round guard (P1-4): a superseded buyer can't set dates / snooze chases
  // on the live round.
  await assertLivePortalRound(input.token);

  const contact = await prisma.contact.findUnique({
    where: { portalToken: input.token },
    select: { id: true, name: true, propertyTransactionId: true, roleType: true },
  });
  if (!contact) throw new Error("Invalid token");

  // Side-match guard (mirrors portalCompleteMilestone)
  const side = contact.roleType === "vendor" ? "vendor" : "purchaser";
  const def = await prisma.milestoneDefinition.findFirst({
    where: { id: input.milestoneDefinitionId, side },
    select: { id: true },
  });
  if (!def) throw new Error("Milestone not found");

  // upsert so the row exists even on the first contact-initiated date.
  // Compound upsert key dropped in Phase 1 commit 1; wrap find→
  // (update|create) in $transaction so the partial unique index catches
  // any concurrent-create race.
  //
  // Phase 1 commit 4e — round-scope the find via forRound(active, tx).
  // The contact-buyerRound-scoped variant is commit 5's portal scoping;
  // for 4e the active-round scope is sufficient to disambiguate the row
  // on pre-relist single-round files. Side-aware stamp on the create
  // branch so a new purchaser-side row gets stamped correctly.
  await prisma.$transaction(async (ptx) => {
    const portalTxRow = await ptx.propertyTransaction.findUnique({
      where: { id: contact.propertyTransactionId },
      select: { activeBuyerRoundId: true },
    });
    const portalRoundId = portalTxRow?.activeBuyerRoundId ?? null;
    const portalScope = forRound(portalRoundId, contact.propertyTransactionId);
    const existing = await ptx.milestoneCompletion.findFirst({
      where: {
        transactionId: contact.propertyTransactionId,
        milestoneDefinitionId: def.id,
        ...milestoneScopeWhere(portalScope),
      },
      select: { id: true },
    });
    if (existing) {
      await ptx.milestoneCompletion.update({
        where: { id: existing.id },
        data: { expectedDate: new Date(input.expectedDate) },
      });
      return;
    }
    await ptx.milestoneCompletion.create({
      data: {
        transactionId: contact.propertyTransactionId,
        milestoneDefinitionId: def.id,
        state: "available",
        expectedDate: new Date(input.expectedDate),
        buyerRoundId: side === "purchaser" ? portalRoundId : null,
      },
    });
  });

  // Engagement tracking — silence clock resets
  await prisma.clientChaseState.updateMany({
    where: {
      transactionId: contact.propertyTransactionId,
      contactId: contact.id,
      milestoneCode: input.milestoneCode,
      status: "active",
    },
    data: { lastEngagedAt: new Date() },
  });

  // Snooze the agent reminder until the morning of the date the client gave
  // us. The auto-chase cron's snooze-suppression filter
  // (lib/services/client-chase-cron.ts ~line 255) honours
  // ReminderLog.snoozedUntil, so this single write pauses BOTH the agent's
  // work-queue row AND the automated client chase email until that day.
  //
  // Guard: if the client typed today or a past date they're effectively
  // saying "this should already be done", so we leave the chase running —
  // they need the next-cycle nudge to actually confirm it.
  //
  // We resolve the reminder via ReminderRule.targetMilestoneCode so the
  // snooze attaches to the right rule even if a milestone has multiple
  // reminders (defensive — no production rules do today, but the schema
  // permits it).
  //
  // Critique #23: rules that re-anchor on expectedDate (useExpectedDate, e.g.
  // PM13 searches) no longer need this snooze — writing the expectedDate above
  // already re-times the chase to that date in both engines. So the snooze is
  // scoped to non-re-anchored rules only (useExpectedDate: false); one clean
  // mechanism each, no double-handling.
  const todayUKStr = toUKDateStr(new Date());
  const expectedUKStr = toUKDateStr(new Date(input.expectedDate));
  if (expectedUKStr > todayUKStr) {
    const snoozeUntil = setUkChaseTime(new Date(input.expectedDate));
    await prisma.reminderLog.updateMany({
      where: {
        transactionId: contact.propertyTransactionId,
        status: "active",
        reminderRule: { targetMilestoneCode: input.milestoneCode, useExpectedDate: false },
      },
      data: { snoozedUntil: snoozeUntil },
    });
  }

  // Agent/SP-visibility cascade (Phase 1.2 of the portal-action-notifications
  // arc). Without these writes, a client picking a date is silent to the
  // file owner — they never learn the client provided an estimate. We add:
  //   - an OutboundMessage internal_note so the activity feed shows it
  //   - a Notification row so the bell rings
  // Fire-and-forget (.catch swallow) so a notification failure doesn't
  // break the primary write.
  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: contact.propertyTransactionId },
    select: { agentUserId: true, assignedUserId: true },
  });
  const targetUserId = tx?.assignedUserId ?? tx?.agentUserId;
  if (targetUserId) {
    const milestoneLabel = getMilestoneCopy(input.milestoneCode).label;
    const dateFormatted = new Date(input.expectedDate).toLocaleDateString("en-GB", {
      day: "numeric", month: "long", year: "numeric",
    });
    // Include "via the client portal" so the AgentBell content-filter counts
    // this as a portal-originated event (same signal the milestone-confirm
    // path uses — see lib/services/portal.ts:467).
    const content = `${contact.name} told us via the client portal they're expecting "${milestoneLabel}" around ${dateFormatted}`;

    prisma.outboundMessage.create({
      data: {
        transactionId: contact.propertyTransactionId,
        type: "internal_note",
        contactIds: [contact.id],
        content,
        createdById: targetUserId,
      },
    }).catch(() => {});

    notifyPortalExpectedDateSet({
      userId: targetUserId,
      transactionId: contact.propertyTransactionId,
      contactName: contact.name,
      contactRole: contact.roleType,
      milestoneLabel,
      milestoneCode: input.milestoneCode,
      expectedDate: new Date(input.expectedDate),
    }).catch(() => {});
  }

  revalidatePath(`/portal/${input.token}/respond`, "page");
}

// 3. Leave a note — creates a PortalMessage tied to the agent, prefixed with
//    the milestone context so the agent timeline shows what the note is
//    about. Engagement tracking same as above.
export async function portalLeaveChaseNoteAction(input: {
  token: string;
  milestoneCode: string;
  note: string;
}) {
  if (await isAgentPortalView()) return;
  const trimmed = input.note.trim();
  if (!trimmed) throw new Error("Note cannot be empty");
  // Dead-round guard (P1-4): a superseded buyer can't leave chase notes on the
  // live round.
  await assertLivePortalRound(input.token);

  const contact = await prisma.contact.findUnique({
    where: { portalToken: input.token },
    select: { id: true, name: true, roleType: true, propertyTransactionId: true },
  });
  if (!contact) throw new Error("Invalid token");

  const label = getMilestoneCopy(input.milestoneCode).label;
  await sendClientPortalMessage(input.token, `[About: ${label}] ${trimmed}`);

  await prisma.clientChaseState.updateMany({
    where: {
      transactionId: contact.propertyTransactionId,
      contactId: contact.id,
      milestoneCode: input.milestoneCode,
      status: "active",
    },
    data: { lastEngagedAt: new Date() },
  });

  // Agent/SP-visibility cascade (Phase 1.3). The note already lands in the
  // PortalMessage table (via sendClientPortalMessage above) and triggers a
  // web push. But the messages view is siloed from the main activity feed,
  // and there's no bell entry, so it's easy to miss. Cross-write to
  // OutboundMessage (activity feed) + Notification (bell) so the agent has
  // multiple chances to see the note. Fire-and-forget — failure here must
  // not break the note's primary save.
  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: contact.propertyTransactionId },
    select: { agentUserId: true, assignedUserId: true },
  });
  const targetUserId = tx?.assignedUserId ?? tx?.agentUserId;
  if (targetUserId) {
    const notePreview = trimmed.length > 80 ? trimmed.slice(0, 80) + "…" : trimmed;
    // Include "via the client portal" so the AgentBell content-filter counts
    // this as a portal-originated event.
    const content = `${contact.name} left a note via the client portal about "${label}": "${trimmed}"`;

    prisma.outboundMessage.create({
      data: {
        transactionId: contact.propertyTransactionId,
        type: "internal_note",
        contactIds: [contact.id],
        content,
        createdById: targetUserId,
      },
    }).catch(() => {});

    notifyPortalChaseNote({
      userId: targetUserId,
      transactionId: contact.propertyTransactionId,
      contactName: contact.name,
      contactRole: contact.roleType,
      milestoneLabel: label,
      milestoneCode: input.milestoneCode,
      notePreview,
    }).catch(() => {});
  }

  revalidatePath(`/portal/${input.token}/respond`, "page");
}

// Save the buyer's own cost figures from the portal "Your costs" card (deposit
// paid + mortgage advance, in whole pounds). Token-authed, purchasers only.
export async function portalSaveCostsAction(input: {
  token: string;
  depositGBP: number | null;
  mortgageGBP: number | null;
  otherFundsGBP?: number | null;
  firstTimeBuyer?: boolean;
  // null = the buyer hasn't confirmed their stamp-duty situation yet.
  additionalProperty?: boolean | null;
  completionFundsSent?: boolean;
}): Promise<{ ok: boolean }> {
  if (await isAgentPortalView()) return { ok: true };
  // Dead-round guard (P1-4): a superseded buyer can't overwrite the live buyer's
  // financial figures on the file.
  try {
    await assertLivePortalRound(input.token);
  } catch {
    return { ok: false };
  }

  const contact = await prisma.contact.findUnique({
    where: { portalToken: input.token },
    select: { propertyTransactionId: true, roleType: true },
  });
  if (!contact || contact.roleType !== "purchaser") return { ok: false };

  const toPence = (v: number | null | undefined) =>
    v != null && Number.isFinite(v) && v >= 0 ? Math.round(v * 100) : null;

  await prisma.propertyTransaction.update({
    where: { id: contact.propertyTransactionId },
    data: {
      clientDepositGBP: toPence(input.depositGBP),
      clientMortgageGBP: toPence(input.mortgageGBP),
      clientOtherFundsSentGBP: toPence(input.otherFundsGBP),
      clientFirstTimeBuyer: input.firstTimeBuyer ?? false,
      clientAdditionalProperty: input.additionalProperty ?? null,
      clientCompletionFundsSent: input.completionFundsSent ?? false,
    },
  });

  revalidatePath(`/portal/${input.token}`, "page");
  return { ok: true };
}

// ── Information tab (Batch 3) ──────────────────────────────────────────────
export async function getMyMoveInfoAction(token: string) {
  const { getClientMoveInfo } = await import("@/lib/services/portal-info");
  return getClientMoveInfo(token);
}

// Auto-save a patch of the client's own-side move information. Only provided
// keys are written; date fields arrive as YYYY-MM-DD strings.
export async function portalSaveMoveInfoAction(input: {
  token: string;
  patch: Partial<import("@/lib/services/portal-info").MoveInfo>;
}): Promise<{ ok: boolean }> {
  if (await isAgentPortalView()) return { ok: true };
  // Dead-round guard (P1-4): a superseded buyer can't overwrite the live buyer's
  // move information.
  try {
    await assertLivePortalRound(input.token);
  } catch {
    return { ok: false };
  }

  const contact = await prisma.contact.findUnique({
    where: { portalToken: input.token },
    select: { propertyTransactionId: true, roleType: true },
  });
  if (!contact) return { ok: false };
  const side = contact.roleType === "vendor" ? "vendor" : "purchaser";

  const p = input.patch;
  const d = (v: string | null | undefined) => (v === undefined ? undefined : v ? new Date(v) : null);
  const data: Record<string, unknown> = {};
  if (p.preferredCompletionDate !== undefined) data.preferredCompletionDate = d(p.preferredCompletionDate);
  if (p.noCompletionPreference !== undefined) data.noCompletionPreference = p.noCompletionPreference;
  if (p.flexibility !== undefined) data.flexibility = p.flexibility;
  // A real date entered by the buyer/agent is exact, not the auto 6-month guess.
  if (p.mortgageOfferExpiry !== undefined) { data.mortgageOfferExpiry = d(p.mortgageOfferExpiry); data.mortgageOfferExpiryApprox = false; }
  if (p.fundsInPlace !== undefined) data.fundsInPlace = p.fundsInPlace;
  if (p.fundsSource !== undefined) data.fundsSource = p.fundsSource;
  if (p.needsNotice !== undefined) data.needsNotice = p.needsNotice;
  if (p.noticePeriod !== undefined) data.noticePeriod = p.noticePeriod;
  if (p.noticeGiven !== undefined) data.noticeGiven = p.noticeGiven;
  if (p.noticeEndDate !== undefined) data.noticeEndDate = d(p.noticeEndDate);
  if (p.buyingOnward !== undefined) data.buyingOnward = p.buyingOnward;
  if (p.onwardReadyToExchange !== undefined) data.onwardReadyToExchange = p.onwardReadyToExchange;
  if (p.onwardMortgageOfferExpiry !== undefined) data.onwardMortgageOfferExpiry = d(p.onwardMortgageOfferExpiry);
  if (p.sellingRelated !== undefined) data.sellingRelated = p.sellingRelated;
  if (p.removalStatus !== undefined) data.removalStatus = p.removalStatus;
  if (p.removalCompany !== undefined) data.removalCompany = p.removalCompany;
  if (p.vacantBeforeCompletion !== undefined) data.vacantBeforeCompletion = p.vacantBeforeCompletion;
  if (p.unavailableDates !== undefined) data.unavailableDates = p.unavailableDates;
  if (p.progressorNote !== undefined) data.progressorNote = p.progressorNote;

  await prisma.clientMoveInfo.upsert({
    where: { transactionId_side: { transactionId: contact.propertyTransactionId, side } },
    create: { transactionId: contact.propertyTransactionId, side, ...data } as never,
    update: data as never,
  });
  revalidatePath(`/portal/${input.token}`, "page");
  return { ok: true };
}

// ── Appearance & accessibility settings (Batch 4) ──────────────────────────
export async function portalSaveSettingsAction(input: {
  token: string;
  settings: import("@/lib/portal/settings").PortalSettings;
}): Promise<{ ok: boolean }> {
  if (await isAgentPortalView()) return { ok: true };
  const { parsePortalSettings } = await import("@/lib/portal/settings");
  const contact = await prisma.contact.findUnique({
    where: { portalToken: input.token },
    select: { id: true },
  });
  if (!contact) return { ok: false };
  // Coerce to the known shape so only valid settings are stored.
  const clean = parsePortalSettings(input.settings);
  await prisma.contact.update({
    where: { id: contact.id },
    data: { portalSettings: clean as unknown as import("@prisma/client").Prisma.InputJsonValue },
  });
  return { ok: true };
}

// ── Documents tab (Batch 2) ────────────────────────────────────────────────
export async function getMyPortalDocumentsAction(token: string) {
  const { getPortalDocuments } = await import("@/lib/services/portal-documents");
  return getPortalDocuments(token);
}

// Remove a document the client uploaded themselves (their own only).
export async function portalDeleteDocument(input: { token: string; docId: string }): Promise<{ ok: boolean }> {
  if (await isAgentPortalView()) return { ok: true };
  const contact = await prisma.contact.findUnique({
    where: { portalToken: input.token },
    select: { id: true },
  });
  if (!contact) return { ok: false };
  const res = await prisma.transactionDocument.deleteMany({
    where: { id: input.docId, contactId: contact.id },
  });
  if (res.count === 0) return { ok: false };
  // Layout scope: the document also shows in the overview "Latest updates" and
  // the Updates-tab timeline (separate pages), so a page-only revalidate leaves
  // those stale. Matches the portal-menu.ts convention.
  revalidatePath(`/portal/${input.token}`, "layout");
  return { ok: true };
}

// Toggle whether a client's own document is shared with the other side.
export async function portalToggleDocumentShare(input: {
  token: string;
  docId: string;
  shared: boolean;
}): Promise<{ ok: boolean }> {
  if (await isAgentPortalView()) return { ok: true };
  const contact = await prisma.contact.findUnique({
    where: { portalToken: input.token },
    select: { id: true },
  });
  if (!contact) return { ok: false };
  const res = await prisma.transactionDocument.updateMany({
    where: { id: input.docId, contactId: contact.id },
    data: { sharedWithOtherSide: input.shared },
  });
  if (res.count === 0) return { ok: false };
  // Layout scope: the shared/unshared state shows in the timelines on other
  // portal pages too, not just this page's document list.
  revalidatePath(`/portal/${input.token}`, "layout");
  return { ok: true };
}

// Persist the client's "Customize overview" layout: the order of moveable cards
// and which are hidden. Keyed to the contact's own file via the portal token.
export async function portalSaveOverviewLayout(input: {
  token: string;
  order: string[];
  hidden: string[];
}): Promise<{ ok: boolean }> {
  if (await isAgentPortalView()) return { ok: true };
  const contact = await prisma.contact.findUnique({
    where: { portalToken: input.token },
    select: { id: true },
  });
  if (!contact) return { ok: false };

  const clean = (arr: unknown): string[] =>
    Array.isArray(arr) ? arr.filter((x): x is string => typeof x === "string").slice(0, 40) : [];

  await prisma.contact.update({
    where: { id: contact.id },
    data: { overviewLayout: { order: clean(input.order), hidden: clean(input.hidden) } },
  });

  revalidatePath(`/portal/${input.token}`, "page");
  return { ok: true };
}
