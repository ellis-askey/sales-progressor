import "server-only";
import type { Prisma, FeeVatTreatment } from "@prisma/client";
import type { Membership } from "@/lib/mcp/oauth/permissions";
import type { AccountPlan, PartnerChange } from "@/lib/mcp/actions/account-requests";
import { scopeTransactionWhere } from "@/lib/security/access-scope";
import { validateHandlerContact } from "@/lib/utils";
import { readFileViewMode } from "./agent";

type Operator = Membership & { id: string; firmName: string | null };
type Tx = Prisma.TransactionClient;
type Terms = { defaultReferralFeePence: number | null; defaultReferralFeeVat: FeeVatTreatment };
const terms = { defaultReferralFeePence: true, defaultReferralFeeVat: true } as const;
const contactFields = { id: true, name: true, phone: true, email: true } as const;
const contact = (row: { id: string; name: string; phone: string | null; email: string | null }) =>
  ({ handlerRef: row.id, name: row.name, phone: row.phone, email: row.email });
const rate = (t: Terms) => ({ feePence: t.defaultReferralFeePence, vat: t.defaultReferralFeeVat });
const format = (t: Terms) => {
  const fee = t.defaultReferralFeePence === null ? "No amount set" : "£" + (t.defaultReferralFeePence / 100).toFixed(2);
  return fee + (t.defaultReferralFeeVat === "inc" ? " including VAT" : " plus VAT");
};

function director(user: Operator) {
  if (user.role !== "director" || !user.agencyId || user.progressionBusinessId) throw new Error();
  return user.agencyId;
}

// The partner profile requires a matching sale, including the person's
// current All / Mine setting. Never use directory membership as file access.
async function linkedCases(db: Tx, user: Operator, firmRef: string, kind: "solicitor" | "broker", offset = 0) {
  const agencyId = director(user);
  const viewer = await db.user.findFirstOrThrow({ where: { id: user.id, agencyId, role: "director" },
    select: { agentPreferences: true } });
  const mine = readFileViewMode(viewer.agentPreferences) === "mine";
  const visible = scopeTransactionWhere({ kind: "agency", agencyIds: [agencyId],
    mcpFile: { id: user.id, owners: mine ? [] : null } });
  return db.propertyTransaction.findMany({
    where: { AND: [visible, !mine && user.firmName ? { agentUser: { firmName: user.firmName } } : {},
      kind === "solicitor" ? { OR: [{ vendorSolicitorFirmId: firmRef }, { purchaserSolicitorFirmId: firmRef }] }
        : { brokerFirmId: firmRef }] },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 26, skip: offset,
    select: { id: true, propertyAddress: true, status: true },
  });
}

const currentBroker = (db: Tx, agencyId: string) => db.agencyPreferredBroker.findUnique({
  where: { agencyId, brokerFirm: { isDemo: false } },
  select: { ...terms, id: true, updatedAt: true, brokerFirmId: true, brokerFirm: {
    select: { name: true, website: true, handlers: { where: { isDemo: false }, take: 1, select: contactFields } },
  } },
});
const recommendation = (db: Tx, agencyId: string, solicitorFirmId: string) =>
  db.agencyRecommendedSolicitor.findUnique({ where: { agencyId_solicitorFirmId: { agencyId, solicitorFirmId } },
    select: { id: true, updatedAt: true, ...terms } });
const firmNote = (db: Tx, agencyId: string, solicitorFirmId: string) =>
  db.agencyFirmNote.findUnique({ where: { agencyId_solicitorFirmId: { agencyId, solicitorFirmId } },
    select: { id: true, note: true, updatedAt: true } });

export async function readPartners(db: Tx, user: Operator, options: {
  solicitorRef?: string; brokerRef?: string; query?: string; offset?: number;
}) {
  const agencyId = director(user);
  const { solicitorRef, brokerRef, query, offset = 0 } = options;
  if ((solicitorRef && brokerRef) || ((solicitorRef || brokerRef) && query)) throw new Error();
  if (solicitorRef || brokerRef) {
    const files = await linkedCases(db, user, (solicitorRef ?? brokerRef)!, solicitorRef ? "solicitor" : "broker", offset);
    const cases = files.slice(0, 25).map(({ id, ...file }) => ({ saleRef: id, ...file }));
    const nextOffset = files.length > 25 ? offset + 25 : null;
    if (solicitorRef) {
      const firm = await db.solicitorFirm.findFirstOrThrow({ where: { id: solicitorRef, isDemo: false },
        select: { name: true, handlers: { where: { isDemo: false }, select: contactFields,
          orderBy: [{ name: "asc" }, { id: "asc" }], skip: offset, take: 26 } } });
      const chosen = await recommendation(db, agencyId, solicitorRef);
      return { firmRef: solicitorRef, name: firm.name, recommendation: chosen ? rate(chosen) : null,
        handlers: firm.handlers.slice(0, 25).map(contact),
        nextOffset: firm.handlers.length > 25 ? offset + 25 : nextOffset, cases,
        ...(files.length ? { privateAgencyNote: (await firmNote(db, agencyId, solicitorRef))?.note ?? null } : {}) };
    }
    const saved = await currentBroker(db, agencyId);
    if (saved?.brokerFirmId !== brokerRef) throw new Error();
    return { firmRef: brokerRef, cases, nextOffset };
  }
  const current = await currentBroker(db, agencyId);
  const chosen = await db.agencyRecommendedSolicitor.findMany({
    where: { agencyId, solicitorFirm: { isDemo: false, ...(query ? { name: { contains: query, mode: "insensitive" } } : {}) } },
    select: { ...terms, solicitorFirmId: true, solicitorFirm: { select: { name: true } } },
    orderBy: [{ solicitorFirm: { name: "asc" } }, { solicitorFirmId: "asc" }], skip: offset, take: 26,
  });
  return {
    preferredBroker: current ? { firmRef: current.brokerFirmId, name: current.brokerFirm.name, website: current.brokerFirm.website,
      contact: current.brokerFirm.handlers[0] ? contact(current.brokerFirm.handlers[0]) : null, ...rate(current) } : null,
    recommendedSolicitors: chosen.slice(0, 25).map(r => ({ firmRef: r.solicitorFirmId, name: r.solicitorFirm.name, ...rate(r) })),
    nextOffset: chosen.length > 25 ? offset + 25 : null,
  };
}

function safeWebsite(raw?: string) {
  if (!raw) return null;
  const url = new URL(/^https?:\/\//i.test(raw) ? raw : "https://" + raw);
  if (/^[a-z][a-z0-9+.-]*:(?!\/\/)/i.test(raw) || !/^https?:$/.test(url.protocol) || !url.hostname.includes(".") || url.username || url.password || url.search || url.hash)
    throw new Error();
  return raw;
}

export async function partnerPlan(db: Tx, user: Operator, input: PartnerChange): Promise<AccountPlan> {
  const agencyId = director(user);
  const p = input.partner;
  const rows: AccountPlan["rows"] = [];
  const paths: [string][] = [["/agent/partners"]];
  const fee = "feePence" in p ? { defaultReferralFeePence: p.feePence, defaultReferralFeeVat: p.vat } : null;
  function showChange(current: Terms | null) {
    rows.push({ label: "Current default", value: current ? format(current) : "None" },
      { label: "Proposed default", value: fee ? format(fee) : "Remove preference" },
      { label: "Existing sales", value: "Agreed referral fees stay as they are." });
  }
  const same = (current: Terms) => fee && current.defaultReferralFeePence === fee.defaultReferralFeePence &&
    current.defaultReferralFeeVat === fee.defaultReferralFeeVat;
  const details = (c: { name: string; phone: string | null; email: string | null }) =>
    [c.name, c.phone, c.email].filter(Boolean).join(" · ");

  if (p.action === "saveBroker" || p.action === "brokerFee" || p.action === "removeBroker") {
    const current = await currentBroker(db, agencyId);
    if (current) rows.push({ label: "Current broker", value: current.brokerFirm.name });
    if (p.action === "saveBroker") {
      if (current?.brokerFirmId !== p.replacingBrokerRef || validateHandlerContact(p.contact.phone, p.contact.email)) throw new Error();
      const website = safeWebsite(p.website);
      rows.push({ label: "New firm", value: p.firmName }, { label: "New contact", value: details(p.contact) });
      if (website) rows.push({ label: "Website", value: website });
      showChange(current);
      return {
        heading: current ? "Replace the preferred broker" : "Add the preferred broker", state: current, rows,
        apply: async () => {
          // As on Partners, a broker is a new record for this agency.
          const firm = await db.brokerFirm.create({ data: { name: p.firmName, website, handlers: { create: p.contact } } });
          const data = { brokerFirmId: firm.id, ...fee! };
          if (current) await db.agencyPreferredBroker.update({ where: { agencyId }, data });
          else await db.agencyPreferredBroker.create({ data: { agencyId, ...data } });
          return { paths };
        },
      };
    }
    if (!current || current.brokerFirmId !== p.firmRef || same(current)) throw new Error();
    showChange(current);
    paths.push(["/agent/partners/broker/" + current.brokerFirmId]);
    return {
      heading: fee ? "Change the broker referral fee" : "Remove the preferred broker", state: current, rows,
      apply: async () => {
        if (fee) await db.agencyPreferredBroker.update({ where: { agencyId }, data: fee });
        else await db.agencyPreferredBroker.delete({ where: { agencyId } });
        return { paths };
      },
    };
  }

  const add = p.action === "recommendSolicitor" ? p : null;
  if (add && (!!add.firmRef === !!add.firmName || !!add.handlerRef === !!add.contact)) throw new Error();
  const firm = p.firmRef ? await db.solicitorFirm.findFirstOrThrow({
    where: { id: p.firmRef, isDemo: false }, select: { id: true, name: true },
  }) : null;
  if (!firm && (!add?.firmName || !add.contact || await db.solicitorFirm.findFirst({
    where: { name: { equals: add.firmName, mode: "insensitive" } }, select: { id: true },
  }))) throw new Error();
  rows.push({ label: firm ? "Solicitor" : "New shared firm", value: firm?.name ?? add!.firmName! });
  if (firm) paths.push(["/agent/partners/solicitor/" + firm.id]);
  if (p.action === "solicitorNote") {
    if (!firm || !(await linkedCases(db, user, firm.id, "solicitor")).length) throw new Error();
    const key = { agencyId, solicitorFirmId: firm.id };
    const existing = await firmNote(db, agencyId, firm.id);
    if ((existing?.note ?? null) === p.note) throw new Error();
    rows.push({ label: "Visible to", value: "Your agency only" },
      { label: "Current note", value: existing?.note ?? "None" }, { label: "Proposed note", value: p.note ?? "Clear note" });
    return {
      heading: p.note ? "Save the private agency note" : "Clear the private agency note",
      state: { firm, existing }, rows,
      apply: async () => {
        const where = { agencyId_solicitorFirmId: key };
        if (p.note === null) await db.agencyFirmNote.delete({ where });
        else {
          const actor = await db.user.findFirstOrThrow({ where: { id: user.id, agencyId }, select: { email: true } });
          const data = { note: p.note, updatedById: user.id, updatedByEmail: actor.email };
          await db.agencyFirmNote.upsert({ where, create: { ...key, ...data }, update: data });
        }
        return { paths };
      },
    };
  }
  const current = firm ? await recommendation(db, agencyId, firm.id) : null;
  const selected = add?.handlerRef && firm ? await db.solicitorContact.findFirstOrThrow({
    where: { id: add.handlerRef, firmId: firm.id, isDemo: false }, select: contactFields,
  }) : null;
  if ((!add && !current) || (current && !add?.contact && same(current))) throw new Error();
  if (selected) rows.push({ label: "Use existing handler", value: details(selected) });
  if (add?.contact) {
    const { phone, email } = add.contact;
    if (validateHandlerContact(phone, email) || (firm && await db.solicitorContact.findFirst({
      where: { firmId: firm.id, isDemo: false, email: { equals: email, mode: "insensitive" } }, select: { id: true },
    }))) throw new Error();
    rows.push({ label: "Add a shared handler", value: details(add.contact) },
      { label: "Directory", value: "Other agencies can see this contact. Your referral fee stays private." });
  }
  showChange(current);
  return {
    heading: add ? "Recommend the solicitor" : fee ? "Change the solicitor referral fee" : "Remove the solicitor recommendation",
    state: { firm, current, selected }, rows,
    apply: async () => {
      const solicitorFirmId = firm?.id ?? (await db.solicitorFirm.create({ data: { name: add!.firmName! } })).id;
      if (add?.contact) await db.solicitorContact.create({ data: { firmId: solicitorFirmId, ...add.contact } });
      const key = { agencyId, solicitorFirmId };
      const where = { agencyId_solicitorFirmId: key };
      if (!fee) await db.agencyRecommendedSolicitor.delete({ where });
      else if (current) await db.agencyRecommendedSolicitor.update({ where, data: fee });
      else await db.agencyRecommendedSolicitor.create({ data: { ...key, ...fee } });
      return { paths };
    },
  };
}
