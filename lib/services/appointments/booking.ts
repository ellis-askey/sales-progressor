import type { AppointmentPlatform, AppointmentStatus } from "@prisma/client";
import { check, recipient, type Access, type DB } from "./access";
import { issue, record, revoke, seal, type Audit, type Request } from "./records";
import { attendance, meeting, reserve, type Rules } from "./slots";

type Current = { appointmentId: string };
type Hold = {
  action: "hold";
  start: Date;
  platform: AppointmentPlatform;
  contactId: string;
  appointmentId?: string;
};
export type BookingChange =
  | Hold
  | { action: "invite"; contactId: string; digest: string }
  | { action: "skip" }
  | (Current &
      (
        | { action: "reissue"; digest: string }
        | { action: "delivery"; grantId: string; accepted: boolean }
        | { action: "confirm"; slot: string; link: string; question?: string; reconciled?: boolean }
        | { action: "expire_hold" | "fail_hold" | "unknown"; slot: string; question?: string }
        | { action: "cancel" | "withdraw" | "expire_offer" | "restore" }
        | { action: "outcome"; day: string | null; actualStartAt?: Date }
      ));

const open: AppointmentStatus[] = ["invited", "reserving", "booked", "not_required"];

export async function booking(
  db: DB,
  access: Access,
  audit: Audit,
  cmd: Request & BookingChange,
  rules: Rules,
  now: Date,
) {
  const b = access.binding;
  if (cmd.action === "skip" || cmd.action === "invite" || (cmd.action === "hold" && !cmd.appointmentId)) {
    check(cmd.version === 0, "stale");
    const occupied = await db.appointment.findFirst({
      where: {
        transactionId: b.transactionId,
        side: b.side,
        buyerRoundId: b.buyerRoundId,
        kind: b.kind,
        status: { in: open },
      },
      select: { id: true },
    });
    check(!occupied, "busy");
    if (cmd.action !== "skip") await recipient(db, access, cmd.contactId, cmd.action === "invite");
    const row = await db.appointment.create({
      data: {
        ...b,
        contactId: cmd.action === "skip" ? null : cmd.contactId,
        status: cmd.action === "skip" ? "not_required" : cmd.action === "invite" ? "invited" : "reserving",
        policySnapshot: {
          zone: rules.zone,
          durationMin: rules.durationMin,
          beforeMin: rules.beforeMin,
          afterMin: rules.afterMin,
          dailyLimit: rules.dailyLimit,
        },
      },
    });
    if (cmd.action === "skip") return record(db, audit, row, "video_skipped");
    if (cmd.action === "invite") {
      const grant = await issue(db, row.id, cmd.digest, now, rules.linkMin);
      return record(db, audit, row, "invitation_created", { grantId: grant.id });
    }
    const held = await reserve(db, row.id, b.hostUserId, cmd.start, cmd.platform, rules, now);
    return record(db, audit, row, "hold_placed", { occurrenceId: held.id });
  }

  const id = cmd.appointmentId;
  check(id, "invalid");
  const row = await db.appointment.findFirst({
    where: { id, ...b },
    select: {
      status: true,
      version: true,
      contactId: true,
      reviewRequiredAt: true,
      occurrences: {
        where: { state: { in: ["held", "confirmed", "closed"] } },
        select: { id: true, state: true, startsAt: true, endsAt: true, holdExpiresAt: true, zone: true },
      },
      grants: {
        where: { purpose: "book", consumedAt: null, revokedAt: null },
        select: { id: true, expiresAt: true, firstSentAt: true },
      },
    },
  });
  check(row, "denied");
  check(row.version === cmd.version, "stale");
  if (row.reviewRequiredAt) {
    const reason = await db.appointmentEvent.findUnique({
      where: { appointmentId_revision: { appointmentId: id, revision: row.version } },
      select: { reasonCode: true },
    });
    check(
      (cmd.action === "fail_hold" ||
        (cmd.action === "confirm" && cmd.reconciled && audit.actor === "system")) &&
        reason?.reasonCode === "provider_unknown",
      "review",
    );
  }
  const live = row.occurrences.find((x) => x.state === "confirmed");
  const held = row.occurrences.find((x) => x.state === "held");
  const closed = row.occurrences.find((x) => x.state === "closed");
  const grant = row.grants[0];
  const eligible = !!grant && grant.expiresAt > now;
  const save = (status: AppointmentStatus, reviewRequiredAt: Date | null = null) =>
    db.appointment.update({
      where: { id, version: row.version, ...b },
      data: {
        status,
        reviewRequiredAt,
        version: { increment: 1 },
        ...((cmd.action === "confirm" || (cmd.action === "unknown" && !live)) && cmd.question !== undefined
          ? { questionCiphertext: cmd.question ? seal("question:" + id, cmd.question) : null }
          : {}),
      },
    });
  if (cmd.action === "restore") {
    check(row.status === "not_required", "invalid");
    return record(db, audit, await save("withdrawn"), "video_restored");
  }
  if (cmd.action === "withdraw" || cmd.action === "expire_offer") {
    check(row.status === "invited" && grant && (cmd.action === "withdraw" || !eligible), "invalid");
    await revoke(db, id, now);
    return record(
      db,
      audit,
      await save("withdrawn"),
      cmd.action === "withdraw" ? "invitation_withdrawn" : "invitation_expired",
      { grantId: grant.id },
    );
  }
  if (cmd.action === "cancel") {
    check(live && !held && now < live.endsAt, "invalid");
    await revoke(db, id, now);
    await db.appointmentOccurrence.update({
      where: { id: live.id, appointmentId: id },
      data: { state: "cancelled", joinLinkCiphertext: null },
    });
    return record(db, audit, await save("cancelled"), "cancelled", { occurrenceId: live.id });
  }
  if (cmd.action === "outcome") {
    const slot = live ?? closed;
    check(slot && !held && slot.startsAt <= now && (cmd.day !== null || slot.endsAt <= now), "invalid");
    const when = attendance(cmd.day, cmd.actualStartAt, slot.zone, now);
    await revoke(db, id, now);
    await db.appointmentOccurrence.update({
      where: { id: slot.id, appointmentId: id },
      data: { ...when, state: "closed", outcomeRecordedAt: now, joinLinkCiphertext: null },
    });
    const status = when.attendedOn ? "completed" : "no_show";
    return record(db, audit, await save(status), closed ? "outcome_corrected" : status, {
      occurrenceId: slot.id,
      ...when,
    });
  }
  if (cmd.action === "expire_hold" || cmd.action === "fail_hold" || cmd.action === "unknown") {
    check(held && held.id === cmd.slot, "stale");
    if (cmd.action === "unknown") {
      // An ambiguous provider result keeps both intervals protected. Only a
      // reconciled failure may discard this candidate.
      await revoke(db, id, now);
      return record(db, audit, await save(row.status, now), "review_required", {
        occurrenceId: held.id,
        reasonCode: "provider_unknown",
      });
    }
    const expired = cmd.action === "expire_hold";
    check(!expired || held.holdExpiresAt <= now, "invalid");
    await db.appointmentOccurrence.update({
      where: { id: held.id, appointmentId: id },
      data: { state: expired ? "expired" : "failed" },
    });
    if (!eligible && grant) await revoke(db, id, now);
    const status = live ? "booked" : eligible ? "invited" : "abandoned";
    return record(db, audit, await save(status), expired ? "hold_expired" : "hold_failed", {
      occurrenceId: held.id,
    });
  }
  check(row.contactId, "recipient");
  await recipient(db, access, row.contactId, cmd.action === "reissue" || cmd.action === "delivery");
  if (cmd.action === "reissue") {
    check(row.status === "invited" && grant, "invalid");
    await revoke(db, id, now);
    const replacement = await issue(db, id, cmd.digest, now, rules.linkMin);
    return record(db, audit, await save("invited"), "invitation_reissued", { grantId: replacement.id });
  }
  if (cmd.action === "delivery") {
    check(row.status === "invited" && eligible && grant.id === cmd.grantId && !grant.firstSentAt, "stale");
    if (cmd.accepted)
      await db.appointmentGrant.update({
        where: { id: grant.id, appointmentId: id },
        data: { firstSentAt: now },
      });
    return record(db, audit, await save("invited"), cmd.accepted ? "delivery_accepted" : "delivery_failed", {
      grantId: grant.id,
    });
  }
  if (cmd.action === "hold") {
    check(
      cmd.contactId === row.contactId &&
        !held &&
        (live ? live.startsAt > now && +cmd.start !== +live.startsAt : row.status === "invited" && eligible),
      "invalid",
    );
    const candidate = await reserve(db, id, b.hostUserId, cmd.start, cmd.platform, rules, now);
    return record(db, audit, await save(live ? "booked" : "reserving"), "hold_placed", {
      occurrenceId: candidate.id,
    });
  }
  check(cmd.action === "confirm" && held && held.id === cmd.slot, "stale");
  check(
    (now < held.holdExpiresAt ||
      (cmd.reconciled && audit.actor === "system" && row.reviewRequiredAt && now < held.startsAt)) &&
      (!live || now < live.startsAt),
    "expired",
  );
  const link = meeting(held.id, cmd.link);
  if (live)
    await db.appointmentOccurrence.update({
      where: { id: live.id, appointmentId: id },
      data: { state: "superseded", joinLinkCiphertext: null },
    });
  await db.appointmentOccurrence.update({
    where: { id: held.id, appointmentId: id },
    data: { state: "confirmed", confirmedAt: now, joinLinkCiphertext: link },
  });
  if (grant)
    await db.appointmentGrant.update({
      where: { id: grant.id, appointmentId: id },
      data: { consumedAt: now },
    });
  await revoke(db, id, now);
  return record(db, audit, await save("booked"), live ? "rescheduled" : "booked", { occurrenceId: held.id });
}
