// Instant-shell route fallback (2026-09-18): navigation commits to this
// page immediately and its silhouette appears in place; real content swaps
// in as it arrives. Most rail clicks never show this at all - the rail
// fully prefetches its destinations - so this covers cold visits, hard
// refreshes and deep links.
import { RailPageSkeleton } from "@/components/loading/PageSkeletons";

import { UpdatesLoading } from "@/components/comms/UpdatesWorkspace";
import { requireSession } from "@/lib/session";
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";

export default async function Loading() {
  if ((await getExperimentalAppearanceState(await requireSession())).enabled) return <UpdatesLoading />;
  return <RailPageSkeleton title={"Updates"} variant={"list"} rows={6} />;
}
