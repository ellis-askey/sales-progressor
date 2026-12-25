// Async server component for the To-Do tab on the file detail page.
// Fetches the manual-task lists this tab needs and renders the
// existing ManualTaskList. Mounted under <Suspense> by the page shell
// so the rest of the page can paint without waiting on these queries.
//
// The badge count (open todos) is reported up to the tabs strip via
// the TabBadgeContext bridge — see TabBadgeReporter for the wire-up.

import { listManualTasksCached, listInternalSelfAssignedCached } from "@/lib/services/cached-fetchers";
import { listPossiblePromisesForTransaction } from "@/lib/services/manual-tasks";
import { requireSession } from "@/lib/session";
import { getAccessScope } from "@/lib/security/access-scope";
import { resolveTaskRoutes } from "@/lib/services/task-routing";
import { ManualTaskList } from "@/components/todos/ManualTaskList";
import { PossiblePromisesPile } from "@/components/todos/PossiblePromisesPile";
import { TabBadgeReporter } from "@/components/transaction/TabBadgeReporter";

type Props = {
  transactionId: string;
  transactionAddress: string;
  agencyId: string;
  serviceType: "self_managed" | "outsourced" | null;
  isInternalStaff: boolean;
  isProgressor: boolean;
  isAdminRole: boolean;
  // External progressor's name when this file is progressor-managed; null = TSP.
  progressorName?: string | null;
};

export async function ToDoPanel({
  transactionId,
  transactionAddress,
  agencyId,
  serviceType,
  isInternalStaff,
  isProgressor,
  isAdminRole,
  progressorName = null,
}: Props) {
  const [manualTasks, internalManualTasks, possiblePromises] = await Promise.all([
    listManualTasksCached(transactionId, agencyId).catch(() => []),
    isInternalStaff
      ? listInternalSelfAssignedCached(transactionId).catch(() => [])
      : Promise.resolve([] as Awaited<ReturnType<typeof listInternalSelfAssignedCached>>),
    // WhatsApp "possible promises" — internal-only pile (founder test gate).
    isInternalStaff
      ? listPossiblePromisesForTransaction(transactionId).catch(() => [])
      : Promise.resolve([] as Awaited<ReturnType<typeof listPossiblePromisesForTransaction>>),
  ]);

  const session=await requireSession();
  const viewerId=session.user.id;
  const routed=await resolveTaskRoutes([...manualTasks,...internalManualTasks],getAccessScope(session),viewerId);
  const ownership=new Map(routed.map(t=>[t.id,t]));
  const openTodoCount = isInternalStaff
    ? manualTasks.filter((t) => t.status === "open" && t.isAgentRequest).length
    : manualTasks.filter((t) => t.status === "open").length;

  return (
    <>
      <TabBadgeReporter tabKey="todos" count={openTodoCount} />
      <ManualTaskList
        viewerId={viewerId}
        key={viewerId}
        readOnly={session.user.role==="viewer" || !!session.user.viewAsOperatorId}
        initialTasks={manualTasks.map(t=>ownership.get(t.id)??t)}
        initialInternalTasks={internalManualTasks.map(t=>ownership.get(t.id)??t)}
        transactionId={transactionId}
        transactionAddress={transactionAddress}
        showDone
        showOwnership={serviceType === "outsourced" && !isProgressor && !isAdminRole}
        perspective={isInternalStaff ? "progressor" : "agent"}
        progressorName={progressorName}
      />
      {isInternalStaff && possiblePromises.length > 0 && (
        <PossiblePromisesPile initial={possiblePromises} />
      )}
    </>
  );
}
