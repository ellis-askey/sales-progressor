// /dev/components/align/surfaces — the Surfaces, Borders & Elevation discipline.
// Agreed, so it presents the read-only STANDARD by default; the editable workspace
// (comparison, adjustable, approvals) remains at ?edit=1 for future revision.
// Account-gated (server-enforced); notFound for all others in every environment.
// Imports the real material stylesheets so surfaces render from their actual classes.

import { notFound } from "next/navigation";
import { isExperimentalAppearanceAuthorized, getDesignAlignment } from "@/lib/agent/experimental-appearance";
import "../align.css";
import "./surfaces.css";
import "../../../futureglass/futureglass.css";
import "../../../futureglass/colour/colour.css";
import { SurfacesSpec } from "./SurfacesSpec";
import { SurfacesWorkspace } from "./SurfacesWorkspace";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SurfacesAlignmentPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await isExperimentalAppearanceAuthorized())) notFound();
  const sp = await searchParams;
  if (sp?.edit === "1") {
    const align = await getDesignAlignment();
    const surfaces = (align.surfaces && typeof align.surfaces === "object" ? align.surfaces : {}) as Record<string, unknown>;
    return <SurfacesWorkspace decisions={surfaces} />;
  }
  return <SurfacesSpec />;
}
