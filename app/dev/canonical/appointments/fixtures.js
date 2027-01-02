import { DEFAULT_WELCOME_CALL_SCRIPT as script } from "@/lib/intro-call/script";
import { scheduledActivity } from "@/lib/services/appointments/activity";
export const people = {
  Purchaser: {
    name: "Sam Taylor",
    email: "sam@example.invalid",
    question: "When should I arrange the survey?",
  },
  Vendor: {
    name: "Jo Green",
    email: "jo@example.invalid",
    question: "Can we agree a date before I book removals?",
  },
};
export const host = { name: "Alex Morgan", agency: "Alder & Co", medium: "Zoom", duration: 30 };
export const vendorChoices = [
  { id: "vendor", ...people.Vendor },
  { id: "co-vendor", name: "Lee Green", email: "lee@example.invalid" },
];
export const address = "14 Alder Grove";
export const days = [13, 14, 15, 18, 19, 20, 21, 22, 25, 26].map((n) => {
  const date = "2027-01-" + n,
    label = new Date(date).toLocaleDateString("en-GB", {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });
  return {
    date,
    label,
    slots: ["09:30", "10:30", "14:00", "15:30"]
      .filter((t) => n !== 15 || t !== "10:30")
      .map((time) => ({
        id: date + "T" + time,
        day: label,
        time,
        end: time.endsWith("00")
          ? time.slice(0, 3) + "30"
          : String(Number(time.slice(0, 2)) + 1).padStart(2, "0") + ":00",
      })),
  };
});
export const first = days[1].slots[1],
  moved = days[2].slots[1];
export const stages = [
  "Not invited",
  "Awaiting booking",
  "Appointment booked",
  "Outcome required",
  "Completed",
  "Cancelled",
  "No-show",
  "Not required",
];
// Preserve each event's own timestamp and original slot when a call is moved.
// The drawer and the two existing activity views read the same sample history.
function event(label, day, slot, time = "10:00") {
  const at = new Date("2027-01-" + day.split(" ")[0].padStart(2, "0") + "T" + time + ":00Z");
  return { label, day, at, slot };
}
const historyText = (events) => events.map(({ label, day }) => label + " · " + day);

export function activityEntries(calls) {
  return calls
    .flatMap((call) =>
      call.events.map(({ label, at, slot }, index) => {
        // Fixture IDs represent London wall time in January.
        const previous = label === "Rescheduled" && call.events[index + 1]?.slot;
        const scheduled = slot && (label === "Appointment booked" || label === "Rescheduled");
        const message = {
          "Invitation sent": "Sent a video call invitation to " + call.name,
          "Invitation resent": "Resent the video call invitation to " + call.name,
          "Invitation withdrawn": "Withdrew the video call invitation for " + call.name,
          Cancelled: "Cancelled the video call with " + call.name,
          Completed: "Marked the video call with " + call.name + " as completed",
          "No-show": "Recorded a no-show for " + call.name + "’s video call",
          "Not required": "Marked the video call with " + call.name + " as not required",
          "Not invited": "Reopened video appointments for " + call.name,
        }[label];
        const content = scheduled
          ? (call.party === "Vendor" ? "Seller" : "Buyer") + " · " +
            scheduledActivity(new Date(slot.id + "Z"), previous ? new Date(previous.id + "Z") : undefined)
          : message + ".";
        return {
          kind: "comm",
          id: "sample-video-" + call.party + "-" + (call.events.length - index),
          type: "internal_note",
          method: null,
          at,
          content,
          isAuditNote: true,
          isAutomated: false,
          editableByAuthor: false,
          visibleToClient: false,
          actorRole: "progressor",
          actorName: host.name,
          actorImage: null,
          actorSubLabel: "Sales progressor",
          createdById: "sample-host",
          createdByName: host.name,
          createdByImage: null,
          createdByRole: null,
          contactIds: [],
          contactNames: [],
          recipientName: null,
          senderLabel: null,
          subject: null,
          rawOriginal: null,
          conversationId: null,
          tone: null,
          aiRead: null,
          wasEdited: false,
          editedAt: null,
          wasAiGenerated: false,
          contactSuggestion: null,
          mediaUrl: null,
          mediaType: null,
          replies: [],
          reactions: [],
        };
      }),
    )
    .sort((a, b) => b.at - a.at);
}

export function appointment(status, party = "Vendor", alternativeSlot) {
  const past = ["Completed", "No-show", "Outcome required"].includes(status);
  const scheduled = past
    ? (alternativeSlot ?? { ...first, id: "2027-01-11T10:30", day: "Monday 11 January" })
    : status === "Appointment booked" || status === "Cancelled"
      ? (alternativeSlot ?? first)
      : undefined;
  const events = scheduled
    ? [event("Appointment booked", "8 Jan", scheduled, "14:15"), event("Invitation sent", "7 Jan")]
    : status === "Awaiting booking"
      ? [event("Invitation sent", "9 Jan")]
      : [];
  if (["Cancelled", "No-show", "Not required", "Completed"].includes(status))
    events.unshift(event(status, "12 Jan", undefined, "09:15"));
  return {
    status,
    party,
    ...people[party],
    host: host.name,
    medium: host.medium,
    duration: 30,
    events,
    history: historyText(events),
    scheduled,
    confirmed: scheduled ? "8 Jan" : undefined,
    occurred: status === "Completed" ? "2027-01-11" : undefined,
    notes: status === "Completed" ? "Agreed to check in again next week." : "",
  };
}
export function changeCall(c, { action, slot, occurred, notes }, actionDay = "12 Jan") {
  // A booking agreed on the phone has no client questionnaire or invitation step.
  if (action === "book" && (!slot || !["Not invited", "Awaiting booking", "Cancelled", "No-show"].includes(c.status)))
    return c;
  if (["invite", "both"].includes(action) && !["Not invited", "Cancelled", "No-show"].includes(c.status))
    return c;
  const status =
    {
      invite: "Awaiting booking",
      both: "Awaiting booking",
      cancel: "Cancelled",
      missed: "No-show",
      skip: "Not required",
      complete: "Completed",
      book: "Appointment booked",
      move: "Appointment booked",
      restore: "Not invited",
      withdraw: "Not invited",
    }[action] || c.status;
  const retain =
    ["Cancelled", "No-show", "Completed"].includes(status) &&
    !(c.status === "Appointment booked" && status === "Completed");
  const copy = {
    ...c,
    status,
    scheduled: slot || (retain ? c.scheduled : undefined),
    confirmed: slot ? actionDay : retain ? c.confirmed : undefined,
    occurred,
    notes: notes || "",
    question: action === "book" ? undefined : c.question,
  };
  const label =
    {
      invite: "Invitation sent",
      both: "Invitation sent",
      withdraw: "Invitation withdrawn",
      resend: "Invitation resent",
      move: c.scheduled ? "Rescheduled" : "Appointment booked",
    }[action] || status;
  copy.events = [event(label, actionDay, slot, "15:00"), ...c.events];
  copy.history = historyText(copy.events);
  return copy;
}
const actor = { name: "Alex Morgan", roleLabel: "Progressor", at: "2027-01-07T10:00:00Z" };
const record = () => ({
  transactionId: "demo",
  address: "14 Alder Grove, Bristol, BS9 3PL",
  vendor: { ...people.Vendor, id: "vendor", phone: "" },
  purchaser: { ...people.Purchaser, id: "purchaser", phone: "" },
  hasVendor: true,
  hasPurchaser: true,
  introDone: true,
  introDoneVendor: true,
  introDonePurchaser: true,
  introVendorBy: actor,
  introPurchaserBy: actor,
  notesVendor: {
    text: "Jo can stay with family for a few weeks. Check the buyer’s survey date before agreeing removals.",
    updatedAt: null,
  },
  notesPurchaser: {
    text: "Sam is renting. Needs a month’s notice and would like to move before Easter.",
    updatedAt: null,
  },
  moveVendor: { unavailableDates: [], flexibility: "somewhat", preferredCompletionDate: "2027-04-09" },
  movePurchaser: {
    unavailableDates: [],
    flexibility: "very",
    preferredCompletionDate: "2027-03-25",
    noticePeriod: "1m",
    needsNotice: true,
  },
  chainLinkId: "sample",
  chainId: "sample",
  chainIntel: {
    breakChainStance: "IF_REQUIRED",
    expectedTimescale: "8 to 10 weeks",
    breakChainConditions: "Can stay with family",
    chainNotes: "Check survey first.",
  },
  costs: { firstTimeBuyer: true, depositGBP: 85000, mortgageGBP: 340000, additionalProperty: false },
  tenure: "freehold",
  purchaseType: "mortgage",
  onward: { trackerExists: false, typeFactsSet: false },
  contactRoles: [],
  solVendor: {},
  solPurchaser: {},
});

export function introFixture(activeParty = null, newPurchaser = false) {
  const info = record();
  // Build a fresh example with no inherited answers, even in the introduction drawer.
  if (newPurchaser) {
    activeParty = "Purchaser";
    info.notesPurchaser = { text: "", updatedAt: null };
    info.movePurchaser = { unavailableDates: [] };
    info.costs = {};
    info.chainIntel = {};
    info.purchaseType = null;
  }
  if (activeParty) {
    info["introDone" + activeParty] = false;
    info["intro" + activeParty + "By"] = null;
    info.introDone = false;
  }
  let points = script;
  async function saveIntroCallNotesAction(_, side, text) {
    const entry = { text, updatedAt: new Date().toISOString() };
    info[side === "vendor" ? "notesVendor" : "notesPurchaser"] = entry;
    return entry;
  }
  async function saveMoveInfoAgentAction(_, side, patch) {
    Object.assign(info[side === "vendor" ? "moveVendor" : "movePurchaser"], patch);
  }
  async function saveChainIntelAction(_, patch) {
    Object.assign(info.chainIntel, patch);
  }
  async function saveClientCostsAgentAction(_, patch) {
    Object.assign(info.costs, patch);
  }
  async function savePurchaseTypeAction(_, v) {
    info.purchaseType = v;
  }
  async function updateContactAction({ id, phone, email }) {
    Object.assign(info[id], { phone, email });
    return { ok: true };
  }
  async function setOnwardTypeFactsAction({ tenure, purchaseType }) {
    Object.assign(info.moveVendor, { onwardTenure: tenure, onwardPurchaseType: purchaseType });
  }
  async function completeIntroCallAction(_, side) {
    const party = side === "vendor" ? "Vendor" : "Purchaser";
    info["introDone" + party] = true;
    info["intro" + party + "By"] = { ...actor, at: "2027-01-12T15:00:00Z" };
    info.introDone = info.introDoneVendor && info.introDonePurchaser;
  }
  async function getWelcomeCallScriptAction() {
    return { points, teamDefault: script };
  }
  async function updatePersonalWelcomeCallScript(value) {
    points = value ?? script;
    return { ok: true, points };
  }
  return {
    info,
    actions: {
      saveClientCostsAgentAction,
      saveMoveInfoAgentAction,
      saveIntroCallNotesAction,
      completeIntroCallAction,
      getWelcomeCallScriptAction,
      updatePersonalWelcomeCallScript,
      savePurchaseTypeAction,
      updateContactAction,
      setOnwardTypeFactsAction,
      saveChainIntelAction,
    },
  };
}
