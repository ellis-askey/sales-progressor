// /dev/components/align/acceptance — the full Component Acceptance Standard: the
// authoritative checklist + the current baseline. Account-gated (server-enforced);
// notFound for all others in every environment.

import { notFound } from "next/navigation";
import { isExperimentalAppearanceAuthorized } from "@/lib/agent/experimental-appearance";
import "../align.css";
import { AcceptanceChecklist } from "../AcceptanceChecklist";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AcceptanceStandardPage() {
  if (!(await isExperimentalAppearanceAuthorized())) notFound();
  return <AcceptanceChecklist />;
}
