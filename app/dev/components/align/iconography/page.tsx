// /dev/components/align/iconography — the Iconography discipline. Presents one
// considered recommended standard with a single overall approval; once approved it
// becomes the read-only specification. Account-gated (server-enforced); notFound for
// all others in every environment.

import { notFound } from "next/navigation";
import { isExperimentalAppearanceAuthorized, getDesignAlignment } from "@/lib/agent/experimental-appearance";
import "../align.css";
import "./iconography.css";
import { IconographySpec } from "./IconographySpec";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function IconographyAlignmentPage() {
  if (!(await isExperimentalAppearanceAuthorized())) notFound();
  const align = await getDesignAlignment();
  const raw = align.iconography;
  const decision = raw && typeof raw === "object" ? (raw as { status?: string; note?: string }) : undefined;
  return <IconographySpec decision={decision ? { status: String(decision.status ?? "proposed"), note: typeof decision.note === "string" ? decision.note : "" } : undefined} />;
}
