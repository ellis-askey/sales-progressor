// /dev/components/align/typography — the Typography discipline.
// Agreed, so it presents the read-only STANDARD by default. The editable workspace
// (comparison, adjustable values, approvals) remains available at ?edit=1 so the
// standard can be deliberately revised in future without losing that capability.
// Account-gated (server-enforced); notFound for all others in every environment.

import { notFound } from "next/navigation";
import { isExperimentalAppearanceAuthorized, getDesignAlignment } from "@/lib/agent/experimental-appearance";
import "../align.css";
import { TypographySpec } from "./TypographySpec";
import { TypographyWorkspace } from "./TypographyWorkspace";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function TypographyAlignmentPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await isExperimentalAppearanceAuthorized())) notFound();
  const sp = await searchParams;
  if (sp?.edit === "1") {
    const align = await getDesignAlignment();
    const typography = (align.typography && typeof align.typography === "object" ? align.typography : {}) as Record<string, unknown>;
    return <TypographyWorkspace decisions={typography} />;
  }
  return <TypographySpec />;
}
