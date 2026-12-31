import type { PrismaClient } from "@prisma/client";
import type { Session } from "next-auth";
import { check, type Access, type DB } from "./access";
import { locked, type DirectTarget } from "./direct";
import { connectedFlow } from "./test-boundary";

// Only for server-resolved grants, existing portal sessions and internal work.
// Resolve the stored host's current scope, then verify it again after the lock.
// This principal determines file visibility, never the recorded actor.
export async function hostScope(client: PrismaClient, id: string) {
  check(connectedFlow(), "disabled");
  const user = await client.user.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      email: true,
      firmName: true,
      role: true,
      agencyId: true,
      progressionBusinessId: true,
      progressionBusinessRole: true,
      isDemo: true,
      deactivatedAt: true,
      isInHouseProgressor: true,
    },
  });
  check(user && !user.deactivatedAt && !user.isDemo, "denied");
  return {
    user: { ...user, agencyId: user.agencyId ?? "", needsSignupCompletion: false, canViewAllFiles: false },
    expires: new Date().toISOString(),
  } satisfies Session;
}
export async function withAppointment<T>(
  client: PrismaClient,
  id: string,
  run: (db: DB, access: Access, target: DirectTarget, now: Date) => Promise<T>,
) {
  check(connectedFlow(), "disabled");
  const row = await client.appointment.findUnique({
    where: { id },
    select: { hostUserId: true, transactionId: true, side: true, buyerRoundId: true, contactId: true },
  });
  check(row?.hostUserId && row.contactId, "denied");
  const { hostUserId, ...target } = row;
  return locked(client, await hostScope(client, hostUserId), target, async (db, access, t, now) => {
    check(
      hostUserId === access.binding.hostUserId &&
        (await db.appointment.findFirst({
          where: { ...access.binding, id, contactId: t.contactId },
          select: { id: true },
        })),
      "denied",
    );
    return run(db, access, t, now);
  });
}
