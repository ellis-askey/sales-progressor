import { createHash, createHmac, randomBytes } from "node:crypto";
import type { AppointmentAction, AppointmentStatus } from "@prisma/client";
import { decryptSecret, encryptSecret } from "@/lib/security/token-crypto";
import { check, type Access, type DB, type Target } from "./access";

export type Request = Target & {
  requestId: string;
  version: number;
  source: "introduction" | "sale" | "hub" | "lifecycle" | "portal" | "booking_link" | "worker";
};

export function seal(scope: string, value: string) {
  return Buffer.from("v1:" + encryptSecret(JSON.stringify([scope, value])));
}

export function unseal(scope: string, data: Uint8Array) {
  const value = Buffer.from(data).toString();
  check(value.startsWith("v1:"), "invalid");
  const [owner, text] = JSON.parse(decryptSecret(value.slice(3)));
  check(owner === scope && typeof text === "string", "invalid");
  return text as string;
}

export type Receipt = {
  id: string;
  version: number;
  status: AppointmentStatus | null;
  occurrenceId: string | null;
  replay: boolean;
};

export function identity(access: Access, request: Request) {
  check(
    request.requestId?.length > 0 &&
      request.requestId.length <= 160 &&
      Number.isSafeInteger(request.version) &&
      request.version >= 0,
    "invalid",
  );
  const { transactionId, side, buyerRoundId } = access.binding;
  const requestKey = createHash("sha256")
    .update(JSON.stringify([access.staffId, transactionId, side, buyerRoundId, request.requestId]))
    .digest("hex");
  const key = process.env.ADMIN_TOTP_ENCRYPTION_KEY;
  check(key && /^[0-9a-f]{64}$/i.test(key), "disabled");
  // Hash the canonical command, including private fields, without writing
  // plaintext, recipient details or free-form client request IDs into history.
  const body = JSON.stringify(request, (_, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
      : value,
  );
  const requestDigest = createHmac("sha256", Buffer.from(key, "hex"))
    .update("appointment-request-v1:")
    .update(body)
    .digest();
  return {
    requestKey,
    requestDigest,
    source: request.source,
    actorUserId: ["booking_link", "portal", "worker"].includes(request.source) ? null : access.staffId,
    actor:
      request.source === "worker"
        ? ("system" as const)
        : request.source === "booking_link" || request.source === "portal"
          ? ("client" as const)
          : ("staff" as const),
  };
}
export type Audit = ReturnType<typeof identity>;

export async function replay(db: DB, access: Access, audit: Audit): Promise<Receipt | null> {
  const { transactionId, side, buyerRoundId } = access.binding;
  const event = await db.appointmentEvent.findFirst({
    where: {
      requestKey: audit.requestKey,
      actorUserId: audit.actorUserId,
      actor: audit.actor,
      OR: [{ appointment: access.binding }, { introState: { transactionId, side, buyerRoundId } }],
    },
    select: {
      requestDigest: true,
      appointmentId: true,
      introStateId: true,
      revision: true,
      occurrenceId: true,
      statusAfter: true,
    },
  });
  if (!event) return null;
  check(audit.requestDigest.equals(event.requestDigest), "stale");
  return {
    id: event.appointmentId ?? event.introStateId!,
    status: event.statusAfter,
    version: event.revision,
    occurrenceId: event.occurrenceId,
    replay: true,
  };
}

type Detail = {
  occurrenceId?: string;
  grantId?: string;
  reasonCode?: string;
  attendedOn?: Date | null;
  actualStartAt?: Date | null;
};
export async function record(
  db: DB,
  audit: Audit,
  parent: { id: string; version: number; status?: AppointmentStatus },
  action: AppointmentAction,
  detail: Detail = {},
): Promise<Receipt> {
  const status = parent.status ?? null;
  await db.appointmentEvent.create({
    data: {
      ...audit,
      ...detail,
      action,
      revision: parent.version,
      statusAfter: status,
      ...(status ? { appointmentId: parent.id } : { introStateId: parent.id }),
    },
  });
  return {
    id: parent.id,
    version: parent.version,
    status,
    occurrenceId: detail.occurrenceId ?? null,
    replay: false,
  };
}

// Only a digest reaches storage. The future delivery worker supplies the
// random token at the dispatch boundary. The command result never contains it.
export function newGrant() {
  const token = randomBytes(32).toString("base64url");
  return { token, digest: grantDigest(token) };
}
export function grantDigest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
export async function issue(
  db: DB,
  appointmentId: string,
  digest: string,
  now: Date,
  lifetimeMinutes: number,
  purpose: "book" | "manage" = "book",
) {
  check(
    /^[a-f0-9]{64}$/.test(digest) && Number.isSafeInteger(lifetimeMinutes) && lifetimeMinutes > 0,
    "invalid",
  );
  const latest = await db.appointmentGrant.findFirst({
    where: { appointmentId, purpose },
    orderBy: { generation: "desc" },
    select: { generation: true },
  });
  return db.appointmentGrant.create({
    data: {
      appointmentId,
      purpose,
      generation: (latest?.generation ?? 0) + 1,
      tokenDigest: Buffer.from(digest, "hex"),
      issuedAt: now,
      expiresAt: new Date(now.getTime() + lifetimeMinutes * 60_000),
    },
    select: { id: true },
  });
}
export function revoke(db: DB, appointmentId: string, now: Date) {
  return db.appointmentGrant.updateMany({
    where: { appointmentId, revokedAt: null, consumedAt: null },
    data: { revokedAt: now },
  });
}
