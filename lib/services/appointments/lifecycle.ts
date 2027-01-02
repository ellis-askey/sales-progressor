import { authorize, check, type DB, type Target } from "./access";
import { identity, record, revoke } from "./records";
import type { Context } from "./index";

// Invoke in the same transaction, BEFORE the caller replaces a buyer,
// changes the operator/recipient or closes a sale. Scope each side separately.
// A review flag preserves capacity until an external change has been reconciled.
export async function retire(
  db: DB,
  context: Context,
  target: Target,
  reason: "relist" | "closed" | "transfer" | "contact_changed" | "on_hold" | "host_removed",
) {
  check(context.enabled === true, "disabled");
  check(reason !== "relist" || target.side === "purchaser", "invalid");
  const access = await authorize(db, context.session, target);
  const row = await db.appointment.findFirst({
    where: { ...access.binding, status: { in: ["booked", "reserving", "invited", "not_required"] } },
    select: { id: true, version: true, status: true, reviewRequiredAt: true },
  });
  if (!row) return;
  const audit = identity(access, {
    ...target,
    source: "lifecycle",
    version: row.version,
    requestId: `retire:${row.id}:${row.version}:${reason}`,
  });
  const [clock] = await db.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
  await revoke(db, row.id, clock.now);
  const suspended =
    reason === "on_hold" || reason === "transfer" || reason === "contact_changed" || reason === "host_removed";
  const review = !!row.reviewRequiredAt || (suspended && (row.status === "booked" || row.status === "reserving"));
  if (!review) {
    await db.appointmentOccurrence.updateMany({
      where: { appointmentId: row.id, state: { in: ["held", "confirmed"] } },
      data: { state: "cancelled", joinLinkCiphertext: null },
    });
  }
  const status = review ? row.status : row.status === "booked" ? "cancelled" : "withdrawn";
  const after = await db.appointment.update({
    where: { id: row.id, version: row.version, ...access.binding },
    data: { version: { increment: 1 }, status, reviewRequiredAt: review ? clock.now : null },
  });
  return record(
    db,
    audit,
    after,
    review
      ? "review_required"
      : status === "cancelled"
        ? "cancelled"
        : row.status === "not_required"
          ? "video_restored"
          : row.status === "reserving"
            ? "hold_failed"
            : "invitation_withdrawn",
    { reasonCode: reason },
  );
}
