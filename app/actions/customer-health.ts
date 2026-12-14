"use server";

// Command Centre → Customer health server actions (Business OS Batch 8C).
// Superadmin-gated (same requireSuperAdmin pattern as app/actions/prospects.ts).
//
// prepareRetentionDraftAction prepares an AI-suggested check-in email for the
// FOUNDER to review and copy — it never sends anything, automatically or
// otherwise. The generation context is assembled server-side from the org's
// own rows (lib/command/customer-health.ts buildRetentionDraftContext), so a
// caller can only pick WHICH customer, never inject context. Daily cap via
// CUSTOMER_DRAFT_DAILY_CAP (default 20, Europe/London day).

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import { redirect } from "next/navigation";
import {
  prepareRetentionDraft,
  type OrgRef,
  type RetentionDraftResult,
} from "@/lib/command/customer-health";

async function requireSuperAdmin() {
  const session = await getServerSession(authOptions);
  if (!session?.user || !hasSuperAdminPowers(session)) redirect("/dashboard");
  return session;
}

export async function prepareRetentionDraftAction(org: OrgRef): Promise<RetentionDraftResult> {
  await requireSuperAdmin();
  // Validate the shape defensively — org ids are resolved against real rows
  // inside the lib layer (missing org → honest not_found).
  if ((org.kind !== "agency" && org.kind !== "business") || typeof org.id !== "string" || !org.id) {
    return { ok: false, reason: "not_found" };
  }
  return prepareRetentionDraft({ kind: org.kind, id: org.id });
}
