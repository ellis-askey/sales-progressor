// /dev/futureglass/approve — the formal Future Glass design-system approval
// workspace. EXCLUSIVELY accessible to the single authorised account, enforced
// server-side by the existing experimental-appearance gate (raw authenticated
// identity, immutable id, default-deny, impersonation-safe). notFound() for
// everyone else in every environment, so it is safe to deploy to production.

import { notFound } from "next/navigation";
import { isExperimentalAppearanceAuthorized, getFutureglassApprovals } from "@/lib/agent/experimental-appearance";
import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";
import "../studio/studio.css";
import "./approve.css";
import { ApproveWorkspace } from "./ApproveWorkspace";

export const metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function FutureGlassApprovePage() {
  if (!(await isExperimentalAppearanceAuthorized())) notFound();
  const approvals = await getFutureglassApprovals();
  return <ApproveWorkspace approvals={approvals} />;
}
