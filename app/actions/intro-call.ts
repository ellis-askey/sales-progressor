"use server";

import { pilot as appointmentPilot,testFile } from "@/lib/services/appointments/pilot";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/session";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { prisma } from "@/lib/prisma";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { appendAudit, logActivity } from "@/lib/services/activity";
import { directEnabled, locked } from "@/lib/services/appointments/direct";
import { changeIntroduction, readIntroduction } from "@/lib/services/appointments/introduction";
import { identity } from "@/lib/services/appointments/records";
import { getOnwardTrackerView } from "@/lib/services/onward";
import type { MoveInfo } from "@/lib/services/portal-info";
import type { PurchaseType, Tenure } from "@prisma/client";

// The intro-call drawer is an internal-team onboarding tool. It writes into the
// SAME stores the client portal uses (ClientMoveInfo, the buyer cost fields, the
// onward tracker, the chain-node intel) — just through agent-authed actions
// instead of the token-authed portal ones. Everything stays own-side private.

type Side = "vendor" | "purchaser";

export type IntroCallContact = { id: string; name: string; phone: string | null; email: string | null };

// Matches the SolicitorInfo shape components/solicitors/SolicitorSection expects.
export type IntroCallSolicitor = {
  firm: { id: string; name: string } | null;
  contact: { id: string; name: string; phone: string | null; email: string | null; secondaryEmail: string | null } | null;
};

// Who marked a side's introduction complete + when — for the drawer's "View
// intro" done state (avatar / name / role / timestamp).
export type IntroActor = { name: string; image: string | null; roleLabel: string; at: string };

const INTRO_ROLE_LABEL: Record<string, string> = {
  director: "Director",
  negotiator: "Negotiator",
  admin: "Admin",
  sales_progressor: "Sales Progressor",
  superadmin: "Platform",
  viewer: "Viewer",
};

export type IntroCallData = {
  buyerBinding?: { round: string | null; contactId: string | null };
  transactionId: string;
  introDone: boolean;            // legacy aggregate — either side done
  introDoneVendor: boolean;      // seller intro complete
  introDonePurchaser: boolean;   // buyer intro complete
  // Who completed each side's intro (null until that side is introduced).
  introVendorBy: IntroActor | null;
  introPurchaserBy: IntroActor | null;
  // Progressor's free-text call notes, per side, with the last-edited stamp.
  notesVendor: { text: string; updatedAt: string | null };
  notesPurchaser: { text: string; updatedAt: string | null };
  hasVendor: boolean;
  hasPurchaser: boolean;
  vendor: IntroCallContact | null;
  purchaser: IntroCallContact | null;
  purchaseType: PurchaseType | null;
  tenure: Tenure | null;
  isShareOfFreehold: boolean;
  // Buyer cost figures in whole pounds (stored in pence).
  costs: {
    depositGBP: number | null;
    mortgageGBP: number | null;
    otherFundsGBP: number | null;
    firstTimeBuyer: boolean | null;
    additionalProperty: boolean | null;
  };
  moveVendor: MoveInfo;
  movePurchaser: MoveInfo;
  chainLinkId: string | null;
  chainId: string | null;
  chainIntel: {
    breakChainStance: string | null;
    breakChainConditions: string | null;
    expectedTimescale: string | null;
    chainNotes: string | null;
    lastChainCheckAt: string | null;
  } | null;
  onward: { trackerExists: boolean; typeFactsSet: boolean };
  // Solicitor management (embedded SolicitorSection at the foot of the drawer).
  address: string;
  solVendor: IntroCallSolicitor;
  solPurchaser: IntroCallSolicitor;
  referredFirmId: string | null;
  referralFee: number | null;
  contactRoles: { name: string; roleType: string }[];
};

const isoDate = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null);

function rowToMoveInfo(row: {
  preferredCompletionDate: Date | null; noCompletionPreference: boolean | null; flexibility: string | null;
  mortgageOfferExpiry: Date | null; mortgageOfferExpiryApprox?: boolean; fundsInPlace: string | null; fundsSource: string | null;
  needsNotice: boolean | null; noticePeriod: string | null; noticeGiven: boolean | null; noticeEndDate: Date | null;
  buyingOnward: boolean | null; onwardReadyToExchange: string | null; onwardMortgageOfferExpiry: Date | null;
  sellingRelated: boolean | null;
  removalStatus: string | null; removalCompany: string | null; vacantBeforeCompletion: string | null;
  unavailableDates: unknown; progressorNote: string | null;
} | null | undefined): MoveInfo {
  return {
    preferredCompletionDate: isoDate(row?.preferredCompletionDate ?? null),
    noCompletionPreference: row?.noCompletionPreference ?? null,
    flexibility: row?.flexibility ?? null,
    mortgageOfferExpiry: isoDate(row?.mortgageOfferExpiry ?? null),
    mortgageOfferExpiryApprox: row?.mortgageOfferExpiryApprox ?? false,
    fundsInPlace: row?.fundsInPlace ?? null,
    fundsSource: row?.fundsSource ?? null,
    needsNotice: row?.needsNotice ?? null,
    noticePeriod: row?.noticePeriod ?? null,
    noticeGiven: row?.noticeGiven ?? null,
    noticeEndDate: isoDate(row?.noticeEndDate ?? null),
    buyingOnward: row?.buyingOnward ?? null,
    onwardReadyToExchange: row?.onwardReadyToExchange ?? null,
    onwardMortgageOfferExpiry: isoDate(row?.onwardMortgageOfferExpiry ?? null),
    sellingRelated: row?.sellingRelated ?? null,
    removalStatus: row?.removalStatus ?? null,
    removalCompany: row?.removalCompany ?? null,
    vacantBeforeCompletion: row?.vacantBeforeCompletion ?? null,
    unavailableDates: Array.isArray(row?.unavailableDates) ? (row?.unavailableDates as MoveInfo["unavailableDates"]) : [],
    progressorNote: row?.progressorNote ?? null,
  };
}

// Load everything the drawer prefills from + decides its adaptive question set on.
export async function getIntroCallDataAction(transactionId: string, selectedContact?: string): Promise<IntroCallData> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const solFirmSelect = { select: { id: true, name: true } };
  const solContactSelect = { select: { id: true, name: true, phone: true, email: true, secondaryEmail: true } };
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: {
      id: true,
      propertyAddress: true,
      purchaseType: true,
      tenure: true,
      isShareOfFreehold: true,
      activeBuyerRoundId: true,
      introCallCompletedAt: true,
      introCallVendorCompletedAt: true,
      introCallPurchaserCompletedAt: true,
      introCallVendorCompletedById: true,
      introCallPurchaserCompletedById: true,
      introCallVendorNotes: true,
      introCallVendorNotesAt: true,
      introCallPurchaserNotes: true,
      introCallPurchaserNotesAt: true,
      clientDepositGBP: true,
      clientMortgageGBP: true,
      clientOtherFundsSentGBP: true,
      clientFirstTimeBuyer: true,
      clientAdditionalProperty: true,
      chainLinkId: true,
      chainLink: { select: { chainId: true } },
      referredFirmId: true,
      referralFee: true,
      vendorSolicitorFirm: solFirmSelect,
      vendorSolicitorContact: solContactSelect,
      purchaserSolicitorFirm: solFirmSelect,
      purchaserSolicitorContact: solContactSelect,
      contacts: { select: { id: true, name: true, phone: true, email: true, roleType: true, isPrincipal: true, buyerRoundId: true } },
    },
  });
  if (!tx) throw new Error("Transaction not found");

  const moveRows = await prisma.clientMoveInfo.findMany({ where: { transactionId } });
  const toPounds = (p: number | null) => (p != null ? Math.round(p / 100) : null);

  // Active-round buyer only — on a relisted file an archived previous buyer
  // must never be the one the agent is shown to phone/email (2026-09-28).
  const selected = (directEnabled(session.user.id)&&(!appointmentPilot()||testFile(transactionId))) && selectedContact ? tx.contacts.find(c => c.id === selectedContact && c.isPrincipal) : undefined;
  const vendor = selected?.roleType === "vendor" ? selected : tx.contacts.find((c) => c.roleType === "vendor" && c.isPrincipal)
    ?? tx.contacts.find((c) => c.roleType === "vendor") ?? null;
  const purchaser = selected?.roleType === "purchaser" && isActiveRoundContact(selected,tx.activeBuyerRoundId) ? selected :
    tx.contacts.find((c) => c.roleType === "purchaser" && c.isPrincipal && isActiveRoundContact(c, tx.activeBuyerRoundId))
    ?? tx.contacts.find((c) => c.roleType === "purchaser" && isActiveRoundContact(c, tx.activeBuyerRoundId)) ?? null;

  const buyerBinding = (directEnabled(session.user.id)&&(!appointmentPilot()||testFile(transactionId))) ? { round: tx.activeBuyerRoundId, contactId: purchaser?.id ?? null } : undefined;
  let notesPurchaser = { text: tx.introCallPurchaserNotes ?? "", updatedAt: tx.introCallPurchaserNotesAt?.toISOString() ?? null };
  if (buyerBinding) {
    // Never fall through to the previous buyer's legacy scratchpad.
    const blank = { text: "", updatedAt: null };
    if (!buyerBinding.round || !buyerBinding.contactId) notesPurchaser = blank;
    else {
      const target = { transactionId, side: "purchaser", buyerRoundId: buyerBinding.round, contactId: buyerBinding.contactId };
      notesPurchaser = await locked(prisma, session, target, async (db, access) => {
        const { replacementNotes } = await readIntroduction(db, access);
        return replacementNotes ? { text: replacementNotes.text, updatedAt: replacementNotes.updatedAt?.toISOString() ?? null } : notesPurchaser;
      }).catch(() => blank);
    }
  }
  let chainIntel: IntroCallData["chainIntel"] = null;
  if (tx.chainLinkId) {
    const link = await prisma.chainLink.findUnique({
      where: { id: tx.chainLinkId },
      select: { breakChainStance: true, breakChainConditions: true, expectedTimescale: true, chainNotes: true, lastChainCheckAt: true },
    });
    if (link) {
      chainIntel = {
        breakChainStance: link.breakChainStance ?? null,
        breakChainConditions: link.breakChainConditions ?? null,
        expectedTimescale: link.expectedTimescale ?? null,
        chainNotes: link.chainNotes ?? null,
        lastChainCheckAt: isoDate(link.lastChainCheckAt ?? null),
      };
    }
  }

  const tracker = await getOnwardTrackerView(transactionId).catch(() => null);

  // Resolve who marked each side introduced (name / photo / role) for the done
  // state. One small query for the (up to two) completers.
  const introByIds = [tx.introCallVendorCompletedById, tx.introCallPurchaserCompletedById].filter((v): v is string => !!v);
  const introUsers = introByIds.length
    ? await prisma.user.findMany({ where: { id: { in: introByIds } }, select: { id: true, name: true, image: true, role: true } })
    : [];
  const introUserById = new Map(introUsers.map((u) => [u.id, u]));
  const introActor = (id: string | null, at: Date | null): IntroActor | null => {
    if (!id || !at) return null;
    const u = introUserById.get(id);
    if (!u) return null;
    return { name: u.name, image: u.image ?? null, roleLabel: INTRO_ROLE_LABEL[u.role] ?? "Team", at: at.toISOString() };
  };

  return {
    transactionId: tx.id,
    introDone: tx.introCallCompletedAt != null,
    introDoneVendor: tx.introCallVendorCompletedAt != null,
    introDonePurchaser: tx.introCallPurchaserCompletedAt != null,
    introVendorBy: introActor(tx.introCallVendorCompletedById, tx.introCallVendorCompletedAt),
    introPurchaserBy: introActor(tx.introCallPurchaserCompletedById, tx.introCallPurchaserCompletedAt),
    notesVendor: { text: tx.introCallVendorNotes ?? "", updatedAt: tx.introCallVendorNotesAt?.toISOString() ?? null },
    notesPurchaser, buyerBinding,
    hasVendor: !!vendor,
    hasPurchaser: !!purchaser,
    vendor: vendor ? { id: vendor.id, name: vendor.name, phone: vendor.phone, email: vendor.email } : null,
    purchaser: purchaser ? { id: purchaser.id, name: purchaser.name, phone: purchaser.phone, email: purchaser.email } : null,
    purchaseType: tx.purchaseType,
    tenure: tx.tenure,
    isShareOfFreehold: tx.isShareOfFreehold,
    costs: {
      depositGBP: toPounds(tx.clientDepositGBP),
      mortgageGBP: toPounds(tx.clientMortgageGBP),
      otherFundsGBP: toPounds(tx.clientOtherFundsSentGBP),
      firstTimeBuyer: tx.clientFirstTimeBuyer,
      additionalProperty: tx.clientAdditionalProperty,
    },
    moveVendor: rowToMoveInfo(moveRows.find((r) => r.side === "vendor")),
    movePurchaser: rowToMoveInfo(moveRows.find((r) => r.side === "purchaser")),
    chainLinkId: tx.chainLinkId,
    chainId: tx.chainLink?.chainId ?? null,
    chainIntel,
    onward: { trackerExists: tracker?.exists ?? false, typeFactsSet: tracker?.typeFactsSet ?? false },
    address: tx.propertyAddress,
    solVendor: { firm: tx.vendorSolicitorFirm ?? null, contact: tx.vendorSolicitorContact ?? null },
    solPurchaser: { firm: tx.purchaserSolicitorFirm ?? null, contact: tx.purchaserSolicitorContact ?? null },
    referredFirmId: tx.referredFirmId,
    referralFee: tx.referralFee,
    contactRoles: tx.contacts.map((c) => ({ name: c.name, roleType: c.roleType })),
  };
}

// Agent-side buyer costs save (mirrors portalSaveCostsAction, agent auth). Pounds in.
export async function saveClientCostsAgentAction(
  transactionId: string,
  input: {
    depositGBP?: number | null;
    mortgageGBP?: number | null;
    otherFundsGBP?: number | null;
    firstTimeBuyer?: boolean | null;
    additionalProperty?: boolean | null;
  },
  buyer?: IntroCallData["buyerBinding"],
): Promise<void> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");

  const toPence = (v: number | null | undefined) =>
    v != null && Number.isFinite(v) && v >= 0 ? Math.round(v * 100) : null;

  const data: Record<string, unknown> = {};
  if (input.depositGBP !== undefined) data.clientDepositGBP = toPence(input.depositGBP);
  if (input.mortgageGBP !== undefined) data.clientMortgageGBP = toPence(input.mortgageGBP);
  if (input.otherFundsGBP !== undefined) data.clientOtherFundsSentGBP = toPence(input.otherFundsGBP);
  if (input.firstTimeBuyer !== undefined) data.clientFirstTimeBuyer = input.firstTimeBuyer;
  if (input.additionalProperty !== undefined) data.clientAdditionalProperty = input.additionalProperty;

  if (buyer || (directEnabled(session.user.id)&&(!appointmentPilot()||testFile(transactionId)))) {
    await withCurrentBuyer(session, transactionId, buyer, db =>
      db.propertyTransaction.update({ where: { id: transactionId }, data }));
  } else await prisma.propertyTransaction.update({ where: { id: transactionId }, data });
  revalidatePath(`/agent/transactions/${transactionId}`);
}

// Agent-side move-info save (mirrors portalSaveMoveInfoAction, agent auth, explicit side).
export async function saveMoveInfoAgentAction(
  transactionId: string,
  side: Side,
  patch: Partial<MoveInfo>,
  buyer?: IntroCallData["buyerBinding"],
): Promise<void> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");

  const d = (v: string | null | undefined) => (v === undefined ? undefined : v ? new Date(v) : null);
  const p = patch;
  const data: Record<string, unknown> = {};
  if (p.preferredCompletionDate !== undefined) data.preferredCompletionDate = d(p.preferredCompletionDate);
  if (p.noCompletionPreference !== undefined) data.noCompletionPreference = p.noCompletionPreference;
  if (p.flexibility !== undefined) data.flexibility = p.flexibility;
  if (p.mortgageOfferExpiry !== undefined) { data.mortgageOfferExpiry = d(p.mortgageOfferExpiry); data.mortgageOfferExpiryApprox = false; }
  if (p.fundsInPlace !== undefined) data.fundsInPlace = p.fundsInPlace;
  if (p.fundsSource !== undefined) data.fundsSource = p.fundsSource;
  if (p.needsNotice !== undefined) data.needsNotice = p.needsNotice;
  if (p.noticePeriod !== undefined) data.noticePeriod = p.noticePeriod;
  if (p.noticeGiven !== undefined) data.noticeGiven = p.noticeGiven;
  if (p.noticeEndDate !== undefined) data.noticeEndDate = d(p.noticeEndDate);
  if (p.buyingOnward !== undefined) data.buyingOnward = p.buyingOnward;
  if (p.sellingRelated !== undefined) data.sellingRelated = p.sellingRelated;
  if (p.removalStatus !== undefined) data.removalStatus = p.removalStatus;
  if (p.removalCompany !== undefined) data.removalCompany = p.removalCompany;
  if (p.vacantBeforeCompletion !== undefined) data.vacantBeforeCompletion = p.vacantBeforeCompletion;
  if (p.progressorNote !== undefined) data.progressorNote = p.progressorNote;

  const save = (db: import("@prisma/client").Prisma.TransactionClient) => db.clientMoveInfo.upsert({
    where: { transactionId_side: { transactionId, side } },
    create: { transactionId, side, ...data } as never,
    update: data as never,
  });
  if (side === "purchaser" && (buyer || (directEnabled(session.user.id)&&(!appointmentPilot()||testFile(transactionId))))) await withCurrentBuyer(session, transactionId, buyer, save);
  else await save(prisma);
  revalidatePath(`/agent/transactions/${transactionId}`);
}

async function withCurrentBuyer<T>(
  session: Awaited<ReturnType<typeof requireSession>>, transactionId: string,
  buyer: IntroCallData["buyerBinding"], write: (db: import("@prisma/client").Prisma.TransactionClient) => Promise<T>,
) {
  if (!buyer?.round || !buyer.contactId) throw new Error("Reopen this sale.");
  return locked(prisma, session, { transactionId, side: "purchaser", buyerRoundId: buyer.round, contactId: buyer.contactId }, write);
}

// Save the progressor's free-text call notes for ONE side. Returns the server
// edit stamp so the drawer can show an accurate "Last edited" without a refetch.
// Notes are internal scratchpad only: no activity log, no client visibility.
export async function saveIntroCallNotesAction(
  transactionId: string,
  side: Side,
  text: string,
  buyer?: IntroCallData["buyerBinding"],
): Promise<{ updatedAt: string }> {
  const session = await requireSession();
  if (side === "purchaser" && (buyer || (directEnabled(session.user.id)&&(!appointmentPilot()||testFile(transactionId))))) {
    if (!buyer?.round || !buyer.contactId) throw new Error("Reopen this sale.");
    const target = { transactionId, side, buyerRoundId: buyer.round, contactId: buyer.contactId };
    return locked(prisma, session, target, async (db, access, bound, now) => {
      if (access.replacement) {
        const { version } = await readIntroduction(db, access);
        const command = { ...bound, source: "introduction" as const, requestId: crypto.randomUUID(), version,
          action: "round_notes_updated" as const, text };
        await changeIntroduction(db, access, identity(access, command), command, now);
      } else {
        if (!bound.buyerRoundId) throw new Error("Reopen this sale.");
        await db.propertyTransaction.update({ where: { id: transactionId, activeBuyerRoundId: bound.buyerRoundId },
          data: { introCallPurchaserNotes: text.trim() ? text : null, introCallPurchaserNotesAt: now } });
      }
      return { updatedAt: now.toISOString() };
    });
  }
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true },
  });
  if (!tx) throw new Error("Transaction not found");

  const trimmed = text.trim();
  const value = trimmed === "" ? null : text;
  const now = new Date();
  const data: Record<string, unknown> = side === "vendor"
    ? { introCallVendorNotes: value, introCallVendorNotesAt: now }
    : { introCallPurchaserNotes: value, introCallPurchaserNotesAt: now };

  await prisma.propertyTransaction.update({ where: { id: transactionId }, data });
  return { updatedAt: now.toISOString() };
}

// Stamp ONE side's introduction as complete + timeline note. Buyer and seller
// intros are separate conversations, so completing one never marks the other.
// The legacy introCallCompletedAt is kept as the "either side done" aggregate.
async function inviteAfterIntro(id:string,side:Side){
  if (!appointmentPilot() && process.env.APPOINTMENT_AUTOMATION_TEST!=="true")return;
  const {trigger}=await import("@/lib/services/appointments/automation");
  await trigger(prisma,id,"introduction",side).catch(()=>console.warn("Appointment invitation needs review"));
}
export async function completeIntroCallAction(transactionId: string, side: Side, buyer?: IntroCallData["buyerBinding"]): Promise<void> {
  const session = await requireSession();
  if (side === "purchaser" && (buyer || (directEnabled(session.user.id)&&(!appointmentPilot()||testFile(transactionId))))) {
    if (!buyer?.round || !buyer.contactId) throw new Error("Reopen this sale.");
    await locked(prisma, session, { transactionId, side, buyerRoundId: buyer.round, contactId: buyer.contactId },
      async (db, access, bound, now) => {
        if (access.introductionAt) return;
        if (!bound.buyerRoundId) throw new Error("Reopen this sale.");
        const where = { id: transactionId, activeBuyerRoundId: bound.buyerRoundId };
        await db.propertyTransaction.update({ where, data: { introCallPurchaserCompletedAt: now, introCallPurchaserCompletedById: access.staffId } });
        await db.propertyTransaction.updateMany({ where: { ...where, introCallCompletedAt: null }, data: { introCallCompletedAt: now, introCallCompletedById: access.staffId } });
        await appendAudit(db, transactionId, "Buyer introduction call completed.", access.staffId);
      });
    await inviteAfterIntro(transactionId,side);
    revalidatePath(`/agent/transactions/${transactionId}`);
    return;
  }
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, introCallCompletedAt: true, introCallVendorCompletedAt: true, introCallPurchaserCompletedAt: true },
  });
  if (!tx) throw new Error("Transaction not found");
  const alreadyDone = side === "vendor" ? tx.introCallVendorCompletedAt : tx.introCallPurchaserCompletedAt;
  if (alreadyDone) return; // this side already done

  const now = new Date();
  const data: Record<string, unknown> = side === "vendor"
    ? { introCallVendorCompletedAt: now, introCallVendorCompletedById: session.user.id }
    : { introCallPurchaserCompletedAt: now, introCallPurchaserCompletedById: session.user.id };
  // First completion also stamps the legacy aggregate so anything reading it stays correct.
  if (!tx.introCallCompletedAt) { data.introCallCompletedAt = now; data.introCallCompletedById = session.user.id; }

  await prisma.propertyTransaction.update({ where: { id: transactionId }, data });
  const sideLabel = side === "vendor" ? "seller" : "buyer";
  await logActivity(transactionId, `${side === "vendor" ? "Seller" : "Buyer"} introduction call completed.`, session.user.id);
  await inviteAfterIntro(transactionId,side);
  revalidatePath(`/agent/transactions/${transactionId}`);
}
