"use server";

// Data for the Chain-tab right panel (the swap from Sale health): a mini steps
// view per side + the default notes feed (typed notes, logged calls, step
// confirmations and not-required). Read-only + access-scoped (Law 7). Fetched
// lazily client-side, only on the Chain tab, so no other tab pays for it.

import { requireSession } from "@/lib/session";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { prisma } from "@/lib/prisma";
import { getMilestonesCached, getActivityTimelineCached } from "@/lib/services/cached-fetchers";
import type { ActivityEntry } from "@/lib/services/comms";
import { getMilestoneCopy } from "@/lib/portal-copy";

export type SidePanelStep = { code: string; label: string; state: "done" | "next" | "todo"; date: string | null };
// The chain rail reuses the Activity tab's card renderer (ActivityTimeline), so it
// returns the rich ActivityEntry rows — filtered to EXACTLY the set it always showed
// (typed notes, logged calls, step confirmations, not-required) — plus the props that
// renderer needs to resolve avatars and enable reactions.
export type ChainFeedProps = {
  currentUserId: string;
  currentUserName: string;
  currentUserImage: string | null;
  currentUserRole: string;
  teamMembers: { id: string; name: string; image: string | null; role: "agent" | "progressor" }[];
  contacts: { id: string; name: string }[];
};
export type ChainSidePanelData = { seller: SidePanelStep[]; buyer: SidePanelStep[]; entries: ActivityEntry[]; feed: ChainFeedProps };

// Feed-only confirmation wording. A few email hero labels read fine as an email
// header but wrong as a past-tense confirmation in this feed ("Property forms to
// complete", "Contract ready to sign"), and PM2 has no client email at all so it
// would fall back to its infinitive to-do label. These override the feed label
// WITHOUT touching the client emails (which keep their own hero labels).
const FEED_CONFIRM_LABEL: Record<string, string> = {
  PM2: "Memorandum of sale issued",
  VM5: "Property forms received",
  VM16: "Contract issued to sign",
  PM22: "Contract issued to sign",
};

// The concise done-state label for a step — the email hero label for the step's
// own side ("Solicitor instructed", "Mortgage application submitted", "Searches
// ordered"), with the feed-only overrides above applied. Otherwise the single
// source of truth with the client emails.
function shortLabel(code: string): string {
  if (FEED_CONFIRM_LABEL[code]) return FEED_CONFIRM_LABEL[code];
  const copy = getMilestoneCopy(code);
  const side = code.startsWith("PM") ? copy.emailCopy?.purchaser : copy.emailCopy?.vendor;
  return side?.heroLabel ?? copy.label ?? code;
}

function ordinal(n: number): string {
  const v = n % 100;
  const suffix = v >= 11 && v <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
}
// "19th October 2027" — UK time so a date-only event date never slips a day.
function formatOrdinalDate(d: Date): string {
  const day = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric" }).format(d));
  const month = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", month: "long" }).format(d);
  const year = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric" }).format(d);
  return `${ordinal(day)} ${month} ${year}`;
}

export async function getChainSidePanelData(transactionId: string): Promise<ChainSidePanelData | null> {
  const session = await requireSession();
  const scope = getAccessScope(session);
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: { id: true, agencyId: true },
  });
  if (!tx) return null;

  const [milestones, activity, me, teamMembers, contacts] = await Promise.all([
    getMilestonesCached(transactionId, tx.agencyId).catch(() => null),
    getActivityTimelineCached(transactionId, tx.agencyId).catch(() => [] as ActivityEntry[]),
    // Current user's avatar — session doesn't carry it (optimistic rows need it).
    prisma.user.findUnique({ where: { id: session.user.id }, select: { image: true } }).catch(() => null),
    // The file's internal team — mentionable in a note/comment. Mirrors ActivityPanel.
    (async () => {
      const [agencyUsers, txa] = await Promise.all([
        prisma.user.findMany({ where: { agencyId: tx.agencyId }, select: { id: true, name: true, image: true, role: true } }).catch(() => []),
        prisma.propertyTransaction.findFirst({ where: { id: transactionId }, select: { assignedUser: { select: { id: true, name: true, image: true, role: true } } } }).catch(() => null),
      ]);
      const toActor = (r: string): "agent" | "progressor" => (r === "sales_progressor" || r === "admin" || r === "superadmin" ? "progressor" : "agent");
      const map = new Map<string, { id: string; name: string; image: string | null; role: "agent" | "progressor" }>();
      for (const u of agencyUsers) if (u.name) map.set(u.id, { id: u.id, name: u.name, image: u.image ?? null, role: toActor(u.role) });
      const a = txa?.assignedUser;
      if (a?.name) map.set(a.id, { id: a.id, name: a.name, image: a.image ?? null, role: toActor(a.role) });
      return [...map.values()];
    })(),
    prisma.contact.findMany({ where: { propertyTransactionId: transactionId }, select: { id: true, name: true } }).catch(() => []),
  ]);

  const toSteps = (
    defs: { code: string; isComplete: boolean; isNotRequired: boolean; completion: { eventDate: Date | null; completedAt: Date | null } | null }[] | undefined,
  ): SidePanelStep[] => {
    if (!defs) return [];
    let nextAssigned = false;
    return defs
      .filter((d) => !d.isNotRequired)
      .map((d): SidePanelStep => {
        if (d.isComplete) {
          // The user's own event date if they set one ("this happened on…"),
          // else when it was confirmed.
          const when = d.completion?.eventDate ?? d.completion?.completedAt ?? null;
          return { code: d.code, label: shortLabel(d.code), state: "done", date: when ? formatOrdinalDate(when) : null };
        }
        if (!nextAssigned) { nextAssigned = true; return { code: d.code, label: shortLabel(d.code), state: "next", date: null }; }
        return { code: d.code, label: shortLabel(d.code), state: "todo", date: null };
      });
  };

  const seller = toSteps(milestones?.vendor);
  const buyer = toSteps(milestones?.purchaser);

  // Keep EXACTLY the same set we always showed — step confirmations + not-required,
  // plus a person's typed notes and logged calls — but return the rich ActivityEntry
  // so the rail renders each with the Activity tab's own card (ActivityTimeline).
  // Everything else (emails, chases, portal views, reminders, system notes) is still
  // excluded. createdByRole separates a person's note/call from a system log entry.
  const entries = activity
    .filter((e) =>
      e.kind === "milestone" ||
      (e.kind === "comm" && !!e.createdByRole && (e.method === "phone" || (e.type === "internal_note" && e.method == null))),
    )
    .slice(0, 50);

  return {
    seller,
    buyer,
    entries,
    feed: {
      currentUserId: session.user.id,
      currentUserName: session.user.name ?? "You",
      currentUserImage: me?.image ?? null,
      currentUserRole: session.user.role,
      teamMembers,
      contacts,
    },
  };
}
