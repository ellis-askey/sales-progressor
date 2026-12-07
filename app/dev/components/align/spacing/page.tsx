// /dev/components/align/spacing — the Spacing & alignment discipline. Agreed, so it
// presents the read-only STANDARD. Account-gated (server-enforced); notFound for all
// others in every environment.

import { notFound } from "next/navigation";
import { isExperimentalAppearanceAuthorized } from "@/lib/agent/experimental-appearance";
import "../align.css";
import { SpacingSpec } from "./SpacingSpec";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SpacingAlignmentPage() {
  if (!(await isExperimentalAppearanceAuthorized())) notFound();
  return <SpacingSpec />;
}
