import { z } from "zod";
import { looksLikeBusiness } from "@/lib/contacts/business";
import { findContactConflict, phoneToCanonicalDigits } from "@/lib/contacts/dedupe";
import type { createSaleFlow } from "@/app/actions/transactions";

export class IntakeError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
export type SaleInput = Parameters<typeof createSaleFlow>[1];
const field = z
  .string()
  .trim()
  .max(350)
  .nullish()
  .transform((v) => v ?? "");
const price = z.union([z.number(), z.string()]).nullish();
const pro = z
  .object({
    firmId: field,
    contactId: field,
    name: field,
    handler: field,
    phone: field,
    email: field,
    referred: z.boolean().optional(),
    fee: price,
  })
  .nullish();
export const attachment = z.object({
  name: z.string().min(1).max(255),
  path: z.string().max(360),
  size: z
    .number()
    .int()
    .positive()
    .max(20 * 1024 * 1024),
  type: z.enum(["application/pdf", "image/jpeg", "image/png", "image/webp"]),
});
const slot = z.object({
  side: z.enum(["up", "down"]),
  kind: field,
  uid: field,
  sourceId: field,
  street: field,
  town: field,
  pc: field,
  agent: field,
  firm: field,
  email: field,
  phone: field,
  note: z.string().max(3000).nullish(),
  invite: z.boolean().optional(),
});
const data = z
  .object({
    street: field,
    town: field,
    pc: field,
    note: z.string().max(16000).nullish(),
    price,
    tenure: z.enum(["Freehold", "Leasehold"]),
    share: z.boolean().optional(),
    managed: z.boolean().optional(),
    sharedOwnership: z.boolean().optional(),
    provider: field,
    owner: field,
    lead: field,
    clientLead: field,
    basis: field,
    fixedFee: price,
    pctFee: price,
    vat: field,
    sellerLaw: pro,
    buyerLaw: pro,
    buyerBroker: pro,
    sellerBroker: pro,
    onward: z.boolean().optional(),
    sellerReceived: z.boolean().optional(),
    buyerReceived: z.boolean().optional(),
    links: z.array(slot).max(40).optional(),
    papers: z.array(attachment).max(30).optional(),
    memo: attachment.nullish(),
    picture: attachment.nullish(),
    checks: z.array(z.string()).optional(),
    ends: z.object({ up: z.boolean().optional(), down: z.boolean().optional() }).nullish(),
  })
  .passthrough();
export const submission = z.object({
  d: data,
  fund: z.enum(["Cash", "Mortgage", "Cash from a sale"]),
  out: z.boolean(),
  mail: z
    .object({ copies: z.record(z.string(), z.unknown()).optional() })
    .passthrough()
    .optional(),
});
export type Submission = z.infer<typeof submission>;
export type Professional = NonNullable<Submission["d"]["buyerLaw"]>;
export const money = (value: unknown, percent = false) => {
  if (value == null || value === "") return null;
  if (!(percent ? /^\d{1,3}(\.\d{1,3})?$/ : /^\d{1,10}(\.\d{1,2})?$/).test(String(value)))
    throw new IntakeError("Check the amount and try again.");
  const n = Number(value);
  if (percent && (n <= 0 || n > 100)) throw new IntakeError("Check the commission percentage.");
  return percent ? n : Math.round(n * 100);
};
const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const phoneOk = (v: string) => /^\+?[\s()\d.-]+$/.test(v) && /^\d{7,15}$/.test(phoneToCanonicalDigits(v) ?? "");
export function mapSale(state: Submission, clientId: string | undefined, userId: string) {
  const { d, fund, out } = state;
  const handover = !clientId && out;
  if (!d.street) throw new IntakeError("Enter the property address.");
  if (d.checks?.some((k) => d[k])) throw new IntakeError("Check the highlighted memo details.");
  if (
    (d.ends?.up && d.onward && !d.links?.some((n) => n.side === "up")) ||
    (d.ends?.down && fund === "Cash from a sale" && !d.links?.some((n) => n.side === "down"))
  )
    throw new IntakeError("Check both ends of the chain.");
  if (handover && !d.provider) throw new IntakeError("Choose a progressor.");
  const contacts: SaleInput["contacts"] = [];
  const recipients = new Map<string, unknown>();
  const used = new Set<string>();
  for (const side of ["seller", "buyer"]) {
    for (const suffix of ["", "2", "3", "4"]) {
      const key = side + suffix;
      const read = (k = "") => field.parse(d[key + k]);
      const who = read(),
        email = read("Email"),
        phone = read("Phone"),
        rep = read("Rep");
      if (!who && !phone && !email && !rep) continue;
      if (!who || (email && !emailOk(email)) || (phone && !phoneOk(phone)))
        throw new IntakeError("Check the " + side + "’s contact details.");
      const company = d[key + "Company"] ?? looksLikeBusiness(who);
      const person = { name: company && rep ? rep : who, phone, email };
      if (findContactConflict(person, contacts))
        throw new IntakeError("Check for repeated phone numbers or email addresses.");
      contacts.push({
        ...person,
        companyName: company ? who : undefined,
        roleType: side === "buyer" ? "purchaser" : "vendor",
      });
      if (!email) continue;
      const address = email.toLowerCase();
      if (!clientId && !handover && d[key + "Invite"] === true && !used.has(address)) {
        recipients.set(address, state.mail?.copies?.[[key, address, who].join("|")]);
      }
      used.add(address);
    }
  }
  const address = (v: { street: string; town: string; pc: string }) =>
    [v.street, v.town, v.pc].filter(Boolean).join(", ");
  const propertyAddress = address(d);
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const seen = new Set([norm(propertyAddress)]);
  const inviteIndexes: number[] = [];
  const stubs = (d.links ?? []).map((n, i) => {
    const linkTransactionId = n.kind === "file" ? n.sourceId || n.uid : null;
    const match = norm(address(n));
    if ((match && seen.has(match)) || (n.kind !== "unknown" && !match && !n.firm && !n.agent && !linkTransactionId))
      throw new IntakeError("Check the properties in the chain.");
    if (match) seen.add(match);
    if (n.phone && !phoneOk(n.phone)) throw new IntakeError("Check the chain agent’s phone number.");
    if (!linkTransactionId && n.invite) {
      const id = n.email.toLowerCase();
      if (!emailOk(n.email) || used.has(id))
        throw new IntakeError("Check each chain invitation has a separate email address.");
      inviteIndexes.push(i);
      used.add(id);
    }
    return {
      direction: n.side === "up" ? ("above" as const) : ("below" as const),
      stubPropertyAddress: address(n),
      stubAgencyName: n.firm,
      stubAgentName: n.agent,
      stubAgentEmail: n.email,
      stubAgentPhone: n.phone,
      stubNotes: n.note ?? "",
      linkTransactionId,
    };
  });
  const receiptCodes: ("VM2" | "PM2")[] = [];
  if (d.sellerReceived) receiptCodes.push("VM2");
  if (d.buyerReceived) receiptCodes.push("PM2");
  const buyer = fund === "Mortgage" ? d.buyerBroker : null;
  const onward = d.onward ? d.sellerBroker : null;
  const referral = (v?: Professional | null) => {
    if (clientId || !v?.referred) return null;
    const amount = money(v.fee);
    if (amount == null || amount > 999999999) throw new IntakeError("Check the referral fee.");
    return amount;
  };
  const fees = [referral(d.buyerLaw), referral(d.sellerLaw)];
  const assign = clientId ? d.clientLead : d.owner;
  const fixed = d.basis === "fixed";
  const input: SaleInput = {
    propertyAddress,
    purchasePrice: money(d.price),
    contacts,
    notes: d.note?.trim() || null,
    tenure: d.tenure === "Freehold" ? "freehold" : "leasehold",
    isShareOfFreehold: !!d.share,
    purchaseType: fund === "Cash" ? "cash_buyer" : fund === "Mortgage" ? "mortgage" : "cash_from_proceeds",
    progressedBy: clientId || handover ? "progressor" : "agent",
    clientAgencyId: clientId,
    progressionBusinessId: handover && d.provider !== "tsp" ? d.provider : null,
    assignToUserId: assign && assign !== userId ? assign : undefined,
    inHouseProgressorId: clientId || handover ? undefined : d.lead || null,
    agentFeeAmount: !clientId && fixed ? money(d.fixedFee) : null,
    agentFeePercent: !clientId && !fixed ? money(d.pctFee, true) : null,
    agentFeeIsVatInclusive: clientId ? null : d.vat === "inc",
    vendorSolicitorFirmId: d.sellerLaw?.firmId || null,
    vendorSolicitorContactId: d.sellerLaw?.contactId || null,
    purchaserSolicitorFirmId: d.buyerLaw?.firmId || null,
    purchaserSolicitorContactId: d.buyerLaw?.contactId || null,
    brokerFirmId: buyer?.firmId || null,
    brokerContactId: buyer?.contactId || null,
    onwardBrokerFirmId: onward?.firmId || null,
    onwardBrokerContactId: onward?.contactId || null,
    purchaserBrokerReferral: !clientId && !!buyer?.referred,
    onwardBrokerReferral: !clientId && !!onward?.referred,
    brokerReferralFee: referral(buyer),
    onwardBrokerReferralFee: referral(onward),
    referredFirmId: fees[0] != null ? d.buyerLaw?.firmId : fees[1] != null ? d.sellerLaw?.firmId : null,
    referralFee: fees[0] ?? fees[1],
    photoStoragePath: d.picture?.path,
    chain: stubs.length ? { stubs, sendInvites: inviteIndexes.length > 0 } : undefined,
  };
  if (input.agentFeePercent && !input.purchasePrice)
    throw new IntakeError("Add a sale price to calculate commission.");
  return {
    input,
    recipients,
    receiptCodes,
    inviteIndexes,
    fees,
    professionals: [d.buyerLaw, d.sellerLaw, buyer, onward],
  };
}
