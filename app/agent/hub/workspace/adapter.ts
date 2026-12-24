// adapter.ts — PURE mappers from the real hub service shapes to the redesigned
// operational workspace's presentation types. This is the only translation layer:
// it changes the shape of the data, never where it comes from. The same services
// that feed the existing cards (getHubAttentionItems, getHubDiary, …) feed this,
// so old and new read one authoritative source. No business logic lives here.
//
// Alongside each reminder/enquiry presentation row we build a serializable "chase
// payload" carrying exactly what the real ChaseDrawer needs (contacts, solicitors,
// taskId, milestone code) so the client wrapper can open the SAME drawer the
// existing card opens — no recipient logic is duplicated or re-derived here.

import type {
  HubAttentionItem,
  HubUnassignedFile,
  HubRelistAck,
  HubChainSetupPending,
  BookingToConfirmItem,
  StalledEnquiryItem,
  DiaryItem,
} from "@/lib/services/hub";
import { toUKDateStr } from "@/lib/utils";
import type { ChaseContact, SolicitorRef } from "@/lib/services/chase-recipients";
import type {
  ReminderRow,
  UnassignedRow,
  RelistRow,
  ChainRow,
  SurveyRow,
  EnquiryRow,
  DiaryEvent,
} from "@/app/dev/components/align/hub/types";

const txHref = (id: string) => `/agent/transactions/${id}`;
const remindersHref = (id: string) => `/agent/transactions/${id}/reminders`;

function ukDate(d: Date | null | undefined): string {
  if (!d) return "an unconfirmed date";
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(d);
}
const isoDay = (d: Date | null | undefined): string | null => (d ? d.toISOString().slice(0, 10) : null);
function daysSince(d: Date): number {
  return Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000));
}
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

// ── the serializable payload the real ChaseDrawer needs (reminders) ──
export type ReminderChasePayload = {
  id: string;
  transactionId: string;
  propertyAddress: string;
  reminderName: string;
  chaseCount: number;
  taskId: string | null;
  targetMilestoneCode: string | null;
  contacts: ChaseContact[];
  vendorSolicitor: SolicitorRef | null;
  purchaserSolicitor: SolicitorRef | null;
};

export type EnquiryChasePayload = {
  transactionId: string;
  address: string;
  currentlyWith: "seller_solicitor" | "buyer_solicitor";
  solicitorName: string | null;
  solicitorEmail: string | null;
  chaseCount: number;
  ccCandidates: { contactId: string; name: string; email: string | null }[];
};

// ── reminders ──
// A handoff marker can survive a contact added from another screen.
export function reminderClientSide(code: string | null) {
  return code?.startsWith("PM") ? "purchaser" : code?.startsWith("VM") ? "vendor" : undefined;
}
export function toReminderRows(items: HubAttentionItem[], signedPhotos: ReadonlyMap<string, string>): ReminderRow[] {
  const today = toUKDateStr(new Date());
  return items.map((it) => ({
    kind: "reminder",
    id: it.id,
    transactionId: it.transaction.id,
    address: it.transaction.propertyAddress,
    photoUrl: signedPhotos.get(it.transaction.photoStoragePath ?? "") ?? null,
    milestone: it.reminderName,
    urgency: it.urgency,
    escalationTip: it.escalationReason ?? undefined,
    exchangeOverdue: it.id.startsWith("xovr-"),
    readyToExchange: it.readyToExchange,
    exchangeContext: it.id.startsWith("xovr-") && it.exchangeDate ? {
      date: ukDate(it.exchangeDate),
      daysPast: Math.max(0, (Date.parse(today) - Date.parse(toUKDateStr(it.exchangeDate))) / 86_400_000),
    } : undefined,
    clientSide: reminderClientSide(it.targetMilestoneCode),
    needsContact: it.fallbackKind === "no_contact_on_side" &&
      !it.contacts.some(c => c.roleType === reminderClientSide(it.targetMilestoneCode)),
    href: remindersHref(it.transaction.id),
  }));
}
export function toReminderChasePayloads(items: HubAttentionItem[]): Record<string, ReminderChasePayload> {
  const out: Record<string, ReminderChasePayload> = {};
  for (const it of items) {
    out[it.id] = {
      id: it.id,
      transactionId: it.transaction.id,
      propertyAddress: it.transaction.propertyAddress,
      reminderName: it.reminderName,
      chaseCount: it.chaseCount,
      taskId: it.taskId,
      targetMilestoneCode: it.targetMilestoneCode,
      contacts: it.contacts,
      vendorSolicitor: it.vendorSolicitor,
      purchaserSolicitor: it.purchaserSolicitor,
    };
  }
  return out;
}

// ── unassigned ──
export function toUnassignedRows(items: HubUnassignedFile[], signedPhotos: ReadonlyMap<string, string>): UnassignedRow[] {
  return items.map((it) => {
    const d = daysSince(it.waitingSince);
    const level: UnassignedRow["level"] = d >= 5 ? "red" : d >= 2 ? "amber" : "ok";
    return {
      kind: "unassigned",
      id: it.id,
      transactionId: it.id,
      address: it.propertyAddress,
      photoUrl: signedPhotos.get(it.photoStoragePath ?? "") ?? null,
      waitText: d === 0 ? "since today" : `for ${plural(d, "day")}`,
      level,
      agencyName: it.agencyName ?? undefined,
      href: txHref(it.id),
    };
  });
}

// ── relists ──
export function toRelistRows(items: HubRelistAck[], signedPhotos: ReadonlyMap<string, string>): RelistRow[] {
  return items.map((it) => ({
    kind: "relist",
    id: it.roundId,
    roundId: it.roundId,
    transactionId: it.transactionId,
    address: it.propertyAddress,
    photoUrl: signedPhotos.get(it.photoStoragePath ?? "") ?? null,
    detail: `${it.newBuyerName} is the new buyer (sale ${it.roundNumber}). Relisted ${ukDate(it.relistedAt)}.`,
    href: txHref(it.transactionId),
  }));
}

// ── chain setup ──
export function toChainRows(items: HubChainSetupPending[], signedPhotos: ReadonlyMap<string, string>): ChainRow[] {
  return items.map((it) => ({
    kind: "chain",
    id: it.transactionId,
    transactionId: it.transactionId,
    address: it.propertyAddress,
    photoUrl: signedPhotos.get(it.photoStoragePath ?? "") ?? null,
    detail: it.newBuyerName
      ? `${it.newBuyerName} may have an onward purchase. Set up the chain or confirm there isn't one.`
      : "This sale may have an onward purchase. Set up the chain or confirm there isn't one.",
    href: txHref(it.transactionId),
  }));
}

// ── surveys / valuations to confirm ──
export function toSurveyRows(items: BookingToConfirmItem[], signedPhotos: ReadonlyMap<string, string>): SurveyRow[] {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return items.map((it) => ({
    kind: it.kind,
    id: it.completionId,
    transactionId: it.transactionId,
    milestoneDefinitionId: it.milestoneDefinitionId,
    address: it.propertyAddress,
    photoUrl: signedPhotos.get(it.photoStoragePath ?? "") ?? null,
    bookedBy: it.bookedByName ?? "A client",
    dateLabel: ukDate(it.eventDate),
    eventDateISO: isoDay(it.eventDate),
    isPast: it.eventDate ? it.eventDate < today : false,
    href: txHref(it.transactionId),
  }));
}

// ── stalled enquiries ──
export function toEnquiryRows(items: StalledEnquiryItem[], signedPhotos: ReadonlyMap<string, string>): EnquiryRow[] {
  return items.map((it) => ({
    kind: it.kind,
    id: it.transactionId,
    transactionId: it.transactionId,
    address: it.address,
    photoUrl: signedPhotos.get(it.photoStoragePath ?? "") ?? null,
    withText: `With ${it.solicitorName ?? (it.currentlyWith === "buyer_solicitor" ? "the buyer’s solicitor" : "the seller’s solicitor")} for ${plural(it.quietDays, "day")}`,
    href: txHref(it.transactionId),
  }));
}
export function toEnquiryChasePayloads(items: StalledEnquiryItem[]): Record<string, EnquiryChasePayload> {
  const out: Record<string, EnquiryChasePayload> = {};
  for (const it of items) {
    out[it.transactionId] = {
      transactionId: it.transactionId,
      address: it.address,
      currentlyWith: it.currentlyWith,
      solicitorName: it.solicitorName,
      solicitorEmail: it.solicitorEmail,
      chaseCount: it.chaseCount,
      ccCandidates: it.ccCandidates,
    };
  }
  return out;
}

// ── diary ──
export function toDiaryEvents(items: DiaryItem[], signedPhotos: ReadonlyMap<string, string>): DiaryEvent[] {
  return items.map((it) => ({
    type: it.type,
    transactionId: it.transactionId,
    address: it.address,
    photoUrl: signedPhotos.get(it.photoStoragePath ?? "") ?? null,
    status: it.status,
    readyToExchange: it.readyToExchange,
    href: txHref(it.transactionId),
  }));
}
