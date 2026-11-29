import {
  listObjectiveViews,
  listMetricOptions,
  listInitiativeOptions,
} from "@/lib/command/objectives/service";
import { ObjectivesWorkspace } from "@/components/command/objectives/ObjectivesWorkspace";

// Objectives & KPIs workspace (Command Centre business-ops). Superadmin-gated by
// the /command/(protected) layout. All data comes from the isolated business-ops
// DB (businessDb) except live metric values, resolved on demand through the
// shared metric registry. The page is a thin server shell: it loads the
// serializable view models + the metric/initiative pick-lists, then hands off to
// the client workspace for all interactivity (create, edit, record, refresh).

export const dynamic = "force-dynamic";

export default async function ObjectivesPage() {
  const [objectives, metrics, initiatives] = await Promise.all([
    listObjectiveViews({ includeArchived: true }),
    Promise.resolve(listMetricOptions()),
    listInitiativeOptions(),
  ]);

  return (
    <ObjectivesWorkspace
      objectives={objectives}
      metrics={metrics}
      initiatives={initiatives}
    />
  );
}
