import "server-only";
import { isDeepStrictEqual } from "node:util";
import type { Prisma } from "@prisma/client";
import { getMcpDb } from "@/lib/mcp/db/restricted";
import { resolveMcpIdentity, sessionForIdentity, type McpIdentityRow } from "@/lib/mcp/oauth/identity";
import { hashPayload } from "@/lib/mcp/actions/persistence";
import { helpFeedback, type AccountPlan, type HelpFeedback } from "@/lib/mcp/actions/account-requests";
import { readerSource } from "@/lib/help/reader-source";
import { readLibraryForSession } from "@/lib/help/library";
import { assistantArticles } from "@/lib/help/reader";
import { currentSale } from "./mcp-reviewed-sale";
import { isMcpDeliveryLive } from "./mcp-controls";
import { recordEvent } from "./record-event";

type Tx = Prisma.TransactionClient;
type Rating = Extract<HelpFeedback, { operation: "rateGuide" }>;
type SavedReport = NonNullable<Awaited<ReturnType<AccountPlan["apply"]>>["report"]>;

// Do not create cookie-bound analytics, a referral, a support message,
// a per-user HelpMetric or a rating against private preview guidance.
async function rating(db: Tx, me: McpIdentityRow, change: Rating): Promise<AccountPlan> {
  const mcp = getMcpDb();
  const fresh = await resolveMcpIdentity(mcp, me.id, me.sessionVersion);
  const { guide, version, saleRef, helpful } = change;
  if (saleRef) await currentSale(db, { mcp, actor: fresh.actor, scope: fresh.scope }, saleRef);
  const path = saleRef ? "/agent/transactions/" + encodeURIComponent(saleRef) : "/agent/help";
  const session = sessionForIdentity(fresh.identity);
  const guides = await readLibraryForSession(path, session, fresh.scope);
  const article = assistantArticles(guides ?? []).find(row => row.id === guide && row.version === version);
  if (!article) throw new Error();
  const event = helpful ? "helpful" : "unhelpful";
  return {
    heading: "Record your answer to Did this help?",
    rows: [{ label: "Guide", value: article.title }, { label: "Version", value: String(version) },
      { label: "Your answer", value: helpful ? "Yes" : "No" }],
    bodyLabel: "Where this goes",
    body: "TSP adds one answer to the daily guide count. The count has no name or sale details. This approval is recorded against your account.",
    state: { event, article: hashPayload(article) },
    apply: async () => {
      const n = await db.$executeRaw`INSERT INTO "HelpMetric" (guide,version,event)
        SELECT ${guide},${version}::int,${event} WHERE EXISTS (
          SELECT FROM (${readerSource(false)}) r WHERE guide=${guide} AND version=${version})
        ON CONFLICT (guide,version,event,day) DO UPDATE SET total="HelpMetric".total+1`;
      if (n !== 1) throw new Error();
      return {};
    },
  };
}

async function reporter(db: Tx, me: McpIdentityRow) {
  const user = await db.user.findFirstOrThrow({
    where: { id: me.id, role: me.role, agencyId: me.agencyId, progressionBusinessId: me.progressionBusinessId,
      isDemo: false, deactivatedAt: null, sessionVersion: me.sessionVersion, mcpEnabled: true },
    select: { id: true, role: true, email: true, name: true, agencyId: true, agency: { select: { name: true } } },
  });
  return { userId: user.id, userName: user.name, userEmail: user.email, userRole: user.role,
    agencyId: user.agencyId, agencyName: user.agency?.name ?? null };
}

async function notifyEnabled() {
  return process.env.VERCEL_ENV === "production" && await isMcpDeliveryLive();
}

export async function feedbackPlan(db: Tx, me: McpIdentityRow, input: HelpFeedback): Promise<AccountPlan> {
  const change = helpFeedback.parse(input);
  if (change.operation === "rateGuide") return rating(db, me, change);
  const sender = await reporter(db, me);
  const live = await notifyEnabled();
  const bug = change.operation === "reportProblem";
  const category = bug ? "bug" as const : "suggestion" as const;
  const field1 = bug ? change.tryingToDo : change.improvement;
  const field2 = bug ? change.happenedInstead : change.why ?? null;
  const { userId, userEmail, userRole, userName, agencyId, agencyName } = sender;
  const state = { sender, category, field1, field2, live };
  return {
    heading: bug ? "Report an issue to TSP?" : "Suggest an improvement to TSP?",
    rows: [
      { label: "Recipient", value: "TSP feedback" },
      { label: "From", value: [userName, userEmail, agencyName, userRole].filter(Boolean).join(" · ") },
      { label: "Notification", value: live ? "TSP can also email its feedback inbox." : "Saved in TSP only. No notification email." },
      { label: "Included", value: "Your account details and the text below. No screenshot, browser details or shared conversation." },
    ],
    bodyLabel: bug ? "Issue report" : "Suggestion",
    body: (bug ? "What you were trying to do\n" : "What you would change\n") + field1 +
      (field2 ? (bug ? "\n\nWhat happened instead\n" : "\n\nWhy this would help\n") + field2 : ""),
    state,
    apply: async () => {
      const record = await db.feedbackSubmission.create({ data: { category, userId, userEmail, userRole, agencyId, field1, field2 },
        select: { id: true } });
      return { report: { id: record.id, ...state } };
    },
  };
}

// Only after the approval and report have committed. The form's email
// notification is separate from receipt. Never repeat the saved submission.
export async function finishFeedback(report: SavedReport, recheck: () => Promise<McpIdentityRow>) {
  const { id, sender, category, field1, field2, live } = report;
  await recordEvent({
    type: "feedback_submitted", agencyId: sender.agencyId ?? undefined, userId: sender.userId,
    isInternalUser: sender.userRole === "sales_progressor", entityType: "FeedbackSubmission",
    entityId: id, metadata: { category },
  });
  if (!live || !await notifyEnabled()) return;
  const { prisma } = await import("@/lib/prisma");
  const { sendFeedbackEmail } = await import("./feedback-submission");
  const { default: mail } = await import("@sendgrid/mail");
  if (!process.env.SENDGRID_API_KEY) return;
  const current = await reporter(prisma, await recheck());
  if (!isDeepStrictEqual(current, sender) || !await notifyEnabled()) return;
  mail.setApiKey(process.env.SENDGRID_API_KEY);
  await sendFeedbackEmail({ id, category, field1, field2, ...sender });
}
