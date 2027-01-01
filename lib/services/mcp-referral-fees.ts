import "server-only";
import { z } from "zod";
import type { ReferralKind } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { scopeOwnershipWhere } from "@/lib/security/access-scope";
import { fileReply, FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { commercialFeeGateMessage } from "@/lib/mcp/preview-disclosure";
import { currentSale, reviewedState, reviewSaleChange, type SaleClient, type SaleDb, type SaleReview } from "./mcp-reviewed-sale";
import { checkSelection, directoryChoice } from "./professional-selection";
import { isBrokerEarned } from "./referrals";
import { logActivity } from "./activity";
import { saveReferralForScope } from "./mcp-sale-edit";
import { saveBrokerReferralForScope } from "./professional-assign";

export const referralSelection = z.object({
  saleRef: z.string().min(1),
  kind: z.enum(["solicitor", "buyer_broker", "onward_broker"]).default("solicitor")
    .describe("Solicitor on the current referral, current buyer’s broker or seller’s onward broker."),
}).strict();

export const referralChange = referralSelection.extend({
  feeInPounds: z.number().min(0).max(21474836.47).multipleOf(0.01).optional()
    .describe("Pounds, including pennies. Zero is a recorded amount. Omit to keep the current fee."),
  clearFee: z.literal(true).optional().describe("Only when asked to remove the amount. Leave feeInPounds out."),
  received: z.boolean().optional().describe("Set only when asked to mark or undo receipt. No payment is made."),
});
type Selection = z.infer<typeof referralSelection>;
export type ReferralChange = z.infer<typeof referralChange>;

const money = (pence: number | null) => pence === null ? "not set" : "£" + (pence / 100).toLocaleString("en-GB", { minimumFractionDigits: pence % 100 ? 2 : 0, maximumFractionDigits: 2 });
const sides = { buyer_broker: "Buyer’s broker", onward_broker: "Seller’s onward broker",
  buyer_solicitor: "Buyer’s solicitor", seller_solicitor: "Seller’s solicitor" };
const checkFile = () => new FileRefusal("Check the current firm, side and referral history on this file in TSP before changing a fee.");

// The legacy columns describe the live referral. Match the ledger on file,
// kind AND round before reading a figure or letting the shared service write it.
async function snapshot(db: SaleDb, ctx: SaleClient, selection: Selection, write: boolean) {
  const { saleRef, kind } = selection;
  const { sale, who } = await currentSale(db, ctx, saleRef);
  const gate = commercialFeeGateMessage(who.role, write ? "amend" : "read");
  if (gate || who.role !== "director" || ctx.scope.kind !== "agency" || !who.agencyId || sale.agencyId !== who.agencyId)
    throw new FileRefusal(gate ?? "Only a director of the file agency can check its referral fees.");
  const file = await db.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(ctx.scope, sale.id),
    select: { activeBuyerRoundId: true, status: true, purchaseType: true, vendorSolicitorFirmId: true, vendorSolicitorContactId: true,
      purchaserSolicitorFirmId: true, purchaserSolicitorContactId: true, referredFirmId: true,
      referralFee: true, referralFeeReceived: true, referralFeeVat: true,
      brokerFirmId: true, brokerContactId: true, brokerReferralFee: true, brokerReferralFeeReceived: true,
      brokerReferralFeeVat: true, purchaserBrokerReferral: true, onwardBrokerReferral: true, onwardBrokerFirmId: true,
      onwardBrokerContactId: true, onwardBrokerReferralFee: true, onwardBrokerReferralFeeReceived: true, onwardBrokerReferralFeeVat: true },
  });
  if (!file || file.activeBuyerRoundId !== sale.activeBuyerRoundId || file.status !== sale.status) throw checkFile();

  const onward = kind === "onward_broker";
  const solicitor = kind === "solicitor";
  const firmId = solicitor ? file.referredFirmId : onward ? file.onwardBrokerFirmId : file.brokerFirmId;
  if (!firmId) return null;
  const buyer = solicitor ? firmId === file.purchaserSolicitorFirmId : !onward;
  if (solicitor && buyer === (firmId === file.vendorSolicitorFirmId)) throw checkFile();
  if (buyer && sale.activeBuyerRoundId && sale.activeBuyerRound?.transactionId !== sale.id) throw checkFile();
  const side: ReferralKind = solicitor ? buyer ? "buyer_solicitor" : "seller_solicitor" : kind;
  const buyerRoundId = buyer ? sale.activeBuyerRoundId : null;
  const contactId = solicitor ? buyer ? file.purchaserSolicitorContactId : file.vendorSolicitorContactId
    : onward ? file.onwardBrokerContactId : file.brokerContactId;
  const fee = solicitor ? file.referralFee : onward ? file.onwardBrokerReferralFee : file.brokerReferralFee;
  const received = solicitor ? file.referralFeeReceived : onward ? file.onwardBrokerReferralFeeReceived : file.brokerReferralFeeReceived;
  const vat = solicitor ? file.referralFeeVat : onward ? file.onwardBrokerReferralFeeVat : file.brokerReferralFeeVat;
  const referred = solicitor || (onward ? file.onwardBrokerReferral : file.purchaserBrokerReferral);
  const directory = solicitor ? "solicitor" : "broker";
  const pair = contactId ? await directoryChoice(directory, firmId, contactId, db) : null;
  if (!pair) await checkSelection(db, directory, firmId);
  const firm = pair?.firmName ?? (solicitor ?
    await db.solicitorFirm.findUnique({ where: { id: firmId }, select: { name: true } }) :
    await db.brokerFirm.findUnique({ where: { id: firmId }, select: { name: true } }))?.name;
  if (!firm?.trim()) throw checkFile();
  const rows = await db.referral.findMany({
    where: { transactionId: sale.id, kind: side, buyerRoundId },
    select: { id: true, solicitorFirmId: true, brokerFirmId: true, brokerContactId: true, firmNameSnapshot: true,
      status: true, receivedAt: true, earnedAt: true, feePence: true, vat: true, updatedAt: true }, take: 2,
  });
  const ledger = rows[0] ?? null;
  if (rows.length > 1 || (ledger && (ledger.solicitorFirmId !== (solicitor ? firmId : null) ||
    ledger.brokerFirmId !== (solicitor ? null : firmId) || ledger.brokerContactId !== (solicitor ? null : contactId) ||
    ledger.feePence !== fee || ledger.vat !== vat || (ledger.status === "received") !== received))) throw checkFile();

  const earned = solicitor ? sale.status === "completed" : !onward && await isBrokerEarned(db, sale.id, buyerRoundId);
  const vatLabel = vat === "inc" ? "including VAT" : "plus VAT";
  return { sale, side, buyerRoundId, firmId, contactId, pair, firm, fee, vat, vatLabel, received, referred, ledger,
    earned, purchaseType: file.purchaseType };
}

export async function readReferral(ctx: SaleClient, selection: Selection) {
  try {
    const item = await snapshot(prisma, ctx, selection, false);
    if (!item) return fileReply("There is no firm recorded for that referral.", { referral: null });
    const { side, firm, fee, vat, vatLabel, received, ledger, referred } = item;
    return fileReply(sides[side] + " · " + firm + ". Fee " + money(fee) + " (" + vatLabel + "). " +
      (received ? "Marked received." : "Not marked received.") + (ledger ? " Ledger status is " + ledger.status + "." : " No ledger entry yet."), {
      referral: { kind: side, firm, fee: money(fee), vat, received, referred,
        ledger: ledger ? [{ kind: side, firm: ledger.firmNameSnapshot, fee: money(ledger.feePence), vat: ledger.vat,
          status: ledger.status, received: !!ledger.receivedAt }] : [] },
    });
  } catch (error) {
    return fileReply(error instanceof FileRefusal ? error.message : "Check the referral and your file access in TSP.", { available: false });
  }
}

async function prepare(db: SaleDb, ctx: SaleClient, request: ReferralChange): Promise<SaleReview> {
  if (request.clearFee && request.feeInPounds !== undefined)
    throw new FileRefusal("Either set the fee in pounds or clear the amount.");
  const item = await snapshot(db, ctx, request, true);
  if (!item) throw new FileRefusal("Check the firm on the sale first. Changing a fee cannot attach a new firm.");
  const { sale, side, firmId, contactId, firm, pair, fee, vatLabel, received, ledger, earned } = item;
  if (!item.referred && fee === null && !received) throw new FileRefusal("Check the introduction on this sale in TSP first.");
  if (side === "buyer_broker" && item.purchaseType !== "mortgage" && earned && !ledger?.earnedAt)
    throw new FileRefusal("Check the cash buyer and application history in TSP before changing an earned fee.");
  const nextFee = request.clearFee ? null : request.feeInPounds === undefined ? fee : Math.round(request.feeInPounds * 100);
  const nextReceived = request.received ?? received;
  if (fee === nextFee && received === nextReceived)
    throw new FileRefusal("Those details already match the file. No change made.");
  // Do not silently overwrite a conflicting commercial record or downgrade
  // earnings recorded against a different milestone state.
  if (ledger?.status === "earned" && !earned) throw checkFile();
  const nextStatus = nextReceived ? "received" : earned ? "earned" : "pending";
  const yesNo = (value: boolean) => value ? "Yes" : "No";
  const title = sides[side];
  const rows = [
    { label: "Property", value: sale.propertyAddress },
    { label: title, value: firm + (pair ? " · " + pair.personName : "") },
    { label: "Referral fee", value: money(fee) + " → " + money(nextFee) },
    { label: "VAT", value: vatLabel + " (unchanged)" },
    { label: "Received", value: yesNo(received) + " → " + yesNo(nextReceived) },
    { label: "Ledger", value: (ledger?.status ?? "no record") + " → " + nextStatus },
  ];
  const onward = side === "onward_broker";
  const solicitor = request.kind === "solicitor";
  const timing = solicitor ? "The solicitor fee is earned on completion." : onward ?
    "The seller’s onward fee stays with this sale when the buyer changes." :
    "This fee belongs to the current buyer. TSP checks their mortgage application when recording earnings.";
  return {
    heading: "Review referral fee", rows, state: item, referralEdit: request,
    body: timing + " This updates this sale and its referral ledger. The firm and introduction stay the same. No invoice, payment, milestone or email changes.",
    save: async () => {
      if (solicitor) {
        await saveReferralForScope(sale.id, { referredFirmId: firmId, referralFee: nextFee, referralFeeReceived: nextReceived }, ctx.scope, db);
      } else {
        await saveBrokerReferralForScope(sale.id, { brokerFirmId: firmId, brokerContactId: contactId, brokerReferralFee: nextFee,
          brokerReferralFeeReceived: nextReceived }, onward ? "vendor" : "purchaser", false, ctx.scope, db,
          (onward ? "on:" : "by:") + firmId + "/" + (contactId ?? ""));
      }
      const saved = await snapshot(db, ctx, request, true);
      if (!saved || saved.firmId !== firmId || saved.fee !== nextFee || saved.vat !== item.vat ||
        saved.received !== nextReceived || saved.ledger?.status !== nextStatus || saved.side !== side ||
        saved.buyerRoundId !== item.buyerRoundId || (ledger && ledger.id !== saved.ledger.id)) throw checkFile();
      const content = solicitor ? "Referral details updated." : onward ? "Seller's onward broker details updated." : "Broker referral details updated.";
      await logActivity(sale.id, content, ctx.actor.userId, db);
      return { note: title + " · " + firm + ". Fee " + money(nextFee) + " (" + item.vatLabel + "). Ledger status is " + nextStatus +
        ". No money moved.", result: { changed: true, kind: side, received: nextReceived, status: nextStatus } };
    },
  };
}

export async function currentReferralReview(ctx: SaleClient, input: unknown) {
  return reviewedState(await prepare(prisma, ctx, referralChange.parse(input))).display;
}

export function changeReferral(ctx: SaleClient, request: ReferralChange, approvalRef?: string) {
  return reviewSaleChange(ctx, "amend_referral_fee", request, approvalRef, (db, fresh) => prepare(db, fresh, request));
}
