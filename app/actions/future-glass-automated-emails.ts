"use server";

import { requireSession } from "@/lib/session";
import { hasAdminPowers } from "@/lib/agent-session";
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { getAccessScope } from "@/lib/security/access-scope";
import { resolveEmailScope } from "@/lib/services/automated-emails-scope";
import { prisma } from "@/lib/prisma";
import { getEmailForPreview } from "@/app/actions/automation";
import { getMessageForPreview } from "@/app/actions/automated-emails";
import { previewChaseEmailAction } from "@/app/actions/chase-timeline";

const denied = { ok: false as const, error: "Email preview unavailable." };

async function getPreviewScope(fileId: string) {
  const session = await requireSession();

  if (typeof fileId !== "string" || !fileId || !(await getExperimentalAppearanceState(session)).enabled) return null;

  const { queueScope, solicitorScope, txIds } = await resolveEmailScope({
    role: session.user.role as Parameters<typeof resolveEmailScope>[0]["role"],
    userId: session.user.id,
    agencyId: session.user.agencyId ?? null,
    hasAdminPowers: hasAdminPowers(session),
    accessScope: getAccessScope(session),
    fileId,
  });
  return txIds.includes(fileId) ? { queueScope, solicitorScope } : null;
}

export async function getFutureGlassEmailPreview(fileId: string, source: "queue" | "message", id: string) {
  if (typeof id !== "string" || !id) return denied;
  const scope = await getPreviewScope(fileId);
  if (!scope) return denied;
  if (source === "queue") {
    const row = await prisma.outboundEmailQueue.findFirst({ where: { id, ...scope.queueScope }, select: { id: true } });
    return row ? getEmailForPreview(row.id) : denied;
  }
  if (source !== "message") return denied;
  const row = await prisma.outboundMessage.findFirst({ where: { id, ...scope.solicitorScope }, select: { id: true } });
  return row ? getMessageForPreview(row.id) : denied;
}

export async function getFutureGlassForecastPreview(input: Parameters<typeof previewChaseEmailAction>[0]) {
  const { transactionId, target } = input;
  const scope = await getPreviewScope(transactionId);
  if (!scope || (target.kind !== "client" && target.kind !== "solicitor")) return denied;
  if (target.kind === "client") {
    if (typeof target.contactId !== "string" || !target.contactId) return denied;
    const contact = await prisma.contact.findFirst({
      where: { id: target.contactId, ...scope.queueScope.recipientContact },
      select: { id: true },
    });
    if (!contact) return denied;
  }
  return previewChaseEmailAction(input);
}
