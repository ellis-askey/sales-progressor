// /dev/components/align/hub/operational-workspace — the dev review page for the Hub
// upper operational workspace. Renders the EXACT reusable components with fixtures +
// simulated callbacks. Account-gated (server-enforced); notFound for all others.

import { notFound } from "next/navigation";
import { isExperimentalAppearanceAuthorized, getDesignAlignment } from "@/lib/agent/experimental-appearance";
import "../../align.css";
import "../hub.css";
import "../../../../futureglass/futureglass.css";
import "./review.css";
import { Review } from "./Review";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function HubOperationalWorkspacePage() {
  if (!(await isExperimentalAppearanceAuthorized())) notFound();
  const align = await getDesignAlignment();
  const cov = (align.coverage && typeof align.coverage === "object" ? align.coverage : {}) as Record<string, Record<string, { status?: string }>>;
  const approved = cov.hub?.["operational-workspace"]?.status;
  return <Review approved={typeof approved === "string" ? approved : undefined} />;
}
