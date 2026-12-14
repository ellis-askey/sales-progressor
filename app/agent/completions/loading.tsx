// Instant-shell route fallback (2026-09-18): navigation commits to this
// page immediately and its silhouette appears in place; real content swaps
// in as it arrives. Most rail clicks never show this at all - the rail
// fully prefetches its destinations - so this covers cold visits, hard
// refreshes and deep links.
import { RailPageSkeleton } from "@/components/loading/PageSkeletons";

import { requireSession } from "@/lib/session";
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { CompletionLoading } from "@/components/completions/FutureGlassCompletions";

export default async function Loading() {
  const session = await requireSession();
  // Match the page's FG gate (COMPLETIONS_FG_CUTOVER || opt-in) so the cutover allowlist gets the
  // FG loading silhouette, not the Current RailPageSkeleton, before the FG workspace paints.
  const a = await getExperimentalAppearanceState(session);
  if (a.completionsFgCutover || a.enabled) return <CompletionLoading />;
  return <RailPageSkeleton title={"Completions"} variant={"cards"} rows={4} />;
}
