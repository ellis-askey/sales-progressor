import { requireSession } from "@/lib/session";
import { listAllTasksForAgent, listProgressorInboxTasks, listInHouseInboxTasks, listInternalSelfAssignedTasks } from "@/lib/services/manual-tasks";
import { listReviews } from "@/lib/services/reviews";
import { prisma } from "@/lib/prisma";
import { getAccessScope, scopeTransactionWhere } from "@/lib/security/access-scope";
import { agencyHasActiveOutsourcedFile } from "@/lib/agent/outsourcing";
import { resolveAgentVisibility, resolveInternalVisibility } from "@/lib/services/agent";
import { hasAdminPowers } from "@/lib/agent-session";
import { listAttachableFiles } from "@/lib/services/work-queue";
import { getSignedUrlMap } from "@/lib/supabase-storage";
import { AgentTodoList } from "@/components/agent/AgentTodoList";
import { ReviewsSection } from "@/components/agent/ReviewsSection";
import { TodoEmptyState } from "@/components/agent/TodoEmptyState";
import { isBusinessOwnerViewer, getProgressorCopy } from "@/lib/services/progression-clients";
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { FloatingDock } from "@/components/agent/FloatingDock";
import { ExperimentalAppearanceSwitch } from "@/components/agent/ExperimentalAppearanceSwitch";
import { FutureGlassTodo } from "@/components/todos/FutureGlassTodo";
import { PageHeader } from "@/components/layout/PageHeader";
import { toUKDateStr } from "@/lib/utils";

export default async function AgentTodoPage() {
  const session = await requireSession();
  const appearance = await getExperimentalAppearanceState(session);
  const dock = appearance.authorized ? <FloatingDock storageKey="todoDevCtl.pos.v1" label="To-Do developer controls"><ExperimentalAppearanceSwitch enabled={appearance.enabled} /></FloatingDock> : null;
  const role = session.user.role;
  const isProgressor = role === "sales_progressor";
  const isInternal = role === "sales_progressor" || role === "admin" || role === "superadmin";
  const isBusinessOwner = isProgressor ? await isBusinessOwnerViewer(session) : false;
  // The viewer's access scope — bounds the internal-task bucket to their OWN book
  // (TSP's own files for admins, this business's files for a progressor), so no
  // internal task ever leaks across businesses or between TSP and a business.
  const scope = getAccessScope(session);
  // Honour the agency viewer's "All files / Just mine" toggle on the reviews
  // list (bug: it was ignored here while the file list honoured it). "mine" →
  // files they agreed/progress; a view filter only. Internal staff: unaffected.
  const isAgencyUser = role === "director" || role === "negotiator";
  const mineOwnerUserId = isAgencyUser
    ? ((await resolveAgentVisibility(session.user.id, session.user.agencyId)).seeAll ? undefined : session.user.id)
    : undefined;

  // Agent-side tasks are agency-scoped; internal staff have agencyId=null
  // so listAllTasksForAgent returns empty for them. Internal self-assigned tasks
  // come from listInternalSelfAssignedTasks, scoped to the viewer's book.
  const ownTasks = session.user.agencyId
    ? await listAllTasksForAgent(session.user.id, session.user.agencyId)
    : [];
  // Inbox: the internal progressor inbox for sales_progressors; for agency
  // users, the agency-fenced in-house progressor inbox (empty unless they're
  // flagged isInHouseProgressor) — founder, 2026-11-10.
  const inboxTasks = isProgressor
    ? await listProgressorInboxTasks(session.user.id, scope, appearance.enabled)
    : session.user.agencyId
      ? await listInHouseInboxTasks(session.user.id, session.user.agencyId, appearance.enabled)
      : [];
  const internalTasks = isInternal ? await listInternalSelfAssignedTasks(scope, session.user.id) : [];
  const tasks = [...ownTasks, ...inboxTasks, ...internalTasks];

  // "Reviews due" — files on hold with a return date (incl. chain-collapse
  // waits + remarketing) plus hand-typed reviews, scoped to what this user can
  // see. Read straight from the hold periods, so no duplicate rows to sync.
  const reviews = await listReviews(scope, mineOwnerUserId);
  const reviewsDueCount = reviews.items.filter(
    (i) => i.reviewDate && toUKDateStr(i.reviewDate) <= toUKDateStr(new Date()),
  ).length;
  const hasReviews = reviews.items.length > 0 || reviews.done.length > 0;

  // Sign the property photos for the task groups (keyed by transaction), so each
  // to-do file group shows its property photo like every other list.
  const taskPhotos = await getSignedUrlMap(
    tasks.map((t) => t.transaction?.photoStoragePath).filter((p): p is string => !!p),
  );
  const taskPhotoByTx = new Map<string, string | null>();
  for (const t of tasks) {
    if (t.transactionId && t.transaction?.photoStoragePath) {
      taskPhotoByTx.set(t.transactionId, taskPhotos.get(t.transaction.photoStoragePath) ?? null);
    }
  }

  // AgentVisibility (buildTxWhere) — resolved the same way the hub + work queue
  // do; feeds the attachable-files picker. (The weekly "touch every file" card
  // that used to sit here has moved to Focus — critique #261.)
  const vis = isInternal
    ? resolveInternalVisibility(session.user.id, role, hasAdminPowers(session), session.user.progressionBusinessId, session.user.progressionBusinessRole, session.user.canViewAllFiles)
    : await resolveAgentVisibility(session.user.id, session.user.agencyId);

  // Files this user can attach a new to-do to (id + address) — for the picker.
  const attachableFiles = await listAttachableFiles(vis);

  // "Your progressor" wording + controls only make sense once the agency has a
  // file being progressed by our team. Self-managed-only agencies never see it.
  const hasOutsourced = await agencyHasActiveOutsourcedFile(session.user.agencyId);
  // The business progressing this agency's files (null = TSP-outsourced /
  // self-signup → keeps "our team"/"TSP" framing). Only an invited agency needs it.
  const pc = !isProgressor && hasOutsourced
    ? await getProgressorCopy(session.user.agencyId)
    : { count: 0, name: null };
  // Name the single progressor; say "your progressors" when there are several.
  const progressorName = pc.count >= 2 ? "your progressors" : pc.name;

  if (appearance.enabled) {
    const unique = [...new Map(tasks.map(task => [task.id, task])).values()];
    const linkedIds = unique.flatMap(task => task.transactionId ? [task.transactionId] : []);
    const visibleFiles = linkedIds.length ? await prisma.propertyTransaction.findMany({
      where: { AND: [scopeTransactionWhere(scope), { id: { in: linkedIds } }] },
      select: { id: true },
    }) : [];
    const authorisedFiles = new Set(visibleFiles.map(file => file.id));
    return <>{dock}<FutureGlassTodo
      tasks={unique.filter(task => !task.transactionId || authorisedFiles.has(task.transactionId))}
      files={attachableFiles}
      viewerId={session.user.id}
      internal={isInternal}
      canRequest={!isInternal && hasOutsourced}
      reviews={<ReviewsSection futureGlass initialItems={reviews.items} initialDone={reviews.done} attachableFiles={attachableFiles} />}
      reviewCount={reviewsDueCount}
    /></>;
  }

  const subtitle = isProgressor
    ? "Your management notes, plus requests from agents."
    : hasOutsourced
      ? `Your notes, plus anything you've flagged to ${pc.count >= 2 ? "your progressors" : "your progressor"}.`
      : "Your notes and reminders.";

  // Hide the canonical header while the brand-new onboarding hero shows.
  const showOnboardingHero = tasks.length === 0 && !hasReviews && (!isInternal || isBusinessOwner);

  return (
    <>
      {/* The quick-nav stat pills are gone — the tabs below carry the counts now
          (critique #261). */}
      {dock}
      <PageHeader title="To-Do" subtitle={subtitle}>
        {/* #292: on mobile, AgentTodoList portals its context-aware "Add to-do /
            Add review" button into this slot, so all three actions share one row.
            display:contents means it adds no box (no phantom gap) on desktop. */}
        <span id="todo-mobile-add-slot" style={{ display: "contents" }} />
      </PageHeader>

      {showOnboardingHero ? (
        // Brand-new agency user OR progression-business owner: the onboarding
        // empty state. An owner has no TSP progressor to send to, so the
        // "send to your progressor" card is off for them.
        <div className="px-4 md:px-8 pb-4">
          <TodoEmptyState canUseProgressor={isBusinessOwner ? false : hasOutsourced} progressorName={progressorName} />
        </div>
      ) : (
        <div className="px-4 md:px-8 pb-4">
          <AgentTodoList
            initialTasks={tasks}
            role={role}
            hasOutsourced={hasOutsourced}
            photoByTx={taskPhotoByTx}
            attachableFiles={attachableFiles}
            progressorName={progressorName}
            reviewsSlot={<ReviewsSection initialItems={reviews.items} initialDone={reviews.done} attachableFiles={attachableFiles} />}
            reviewsCount={reviewsDueCount}
          />
        </div>
      )}
    </>
  );
}

// Perceived-performance (2026-09-18): let the client router reuse this
// page for 5 minutes after a visit — moving around a working burst never
// re-renders a page you just saw. Per-page opt-in rather than a global
// staleTimes so buyer/seller portal navigation keeps its default
// always-fresh behaviour. Every mutation still purges this via its
// revalidatePath calls, and the "As of" button force-refreshes.
export const unstable_dynamicStaleTime = 300;
