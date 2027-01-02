import { testFile } from "./pilot";
import { getAccessScope } from "@/lib/security/access-scope";
import { pilot, pilotRecipient, pilotUser } from "./pilot";
import type { Session } from "next-auth";
import type { MilestoneSide, Prisma } from "@prisma/client";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";

export type DB = Prisma.TransactionClient;
export type Target = { transactionId: string; side: MilestoneSide; buyerRoundId: string | null };
export type Problem =
  | "disabled"
  | "denied"
  | "stale"
  | "invalid"
  | "recipient"
  | "busy"
  | "limit"
  | "expired"
  | "review";

export class AppointmentError extends Error {
  constructor(readonly code: Problem) {
    super(code);
  }
}
export function check(ok: unknown, code: Problem): asserts ok {
  if (!ok) throw new AppointmentError(code);
}

const userFields = {
  id: true,
  role: true,
  agencyId: true,
  progressionBusinessId: true,
  progressionBusinessRole: true,
  isDemo: true,
  deactivatedAt: true,
  isInHouseProgressor: true,
} as const;

// Called inside one interactive transaction. Resolve permission before taking a
// lock, then derive ownership again from locked rows, including on retries.
export async function authorize(db: DB, session: Session, target: Target) {
  if (pilot()) check(testFile(target.transactionId), "denied");
  const scope = getAccessScope(session);
  const u = session.user;
  check(
    !u.viewAsOperatorId &&
      !u.demoSandboxTransactionIds &&
      !u.needsSignupCompletion &&
      scope.kind !== "demo" &&
      scope.kind !== "platform" &&
      u.role !== "viewer",
    "denied",
  );
  check(
    target.side === "vendor"
      ? target.buyerRoundId === null
      : target.side === "purchaser" && !!target.buyerRoundId,
    "invalid",
  );
  const where = scopeOwnershipWhere(scope, target.transactionId);
  const visible = await db.propertyTransaction.findFirst({ where, select: { id: true } });
  check(visible && visible.id === target.transactionId, "denied");
  await db.$queryRaw`SELECT id FROM "PropertyTransaction" WHERE id = ${visible.id} FOR UPDATE`;
  const sale = await db.propertyTransaction.findFirst({
    where,
    select: {
      id: true,
      agencyId: true,
      agentUserId: true,
      assignedUserId: true,
      status: true,
      heldPendingCardAt: true,
      serviceType: true,
      progressedBy: true,
      progressionBusinessId: true,
      progressionBusiness: { select: { isTsp: true } },
      isDemo: true,
      agency: { select: { inHouseProgressionEnabled: true } },
      introCallVendorCompletedAt: true,
      introCallPurchaserCompletedAt: true,
      activeBuyerRoundId: true,
    },
  });
  check(sale && !sale.isDemo && sale.status === "active" && !sale.heldPendingCardAt, "denied");
  const agency = sale.serviceType === "self_managed";
  if (pilot()) check(agency && sale.agencyId === u.agencyId, "denied");
  check(
    agency
      ? sale.progressedBy === "agent" && !sale.progressionBusinessId
      : sale.progressedBy === "progressor",
    "denied",
  );
  const businessId = !agency && !sale.progressionBusiness?.isTsp ? sale.progressionBusinessId : null;
  const operator = agency ? "agency" : businessId ? "independent" : "tsp";
  const hostUserId = sale.assignedUserId ?? (agency ? sale.agentUserId : null);
  check(hostUserId && u.id, "denied");
  if (pilot()) check(pilotUser(hostUserId) && pilotUser(u.id), "denied");
  // Stable user order avoids mutual waits across sales. The host lock also
  // serialises day-limit checks, irrespective of the file or customer.
  await db.$queryRaw`SELECT id FROM "User" WHERE id IN (${hostUserId}, ${u.id}) ORDER BY id FOR UPDATE`;
  const members = await db.user.findMany({
    where: {
      id: { in: [u.id, hostUserId] },
      agencyId: agency ? sale.agencyId : null,
      progressionBusinessId: businessId,
      deactivatedAt: null,
      isDemo: false,
    },
    select: userFields,
  });
  const staff = members.find((member) => member.id === u.id);
  const host = members.find((member) => member.id === hostUserId);
  check(staff && host && staff.role === u.role, "denied");
  if (agency) {
    check(
      (host.role === "director" || host.role === "negotiator") &&
        (!sale.assignedUserId || (host.isInHouseProgressor && sale.agency.inHouseProgressionEnabled)),
      "denied",
    );
    check(
      staff.role === "director" ||
        (staff.role === "negotiator" && (staff.id === sale.agentUserId || staff.id === hostUserId)),
      "denied",
    );
  } else {
    check(host.role === "sales_progressor", "denied");
    check(
      staff.id === hostUserId ||
        (businessId
          ? staff.role === "sales_progressor" &&
            staff.progressionBusinessRole === "owner" &&
            u.progressionBusinessRole === "owner"
          : staff.role === "admin"),
      "denied",
    );
  }
  let replacement = false;
  if (target.side === "purchaser") {
    check(target.buyerRoundId && sale.activeBuyerRoundId === target.buyerRoundId, "stale");
    const round = await db.buyerRound.findFirst({
      where: { id: target.buyerRoundId, transactionId: sale.id, status: "active" },
      select: { roundNumber: true },
    });
    check(round && round.roundNumber > 0, "stale");
    replacement = round.roundNumber > 1;
  }
  return {
    binding: {
      transactionId: sale.id,
      side: target.side,
      buyerRoundId: target.buyerRoundId,
      operator: operator as "agency" | "independent" | "tsp",
      operatorBusinessId: businessId,
      operatorAgencyId: agency ? sale.agencyId : null,
      hostUserId,
      kind: "follow_up_video" as const,
    },
    staffId: staff.id,
    replacement,
    introductionAt:
      target.side === "vendor" ? sale.introCallVendorCompletedAt : sale.introCallPurchaserCompletedAt,
  };
}

export type Access = Awaited<ReturnType<typeof authorize>>;

export async function recipient(db: DB, { binding: b }: Access, id: string, forInvitation: boolean) {
  check(id, "recipient");
  const result = await db.$queryRaw<{ id: string; email: string | null }[]>`
    SELECT id,email FROM "Contact" WHERE id = ${id} AND "propertyTransactionId" = ${b.transactionId}
      AND "roleType"::text = ${b.side} AND "isPrincipal"
      AND "buyerRoundId" IS NOT DISTINCT FROM ${b.buyerRoundId}::text
      AND (NOT ${forInvitation} OR (NULLIF(trim(email),'') IS NOT NULL
        AND "emailBouncedAt" IS NULL AND "unsubscribedAt" IS NULL))
    FOR UPDATE`;
  check(result.length === 1 && (!pilot() || pilotRecipient(result[0].email)), "recipient");
}
