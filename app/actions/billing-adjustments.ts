"use server";

// D-8 — Command Centre decisions on BillingAdjustmentRequest rows (exchange-fee reversals).
// Superadmin-only (requireSuperadmin). The canonical lib/services/billing-adjustment executor applies
// the financial mutation AND writes the AdminAuditLog row in ONE transaction (atomic decision+audit),
// so these actions are thin: authorise → call the executor on commandDb → revalidate. An agency or
// external progression business can NEVER reach these (Command Centre is superadmin-only); there is no
// MCP tool that approves an adjustment.

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import { commandDb } from "@/lib/command/prisma";
import { approveBillingAdjustment, declineBillingAdjustment, requestInfoBillingAdjustment } from "@/lib/services/billing-adjustment";
import type { ActionResult } from "./provider-firms";

async function requireSuperadmin() {
  const session = await getServerSession(authOptions);
  if (!session?.user || !hasSuperAdminPowers(session)) redirect("/dashboard");
  return session.user;
}

export async function approveBillingAdjustmentAction(id: string, input: { decisionReason?: string }): Promise<ActionResult> {
  const user = await requireSuperadmin();
  const res = await approveBillingAdjustment(commandDb, { requestId: id, adminUserId: user.id, decisionReason: input.decisionReason?.trim() || undefined });
  revalidatePath("/command/money");
  if (!res.ok) {
    return { ok: false, error: res.reason === "stale" ? "The exchange charge changed since this request was raised — it has been withdrawn. No credit was made." : res.reason === "not_open" ? "This request has already been decided." : "Could not approve." };
  }
  return { ok: true };
}

export async function declineBillingAdjustmentAction(id: string, input: { decisionReason?: string }): Promise<ActionResult> {
  const user = await requireSuperadmin();
  const res = await declineBillingAdjustment(commandDb, { requestId: id, adminUserId: user.id, decisionReason: input.decisionReason?.trim() || undefined });
  revalidatePath("/command/money");
  if (!res.ok) return { ok: false, error: res.reason === "not_open" ? "This request has already been decided." : "Could not decline." };
  return { ok: true };
}

export async function requestInfoBillingAdjustmentAction(id: string, input: { decisionReason?: string }): Promise<ActionResult> {
  const user = await requireSuperadmin();
  const res = await requestInfoBillingAdjustment(commandDb, { requestId: id, adminUserId: user.id, decisionReason: input.decisionReason?.trim() || undefined });
  revalidatePath("/command/money");
  if (!res.ok) return { ok: false, error: res.reason === "not_open" ? "This request is no longer pending." : "Could not update." };
  return { ok: true };
}
