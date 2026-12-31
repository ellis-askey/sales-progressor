import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isAgentTheme } from "@/lib/agent/themes";
import { scopeTransactionWhere, type AccessScope } from "@/lib/security/access-scope";

// A setup check may time out or be skipped locally. Never use its tick as
// evidence that mail was sent or a sending address was actually verified.
export async function onboardingProgress(userId: string, agencyId: string,
  scope?: AccessScope, db: Prisma.TransactionClient = prisma) {
  // All checks scoped to the files this agent works: owned as agent OR
  // assigned to them as in-house progressor (founder, 2026-11-10 — a pure
  // progressor used to read hasSale=false forever and the onboarding nudge
  // never completed for them).
  const agentTxWhere = {
    OR: [{ agentUserId: userId }, { assignedUserId: userId }],
    agencyId,
    ...(scope ? { AND: [scopeTransactionWhere(scope), { isDemo: false }] } : {}),
    status: { not: "draft" as const },
  };

  const [activeTxCount, contactWithDetails, contactWithEmail, verifiedEmail, user, firstTx, verifiedDomainCount, inboundConnectionCount] =
    await Promise.all([
      db.propertyTransaction.count({ where: agentTxWhere }),
      db.contact.count({
        where: {
          transaction: agentTxWhere,
          OR: [{ phone: { not: null } }, { email: { not: null } }],
        },
      }),
      db.contact.count({
        where: { transaction: agentTxWhere, email: { not: null } },
      }),
      db.userVerifiedEmail.count({
        where: { userId, status: "verified" },
      }),
      db.user.findUnique({ where: { id: userId }, select: { phone: true, agentPreferences: true, createdAt: true } }),
      db.propertyTransaction.findFirst({
        where: agentTxWhere,
        orderBy: { createdAt: "asc" },
        select: { id: true },
      }),
      // Agency sending domain authenticated (DKIM + SPF verified). Same "ready"
      // signal the Command Centre agency readiness view uses. Sender auto-adopts
      // the domain on verify, so a verified domain is the single source of truth.
      // Non-agency users (agencyId null) never match and stay false.
      db.verifiedDomain.count({ where: { agencyId: agencyId ?? "__none__", status: "verified" } }),
      // Email inbox connected: at least one OutlookConnection for this user. Drives
      // agents to link their inbox on the new /agent/account/connections page.
      db.outlookConnection.count({ where: { userId } }),
    ]);

  // Explicit theme choice: agentPreferences.theme must exist and be a valid theme.
  // agentPreferences: null means the user has never touched the picker.
  // After 14 days we stop requiring it — they've had ample time; default Sunset is fine.
  const THEME_GRACE_MS = 14 * 24 * 60 * 60 * 1000;
  const accountAgeMs = Date.now() - (user?.createdAt?.getTime() ?? Date.now());
  const prefs = user?.agentPreferences;
  const hasThemeSet = accountAgeMs > THEME_GRACE_MS || !!(
    prefs &&
    typeof prefs === "object" &&
    "theme" in prefs &&
    isAgentTheme((prefs as Record<string, unknown>).theme)
  );

  return {
    gracePassed: accountAgeMs > THEME_GRACE_MS, verifiedAddress: verifiedEmail > 0,
    progress: {
      hasThemeSet,
      hasSale:            activeTxCount > 0,
      hasContactDetails:  contactWithDetails > 0,
      hasContactEmail:    contactWithEmail > 0,
      hasVerifiedEmail:   verifiedEmail > 0 || accountAgeMs > THEME_GRACE_MS,
      hasPhone:           !!(user?.phone?.trim()),
      hasVerifiedSender:  verifiedDomainCount > 0,
      hasInboundConnected: inboundConnectionCount > 0,
    },
    firstTxId: firstTx?.id ?? null,
  };
}
