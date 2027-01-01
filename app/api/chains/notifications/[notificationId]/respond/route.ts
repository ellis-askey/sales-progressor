import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { forbidViewer, requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { canAgentAccessFile } from "@/lib/security/agent-file-access";
import { chainResponseOptions, ChainReplyConflict, prepareChainResponse } from "@/lib/chain/respond";
import { VALID_STATUSES, VALID_RESPONSES_BY_TYPE, type ResponseStatus } from "@/lib/chain/response-options";
import { fireChainCascadeNotifications } from "@/lib/email/chainNotifications";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ notificationId: string }> },
) {
  const session = await requireSession();
  const blocked = forbidViewer(session);
  if (blocked) return blocked;
  const { notificationId } = await params;
  const body = await req.json().catch(() => null);
  const status = body?.status as ResponseStatus | undefined;
  if (!status || !VALID_STATUSES.includes(status)) {
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  }
  // TSP also supports an undated wait without a hold. A supplied review date
  // must be a real future day. A malformed date must not consume the warning.
  const date = body.reviewDate;
  const plan = typeof date === "string" ? new Date(date) : null;
  if (date != null && (status !== "WAITING" || !plan || !Number.isFinite(+plan) ||
      plan.toISOString().slice(0, 10) !== date || +plan <= Date.now())) {
    return NextResponse.json({ error: "Choose a future review date for a wait." }, { status: 400 });
  }
  try {
    const saved = await prisma.$transaction(async db => {
      const who = await db.user.findUnique({
        where: { id: session.user.id },
        select: { id: true, role: true, email: true, agencyId: true, deactivatedAt: true,
          progressionBusinessId: true, progressionBusinessRole: true, canViewAllFiles: true },
      });
      if (!who || who.deactivatedAt || who.role === "viewer" || who.role !== session.user.role) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const scope = getAccessScope({ ...session, user: { ...session.user, ...who, agencyId: who.agencyId ?? "" } });
      const notice = await db.chainNotificationQueue.findFirst({
        where: { id: notificationId, recipientUserId: who.id },
        select: { type: true, recipientLink: { select: { transactionId: true } } },
      });
      const id = notice?.recipientLink.transactionId;
      if (!notice || !id) return NextResponse.json({ error: "Notification not found" }, { status: 404 });
      if (!VALID_RESPONSES_BY_TYPE[notice.type].includes(status)) {
        return NextResponse.json({ error: "That option isn't valid for this notification" }, { status: 400 });
      }

      const sale = await db.propertyTransaction.findFirst({
        where: scopeOwnershipWhere(scope, id),
        select: { id: true, agentUserId: true, assignedUserId: true, status: true, activeBuyerRoundId: true,
          activeBuyerRound: { select: { transactionId: true, createdAt: true } } },
      });
      if (!sale || !await canAgentAccessFile({ user: who }, sale)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      const current = await chainResponseOptions(db, sale, who);
      const response = await prepareChainResponse(db, scope, sale, who, current, notificationId, status, plan, true);
      return { id, finalize: await response.save(), notify: response.recipients.length > 0 };
    }, { isolationLevel: "Serializable" });
    if (saved instanceof NextResponse) return saved;

    // Never dispatch while the transaction can still roll back. As before,
    // the scheduled drain can pick up a committed notification after a failure.
    if (saved.finalize) await saved.finalize().catch(() => console.error("[chain-response] Audit follow-up failed"));
    if (saved.notify) await fireChainCascadeNotifications().catch(() => console.error("[chain-response] Delivery deferred"));
    revalidatePath(`/agent/transactions/${saved.id}`);
    revalidatePath(`/transactions/${saved.id}`);
    revalidatePath("/agent/hub");
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof ChainReplyConflict || (error as { code?: string })?.code === "P2034") {
      return NextResponse.json({ error: "This notice or sale has changed. Reload before replying." }, { status: 409 });
    }
    throw error;
  }
}
