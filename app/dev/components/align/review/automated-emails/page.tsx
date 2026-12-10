import { requireSession } from "@/lib/session";
import { getExperimentalAppearanceState } from "@/lib/agent/experimental-appearance";
import { notFound } from "next/navigation";
import { AutomationReview } from "../../library/AutomationSpecimen";
import "@/app/agent/styles/agent-system.css";
import "@/app/agent/styles/shell-futureglass.css";
import "@/app/dev/futureglass/futureglass.css";
import "@/app/dev/components/align/hub/hub.css";

export default async function Page() {
  const appearance = await getExperimentalAppearanceState(await requireSession());
  if (!appearance.authorized) notFound();
  return <AutomationReview />;
}
