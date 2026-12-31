"use server";

// Chase-timeline edit/skip actions (chase-consolidation D2/D3). The agent
// edits or skips a thread's UPCOMING chase from the timeline; these write the
// ChaseEmailOverride the cron builds read at fire time. previewChaseEmailAction
// generates the copy that WOULD send (so the editor shows the real email to
// tweak). All scope-gated to the file's owner. See docs/active/chase-consolidation.

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/session";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { prisma } from "@/lib/prisma";
import { buildChasePreview } from "@/lib/services/chase-preview";
import { rescheduleChaseThread } from "@/lib/services/chase-reschedule";
import { setChaseOverride, clearChaseOverride, type ChaseOverrideTarget as TargetInput } from "@/lib/services/chase-overrides";
import { toUKDateStr } from "@/lib/utils";


async function assertOwns(transactionId: string) {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");
  return session;
}

function revalidate(transactionId: string) {
  revalidatePath(`/agent/transactions/${transactionId}`, "page");
}

// Stage a subject/body edit for the next chase (blank clears that edit).
export async function editChaseThreadAction(input: {
  transactionId: string;
  target: TargetInput;
  milestoneCode: string;
  subject: string;
  body: string;
}): Promise<{ ok: true }> {
  const session = await assertOwns(input.transactionId);
  await setChaseOverride({
    transactionId: input.transactionId,
    target: input.target,
    milestoneCode: input.milestoneCode,
    subjectOverride: input.subject.trim() || null,
    bodyOverride: input.body.trim() || null,
    editedById: session.user.id,
  });
  revalidate(input.transactionId);
  return { ok: true };
}

// Toggle "skip the next chase" for this thread (skip-semantics A).
export async function skipChaseThreadAction(input: {
  transactionId: string;
  target: TargetInput;
  milestoneCode: string;
  skip: boolean;
}): Promise<{ ok: true }> {
  const session = await assertOwns(input.transactionId);
  await setChaseOverride({
    transactionId: input.transactionId,
    target: input.target,
    milestoneCode: input.milestoneCode,
    skipNext: input.skip,
    editedById: session.user.id,
  });
  revalidate(input.transactionId);
  return { ok: true };
}

// Move the next chase to a chosen day (the Up-next date control). Writes the
// lane's own hold field — the one its sender already respects — so nothing
// sends before the chosen morning and the chase resumes by itself:
//   client    → ReminderLog.snoozedUntil (client-chase cron + agent reminders)
//   solicitor → SolicitorChaseState.snoozeUntil (solicitor-chase cron)
//   enquiry   → EnquiryTracker.snoozedUntil (enquiries reply-loop cron)
// The raise-chase lane has no hold field, so it isn't moveable (the UI doesn't
// offer it there). Stored as midnight UTC of the chosen day: that's before the
// UK morning runs in both GMT and BST, so the chase fires on the chosen day.
// Weekend/bank-holiday picks roll forward to the next working day (critique
// #281, business-days step 2) — the senders only run Mon-Fri, so the stored
// hold matches the day the chase will actually fire.
export async function rescheduleChaseThreadAction(input: {
  transactionId: string;
  target: TargetInput;
  milestoneCode: string;
  dateISO: string; // yyyy-mm-dd
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await assertOwns(input.transactionId);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dateISO)) {
    return { ok: false, error: "Pick a date." };
  }
  if (input.dateISO <= toUKDateStr(new Date())) {
    return { ok: false, error: "Pick a date from tomorrow onwards." };
  }
  // One implementation, shared with the MCP write path (lib/services/chase-reschedule.ts).
  const result = await rescheduleChaseThread(
    { transactionId: input.transactionId, target: input.target, milestoneCode: input.milestoneCode, dateISO: input.dateISO },
    session.user.name ?? "the team",
  );
  if (result.ok) revalidate(input.transactionId);
  return result;
}

// Remove any edit/skip — revert the next chase to the standard copy + cadence.
export async function clearChaseThreadAction(input: {
  transactionId: string;
  target: TargetInput;
  milestoneCode: string;
}): Promise<{ ok: true }> {
  await assertOwns(input.transactionId);
  await clearChaseOverride(input.transactionId, input.target, input.milestoneCode);
  revalidate(input.transactionId);
  return { ok: true };
}

export async function previewChaseEmailAction(input: {
  transactionId: string;
  target: TargetInput;
  milestoneCode: string;
}): Promise<
  | { ok: true; subject: string; text: string; html: string; recipientName: string; recipientRole: string }
  | { ok: false; error: string }
> {
  await assertOwns(input.transactionId);
  return buildChasePreview(input);
}
