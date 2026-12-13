"use server";

// Growth → Inbox superadmin actions (Business OS Batch 6 §3.2). The ONLY
// write path out of a parked `uncertain` outreach submission: the founder
// attests to what the mailbox actually shows, with a recorded note. No
// automatic timeout may do this — see reconcileUncertainSends.

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { hasSuperAdminPowers } from "@/lib/agent-session";
import { redirect } from "next/navigation";
import { commandDb } from "@/lib/command/prisma";
import { resolveUncertainSend, type UncertainResolution } from "@/lib/outreach/graph-dispatch";

async function requireSuperAdmin() {
  const session = await getServerSession(authOptions);
  if (!session?.user || !hasSuperAdminPowers(session)) redirect("/dashboard");
  return session;
}

export async function resolveUncertainSendAction(
  prospectEmailId: string,
  outcome: UncertainResolution["outcome"],
  note: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  await requireSuperAdmin();
  if (outcome !== "confirmed_sent" && outcome !== "confirmed_not_sent") {
    return { ok: false, error: "Unknown resolution." };
  }
  const res = await resolveUncertainSend(commandDb, prospectEmailId, { outcome, note });
  if (!res.ok) return res;
  revalidatePath("/command/growth");
  return { ok: true };
}
