"use server";

import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/session";
import { hasAdminPowers } from "@/lib/agent-session";
import { prisma } from "@/lib/prisma";
import { recordAdminActionSafe } from "@/lib/command/audit/write";

// Toggle an agency's "connected to TSP" relationship — whether it may hand sales to
// TSP's own progression team and defaults to "send to us". The explicit per-agency
// marker that replaced the hardcoded legacy agency-name list. Superadmin/admin only.
export async function setAgencyConnectedToTspAction(input: {
  agencyId: string;
  value: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await requireSession();
  if (!hasAdminPowers(session)) {
    return { ok: false, error: "Forbidden" };
  }

  const agency = await prisma.agency.findUnique({
    where: { id: input.agencyId },
    select: { id: true, connectedToTsp: true },
  });
  if (!agency) return { ok: false, error: "Agency not found." };

  if (agency.connectedToTsp !== input.value) {
    await prisma.agency.update({
      where: { id: input.agencyId },
      data: { connectedToTsp: input.value },
    });
    await recordAdminActionSafe({
      adminUserId: session.user.id,
      action: "agency.connected_to_tsp.update",
      targetType: "agency",
      targetId: input.agencyId,
      beforeValue: { connectedToTsp: agency.connectedToTsp },
      afterValue: { connectedToTsp: input.value },
    });
  }

  revalidatePath(`/command/agency/${input.agencyId}`);
  return { ok: true };
}
