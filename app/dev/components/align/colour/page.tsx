// /dev/components/align/colour — the Colour & Semantic States discipline.
// Agreed, so it presents the read-only STANDARD by default. The editable workspace
// (comparison, adjustable swatches, approvals) remains available at ?edit=1 so the
// standard can be deliberately revised in future without losing that capability.
// Account-gated (server-enforced); notFound for all others in every environment.

import { notFound } from "next/navigation";
import { isExperimentalAppearanceAuthorized, getDesignAlignment } from "@/lib/agent/experimental-appearance";
import "../align.css";
import "./colour.css";
import { ColourSpec } from "./ColourSpec";
import { ColourWorkspace } from "./ColourWorkspace";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ColourAlignmentPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await isExperimentalAppearanceAuthorized())) notFound();
  const sp = await searchParams;
  if (sp?.edit === "1") {
    const align = await getDesignAlignment();
    const colour = (align.colour && typeof align.colour === "object" ? align.colour : {}) as Record<string, unknown>;
    return <ColourWorkspace decisions={colour} />;
  }
  return <ColourSpec />;
}
