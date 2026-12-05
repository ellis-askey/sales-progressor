"use client";

// Interaction Design & UX Audit — dev-only review environment.
// Blocks in production (matching the /dev convention). Wrapped in the
// SafePreviewGuard so every demo control is click-safe. The demos mount only
// PURE, presentational production components (arc Button, AnimatedTick) with
// local fixture state — no session/DB/network components, no mutation capability
// — so isolation does not rely on request interception alone.

import { notFound } from "next/navigation";
import { SafePreviewGuard } from "../components/_ds/SafePreviewGuard";
import { AuditPage } from "./_audit/AuditPage";

export default function InteractionAuditDevPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <SafePreviewGuard>
      <AuditPage />
    </SafePreviewGuard>
  );
}
