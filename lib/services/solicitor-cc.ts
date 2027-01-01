// Per-agency solicitor CC resolution (Fix 1, 2026-09-13).
//
// A solicitor handler (SolicitorContact) is a SHARED directory row. Its assistant
// / CC email has two possible sources with a strict precedence:
//
//   1. The solicitor's OWN value — SolicitorContact.secondaryEmail, set by the
//      solicitor in their own portal. This is GOSPEL: when present it is used for
//      EVERY agency, always, and an agency cannot override it. Keeping it current
//      is the solicitor's responsibility.
//   2. Otherwise, the AGENCY's own override — SolicitorContactAgencyOverride,
//      private to that agency and never seen or changed by another agency.
//   3. Otherwise, no CC.
//
// This closes the shared-directory cross-agency issue: an agency's CC edit only
// ever touches its own override row, so it can never change another agency's
// (or the solicitor's) CC. Every send path resolves through here.

import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

export type SolicitorCcSource = "solicitor" | "agency" | "none";

function clean(v: string | null | undefined): string | null {
  const t = v?.trim().toLowerCase();
  return t ? t : null;
}

/**
 * Resolve the CC email to use for a handler when sending on behalf of `agencyId`.
 * Precedence: solicitor's own value (gospel) → this agency's override → none.
 */
export async function resolveSolicitorCc(
  handler: { id: string; secondaryEmail: string | null } | null | undefined,
  agencyId: string | null | undefined,
): Promise<string | null> {
  if (!handler) return null;
  const gospel = clean(handler.secondaryEmail);
  if (gospel) return gospel;
  if (!agencyId) return null;
  try {
    const override = await prisma.solicitorContactAgencyOverride.findUnique({
      where: { agencyId_solicitorContactId: { agencyId, solicitorContactId: handler.id } },
      select: { secondaryEmail: true },
    });
    return clean(override?.secondaryEmail);
  } catch (err) {
    // Forward-compatible safety: if the override table is not present yet (the
    // migration applies on deploy, and a local dev DB may run this code first),
    // degrade to "no override" — identical to today's behaviour — rather than
    // throwing on a live send path. Any other error still surfaces.
    if ((err as { code?: string })?.code === "P2021") return null;
    throw err;
  }
}

/** CC-array form for `cc:` on a send. Precedence via resolveSolicitorCc. */
export async function solicitorCcForAgency(
  handler: { id: string; secondaryEmail: string | null } | null | undefined,
  agencyId: string | null | undefined,
): Promise<string[] | undefined> {
  const cc = await resolveSolicitorCc(handler, agencyId);
  return cc ? [cc] : undefined;
}

/**
 * UI helper: what CC applies for this agency, its source, and whether the agent
 * may edit it. When the solicitor has set their own gospel value, the agent sees
 * it read-only ("set by the solicitor"); otherwise the agent edits their agency's
 * own override.
 */
export async function getSolicitorCcForEditing(
  handler: { id: string; secondaryEmail: string | null },
  agencyId: string | null | undefined,
): Promise<{ source: SolicitorCcSource; value: string | null; editable: boolean }> {
  const gospel = clean(handler.secondaryEmail);
  if (gospel) return { source: "solicitor", value: gospel, editable: false };
  if (!agencyId) return { source: "none", value: null, editable: false };
  try {
    const override = await prisma.solicitorContactAgencyOverride.findUnique({
      where: { agencyId_solicitorContactId: { agencyId, solicitorContactId: handler.id } },
      select: { secondaryEmail: true },
    });
    return { source: "agency", value: clean(override?.secondaryEmail), editable: true };
  } catch (err) {
    if ((err as { code?: string })?.code === "P2021") return { source: "agency", value: null, editable: true };
    throw err;
  }
}

/**
 * Set (or clear) an agency's own CC override for a handler. No-ops the write when
 * the solicitor has a gospel value set (the agency value would never be used), so
 * we don't store misleading data — the caller should surface that to the agent.
 * Returns the value stored (or null), or throws GOSPEL_SET if blocked.
 */
export const SOLICITOR_CC_GOSPEL_SET = "SOLICITOR_CC_GOSPEL_SET";

export async function setAgencySolicitorCc(
  handler: { id: string; secondaryEmail: string | null },
  agencyId: string,
  secondaryEmail: string | null,
  db: Pick<Prisma.TransactionClient, "solicitorContactAgencyOverride"> = prisma,
): Promise<string | null> {
  if (clean(handler.secondaryEmail)) {
    // The solicitor's own value is gospel — an agency override can't apply.
    throw new Error(SOLICITOR_CC_GOSPEL_SET);
  }
  const value = clean(secondaryEmail);
  await db.solicitorContactAgencyOverride.upsert({
    where: { agencyId_solicitorContactId: { agencyId, solicitorContactId: handler.id } },
    create: { agencyId, solicitorContactId: handler.id, secondaryEmail: value },
    update: { secondaryEmail: value },
  });
  return value;
}

// ── Full per-agency handler override (name / phone / email) ──────────────────
// Extends the CC override above to the handler's own details. A SolicitorContact
// is a SHARED row; this lets an agency keep its OWN variation of a handler's
// name / phone / email for its files, private to it, without changing the shared
// row for everyone else. The agency's value wins where set, else the shared
// value. When the SOLICITOR next saves their own details in their portal the
// overrides are CLEARED (see clearAgencyHandlerDetailOverrides), so the solicitor
// stays gospel. Always resolve against the SALE's agencyId (the owning agency),
// so a progression business editing on an agency's behalf writes that agency's
// row — same ownership rule as the CC override and the send paths.

// name/phone/email are optional so any send/display select can resolve — some
// selects omit phone (sends) or name (the confirmation digest, which greets by
// firm). A missing field reads as null; the effective name defaults to "".
export type HandlerDetailInput = { id: string; name?: string | null; phone?: string | null; email?: string | null; secondaryEmail: string | null };
export type ResolvedSolicitorContact = { id: string; name: string; phone: string | null; email: string | null; secondaryEmail: string | null };

function trimOrNull(v: string | null | undefined): string | null {
  const s = v?.trim();
  return s ? s : null;
}
// Forward-compatible: the name/phone/email columns land on deploy, so tolerate a
// missing table (P2021) or column (P2022) by degrading to the shared values —
// identical to today's behaviour — rather than throwing on a live read path.
function isMissingColumn(err: unknown): boolean {
  const code = (err as { code?: string })?.code;
  return code === "P2021" || code === "P2022";
}

/**
 * Resolve a handler's EFFECTIVE details for an agency's files: the agency's own
 * variation (name/phone/email) where set, else the shared SolicitorContact value.
 * secondaryEmail follows the CC precedence (solicitor gospel → agency → none).
 * Call with the SALE's agencyId.
 */
export async function resolveSolicitorContactForAgency(
  handler: HandlerDetailInput | null | undefined,
  agencyId: string | null | undefined,
): Promise<ResolvedSolicitorContact | null> {
  if (!handler) return null;
  const secondaryEmail = await resolveSolicitorCc(handler, agencyId);
  const base: ResolvedSolicitorContact = { id: handler.id, name: handler.name ?? "", phone: trimOrNull(handler.phone), email: trimOrNull(handler.email), secondaryEmail };
  if (!agencyId) return base;
  try {
    const o = await prisma.solicitorContactAgencyOverride.findUnique({
      where: { agencyId_solicitorContactId: { agencyId, solicitorContactId: handler.id } },
      select: { name: true, phone: true, email: true },
    });
    if (!o) return base;
    return {
      id: handler.id,
      name: trimOrNull(o.name) ?? handler.name ?? "",
      phone: trimOrNull(o.phone) ?? trimOrNull(handler.phone),
      email: trimOrNull(o.email) ?? trimOrNull(handler.email),
      secondaryEmail,
    };
  } catch (err) {
    if (isMissingColumn(err)) return base;
    throw err;
  }
}

/**
 * Batch form for lists (directory / partner pages): one override query for all
 * handlers, merged in memory. Returns a map keyed by handler id.
 */
export async function resolveSolicitorContactsForAgency(
  handlers: HandlerDetailInput[],
  agencyId: string | null | undefined,
): Promise<Map<string, ResolvedSolicitorContact>> {
  const out = new Map<string, ResolvedSolicitorContact>();
  let overrides = new Map<string, { name: string | null; phone: string | null; email: string | null; secondaryEmail: string | null }>();
  if (agencyId && handlers.length) {
    try {
      const rows = await prisma.solicitorContactAgencyOverride.findMany({
        where: { agencyId, solicitorContactId: { in: handlers.map((h) => h.id) } },
        select: { solicitorContactId: true, name: true, phone: true, email: true, secondaryEmail: true },
      });
      overrides = new Map(rows.map((r) => [r.solicitorContactId, r]));
    } catch (err) {
      if (!isMissingColumn(err)) throw err;
    }
  }
  for (const h of handlers) {
    const o = overrides.get(h.id);
    // CC gospel: the solicitor's own secondaryEmail wins; else this agency's override.
    const cc = clean(h.secondaryEmail) ?? clean(o?.secondaryEmail);
    out.set(h.id, {
      id: h.id,
      name: trimOrNull(o?.name) ?? h.name ?? "",
      phone: trimOrNull(o?.phone) ?? trimOrNull(h.phone),
      email: trimOrNull(o?.email) ?? trimOrNull(h.email),
      secondaryEmail: cc,
    });
  }
  return out;
}

/**
 * Set (or clear) an agency's own name/phone/email variation for a handler.
 * An undefined field is left untouched; a blank/empty one clears that override
 * (falls back to the shared value). Does NOT touch the shared SolicitorContact.
 * `agencyId` must be the SALE's agency (derived by the caller).
 */
export async function setAgencyHandlerDetails(
  handlerId: string,
  agencyId: string,
  fields: { name?: string | null; phone?: string | null; email?: string | null },
  db: Pick<Prisma.TransactionClient, "solicitorContactAgencyOverride"> = prisma,
): Promise<void> {
  const data: { name?: string | null; phone?: string | null; email?: string | null } = {};
  if (fields.name !== undefined) data.name = trimOrNull(fields.name);
  if (fields.phone !== undefined) data.phone = trimOrNull(fields.phone);
  if (fields.email !== undefined) data.email = clean(fields.email);
  await db.solicitorContactAgencyOverride.upsert({
    where: { agencyId_solicitorContactId: { agencyId, solicitorContactId: handlerId } },
    create: { agencyId, solicitorContactId: handlerId, ...data },
    update: data,
  });
}

/**
 * Clear EVERY agency's override for the given handler fields — called when the
 * solicitor saves their own details in their portal, so their fresh value becomes
 * gospel again for all agencies. Pass `fields` to clear ONLY the fields the
 * solicitor actually changed (an untouched field keeps each agency's correction,
 * since the solicitor leaving it means it was already right); omit `fields` to
 * clear all three. secondaryEmail (CC) overrides are always left intact, since CC
 * has its own gospel precedence.
 */
export async function clearAgencyHandlerDetailOverrides(
  handlerId: string,
  fields: { name?: boolean; phone?: boolean; email?: boolean } = { name: true, phone: true, email: true },
): Promise<void> {
  const data: { name?: null; phone?: null; email?: null } = {};
  if (fields.name) data.name = null;
  if (fields.phone) data.phone = null;
  if (fields.email) data.email = null;
  if (Object.keys(data).length === 0) return;
  try {
    await prisma.solicitorContactAgencyOverride.updateMany({
      where: { solicitorContactId: handlerId },
      data,
    });
  } catch (err) {
    if (isMissingColumn(err)) return;
    throw err;
  }
}

/**
 * Overlay a loaded transaction's vendor + purchaser solicitor contacts with the
 * SALE agency's own variations, in place, so every downstream display/send that
 * reads these relations sees the effective name/phone/email/secondaryEmail. Use
 * at the transaction load sites (the contacts must be selected with
 * id/name/phone/email/secondaryEmail). Returns the same object for chaining.
 */
export async function applyAgencySolicitorOverrides<
  T extends {
    agencyId: string;
    vendorSolicitorContact: HandlerDetailInput | null;
    purchaserSolicitorContact: HandlerDetailInput | null;
  },
>(tx: T): Promise<T> {
  const [v, p] = await Promise.all([
    resolveSolicitorContactForAgency(tx.vendorSolicitorContact, tx.agencyId),
    resolveSolicitorContactForAgency(tx.purchaserSolicitorContact, tx.agencyId),
  ]);
  if (tx.vendorSolicitorContact && v) {
    tx.vendorSolicitorContact.name = v.name;
    tx.vendorSolicitorContact.phone = v.phone;
    tx.vendorSolicitorContact.email = v.email;
    tx.vendorSolicitorContact.secondaryEmail = v.secondaryEmail;
  }
  if (tx.purchaserSolicitorContact && p) {
    tx.purchaserSolicitorContact.name = p.name;
    tx.purchaserSolicitorContact.phone = p.phone;
    tx.purchaserSolicitorContact.email = p.email;
    tx.purchaserSolicitorContact.secondaryEmail = p.secondaryEmail;
  }
  return tx;
}
