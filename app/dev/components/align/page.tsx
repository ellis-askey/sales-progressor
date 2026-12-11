// /dev/components/align — the Design Alignment landing. Account-gated to the
// authorised account via the existing experimental-appearance gate (server-
// enforced, default-deny); notFound() for everyone else in every environment.
// The existing /dev/components gallery is unaffected.

import { notFound } from "next/navigation";
import { isExperimentalAppearanceAuthorized, getDesignAlignment } from "@/lib/agent/experimental-appearance";
import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";
import "@/app/agent/styles/shell-futureglass.css";
import "@/app/agent/styles/glass-drawer.css";
import "@/app/agent/styles/agent-hover-link.css";
import "../../futureglass/studio/studio.css";
import "../../futureglass/futureglass.css";
import "../../futureglass/colour/colour.css";
import "./align.css";
import "./surfaces/surfaces.css";
import "./coverage/coverage.css";
import "./library/library.css";
import "./hub/hub.css";
import { AlignLanding } from "./AlignLanding";
import { ApprovedLibrary } from "./library/ApprovedLibrary";
import { CoverageSection } from "./coverage/CoverageSection";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function DesignAlignmentPage() {
  if (!(await isExperimentalAppearanceAuthorized())) notFound();
  const align = await getDesignAlignment();
  const coverage = (align.coverage && typeof align.coverage === "object" ? align.coverage : {}) as Record<string, Record<string, { status: "not_reviewed" | "refine" | "approved" | "reuse" | "excepted"; note?: string }>>;
  return (
    <AlignLanding coverage={<CoverageSection saved={coverage} />}>
      <ApprovedLibrary />
    </AlignLanding>
  );
}
