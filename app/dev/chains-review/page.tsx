import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { ChainsWorkspaceSpecimen } from "@/app/dev/components/align/library/ChainsSpecimen";

export default async function ChainsReviewPage({ searchParams }: { searchParams: Promise<{ state?: string; theme?: string }> }) {
  const session = await requireSession();
  const appearance = await getExperimentalAppearanceState(session);
  if (!appearance.authorized || !appearance.enabled) notFound();
  const { state, theme } = await searchParams;
  const empty = state === "empty";
  const dark = theme === "dark";
  return <main data-appearance="futureglass" data-theme={dark ? "dark" : "light"} className="space-y-4 p-4 md:p-8">
    <h1>Chains preview</h1>
    <nav className="flex flex-wrap gap-4" aria-label="Preview controls">
      <Link className="hw-more" href={`?state=${empty ? "populated" : "empty"}&theme=${dark ? "dark" : "light"}`}>{empty ? "Populated data" : "Empty data"}</Link>
      <Link className="hw-more" href={`?state=${empty ? "empty" : "populated"}&theme=${dark ? "light" : "dark"}`}>{dark ? "Light theme" : "Dark theme"}</Link>
    </nav>
    <ChainsWorkspaceSpecimen key={empty ? "empty" : "populated"} empty={empty} />
  </main>;
}
