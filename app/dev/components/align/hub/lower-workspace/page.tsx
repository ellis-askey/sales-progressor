// /dev/components/align/hub/lower-workspace — dev state inspector for the redesigned
// lower Hub. Account-gated (server-enforced); notFound for all others.

import { notFound } from "next/navigation";
import { isExperimentalAppearanceAuthorized } from "@/lib/agent/experimental-appearance";
import "../../align.css";
import "../operational-workspace/review.css";
import { LowerReview } from "./LowerReview";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function LowerWorkspaceReviewPage() {
  if (!(await isExperimentalAppearanceAuthorized())) notFound();
  return <LowerReview />;
}
