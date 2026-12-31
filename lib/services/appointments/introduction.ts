import type { Access, DB } from "./access";
import { check } from "./access";
import { record, seal, unseal, type Audit, type Request } from "./records";

export type IntroductionChange =
  | { action: "intro_skipped" }
  | { action: "intro_restored" }
  | { action: "round_notes_updated"; text: string };

function scope(access: Access) {
  const { transactionId, side, buyerRoundId } = access.binding;
  return { transactionId, side, buyerRoundId };
}

// This only projects the new side state. The existing drawer owns the original
// notes and completion. Empty replacement notes must never fall back to them.
export async function readIntroduction(db: DB, access: Access) {
  const row = await db.introductionSideState.findFirst({ where: scope(access) });
  const completedAt = access.introductionAt;
  const skippedAt = completedAt ? null : (row?.skippedAt ?? null);
  const notes = access.replacement
    ? {
        text: row?.roundNotesCiphertext
          ? unseal("round:" + access.binding.buyerRoundId, row.roundNotesCiphertext)
          : "",
        updatedAt: row?.roundNotesUpdatedAt ?? null,
      }
    : null;
  return { version: row?.version ?? 0, completedAt, skippedAt, replacementNotes: notes };
}

export async function changeIntroduction(
  db: DB,
  access: Access,
  audit: Audit,
  input: Request & IntroductionChange,
  now: Date,
) {
  const where = scope(access);
  const old = await db.introductionSideState.findFirst({
    where,
    select: { id: true, version: true, skippedAt: true },
  });
  check((old?.version ?? 0) === input.version, "stale");
  let patch;
  if (input.action === "round_notes_updated") {
    check(access.replacement && typeof input.text === "string" && input.text.length <= 20000, "invalid");
    patch = {
      roundNotesUpdatedAt: now,
      roundNotesCiphertext: input.text ? seal("round:" + where.buyerRoundId, input.text) : null,
    };
  } else {
    check(!access.introductionAt && (input.action === "intro_restored") === !!old?.skippedAt, "invalid");
    patch = { skippedAt: input.action === "intro_skipped" ? now : null };
  }
  const parent = old
    ? await db.introductionSideState.update({
        where: { id: old.id, version: old.version, ...where },
        data: { ...patch, version: { increment: 1 } },
      })
    : await db.introductionSideState.create({ data: { ...where, ...patch } });
  return record(db, audit, parent, input.action);
}
