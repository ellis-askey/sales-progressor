// Shared computation for the agent-app nav "needs attention" badge counts.
// Used by the server layout (first paint) and by getNavBadgeCountsAction (the
// client refetch on navigation, so the numbers stay live). Every count is a
// "your move" figure — things sitting in your court right now — never a raw
// total of what's in a section.

import type { Session } from "next-auth";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getAccessScope, scopeTransactionWhere, type AccessScope } from "@/lib/security/access-scope";
import { getWhatsNewNavState } from "@/lib/platform-updates/feed";
import { canSeeChains } from "@/lib/chain/chains-access";
import { countAgentDueOrOverdue } from "@/lib/services/manual-tasks";
import { countEscalatedEnquiries } from "@/lib/services/enquiries";
import { countChainsNeedsSetup } from "@/lib/services/chains";
import { countCompletionsToday, resolveAgentVisibility, resolveInternalVisibility } from "@/lib/services/agent";
import { getHubAttentionItems } from "@/lib/services/hub";
import { countEnquiryReminders, getEscalatedEnquiryReminders } from "@/lib/services/enquiry-escalations";

export type NavBadgeCounts = {
  todo: number;
  enquiries: number;
  reminders: number;
  chains: number;
  completions: number;
  // Platform Updates / "What's new" (Phase 2). visible = at least one published
  // update the viewer may see exists (drives whether the nav item + page exist);
  // unread = the newest such update is newer than their seen stamp (drives the
  // dot). Both false until the founder publishes a relevant update.
  whatsNewVisible: boolean;
  whatsNewUnread: boolean;
};

function readWhatsNewSeenAt(prefs: unknown): string | null {
  if (prefs && typeof prefs === "object") {
    const v = (prefs as Record<string, unknown>).whatsNewSeenAt;
    return typeof v === "string" ? v : null;
  }
  return null;
}

export async function computeNavBadgeCounts(session: Session, hasSelfManagedFiles: boolean, connected?: AccessScope): Promise<NavBadgeCounts> {
  const role = session.user.role as UserRole;
  if (connected && connected.mcpFile?.id !== session.user.id) throw new Error("Check file access");
  const scope = connected ?? getAccessScope(session);
  const files = connected ? scopeTransactionWhere(connected) : undefined;
  // Navigation can omit a badge on failure. A direct question in chat
  // must not present an unavailable count as an empty queue.
  const count = (value: Promise<number>) => connected ? value : value.catch(() => 0);
  const isAgencyUser = role === "director" || role === "negotiator";
  const showSelfPages = isAgencyUser ? hasSelfManagedFiles : true;
  const isInternal = role === "admin" || role === "sales_progressor" || role === "superadmin";
  const isAdmin = role === "admin" || role === "superadmin";

  const vis = isInternal
    ? resolveInternalVisibility(session.user.id, role, isAdmin, session.user.progressionBusinessId, session.user.progressionBusinessRole, session.user.canViewAllFiles)
    : await resolveAgentVisibility(session.user.id, session.user.agencyId);

  // Agency viewer on "Just mine" (no see-all) → narrow the per-member lists to
  // their own files, so each rail badge matches its (per-member scoped) page.
  // Same predicate the transaction list / chains page already apply.
  const mineOwnerUserId = isAgencyUser && !vis.seeAll ? session.user.id : undefined;

  const [todoBase, enquiries, chains, completions, reminders, userPrefs] = await Promise.all([
    countAgentDueOrOverdue(session.user.id, session.user.agencyId, role, scope),
    showSelfPages ? count(countEscalatedEnquiries(scope, mineOwnerUserId)) : Promise.resolve(0),
    canSeeChains(role, session.user.email, hasSelfManagedFiles) ? count(countChainsNeedsSetup(scope, mineOwnerUserId)) : Promise.resolve(0),
    count(countCompletionsToday(vis, new Date(), files)),
    // The "Reminders" badge links to the Reminders page, which shows reminders
    // only. getHubAttentionItems also carries synthetic "exchange date passed"
    // items (id "xovr-<txId>") that belong on the Hub's own "Exchange dates
    // passed" section, not a reminder — counting them made the badge disagree
    // with the page (critique 2026-10-01). Count reminder-backed items only,
    // PLUS the escalated get-enquiries-raised chases: those render as Needs-you
    // reminder cards on the work queue, so the badge must count them too
    // (founder, 2026-10-21 — the badge said 1 while the page showed 2).
    role !== "admin" && showSelfPages
      ? count(Promise.all([
          getHubAttentionItems(vis, files).then((a) => a.filter((i) => !i.id.startsWith("xovr-")).length),
          files ? countEnquiryReminders(vis, files) : getEscalatedEnquiryReminders(vis).then((r) => r.length),
        ]).then(([attention, escalations]) => attention + escalations))
      : Promise.resolve(0),
    // Viewer's "seen" stamp for the What's-new unread dot. Fetched alongside the
    // counts so the dot stays live through the same nav-badge refresh.
    prisma.user.findUnique({ where: { id: session.user.id }, select: { agentPreferences: true } }),
  ]);

  const whatsNewSeenAt = readWhatsNewSeenAt(userPrefs?.agentPreferences);
  const whatsNew = await getWhatsNewNavState(
    { isBusinessMember: !!session.user.progressionBusinessId, isInternalStaff: isInternal },
    whatsNewSeenAt,
  );

  return {
    todo: todoBase,
    enquiries,
    reminders,
    chains,
    completions,
    whatsNewVisible: whatsNew.visible,
    whatsNewUnread: whatsNew.unread,
  };
}
