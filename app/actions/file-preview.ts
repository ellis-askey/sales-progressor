"use server";

// Read-only extras for the All Files floating property preview — the few things
// the list row doesn't already carry: the latest HUMAN note (gated), the next
// scheduled reminder, and the handling team's contact details. Everything here
// REUSES existing access-scoped services; it adds no business logic and writes
// nothing. Approved scope (2026-11-13): presentation + a read action only.
//
// Access safety: the file is loaded through getTransactionByScope (fail-closed,
// cross-agency safe) before anything else — a caller who can't read the file
// gets { ok:false, error:"not_found" }. The latest note is read via the SAME
// gated path the activity feed uses (getActivityTimeline with the real
// session agencyId), so a progression-business-private (businessOnly) note is
// never returned to the owning agency.

import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { applyAgencySolicitorOverrides } from "@/lib/services/solicitor-cc";
import { getAvatarPublicUrl } from "@/lib/supabase-storage";
import { getAccessScope } from "@/lib/security/access-scope";
import { canAgentAccessFile } from "@/lib/security/agent-file-access";
import { loadActiveRoundIds, contactRoundScopedOR } from "@/lib/services/round-scope";
import { getTransactionByScope } from "@/lib/services/transactions";
import { getLatestVisibleNote } from "@/lib/services/comms";
import { getReminderLogsForTransaction } from "@/lib/services/reminders";
import { classifyReminder, type ReminderBucket } from "@/lib/reminders/classify";
import { isTerminalSale } from "@/lib/transactions/status";
import { renderChaseCardCopy } from "@/lib/chase/chase-card-copy";
import { getActionHolder } from "@/lib/chase/action-holders";
import { joinNames } from "@/lib/services/chase-recipients";
import { extractFirstName } from "@/lib/contacts/displayName";

export type PreviewPerson = {
  id: string;
  name: string;
  image: string | null;
  // Their job title verbatim (the preview renders it, falling back by slot).
  jobTitle: string | null;
  email: string;
  phone: string | null;
  // Which slot filled this — the owning agent/client-manager vs the assigned
  // progressor — so the panel can label sensibly when no job title is set.
  slot: "agent" | "assigned";
};

export type PreviewClient = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  // Which side of the sale they sit on, so the preview can label them
  // Seller / Buyer and tint the avatar to match.
  role: "vendor" | "purchaser";
};

export type PreviewSolicitor = {
  firmId?: string | null;
  contactId?: string | null;
  side: "vendor" | "purchaser";
  firmName: string | null;
  name: string | null; // the named handler, if any
  email: string | null;
  phone: string | null;
  secondaryEmail: string | null; // assistant/secretary CC
};

export type PreviewNote = {
  body: string;
  author: string | null;
  at: string; // ISO
  isSetup: boolean; // a new-sale setup note
};

export type PreviewReminder = {
  dueAt: string; // ISO
  label: string;
  state: ReminderBucket;
  // The named party the chase is addressed to (client first names joined, or the
  // firm), and what they need to do — composed from the same hand-authored
  // sources the Reminders page uses. Null when the milestone has no card copy.
  who: string | null;
  ask: string | null;
};

// ── Enriched reminder copy ──────────────────────────────────────────────────
// WHO a chase is addressed to (action-holders) + WHAT they need to do
// (chase-card-copy), filled with the file's real names. Client-safe strings.
const RECEIPT_REFRAME: Record<string, (firm: string) => string> = {
  // VM3 / PM21: the card copy is written from the solicitor's side, but the
  // chase is addressed to the client (they confirm receipt) — so reframe.
  VM3: (firm) => `They need to confirm ${firm}'s welcome pack has arrived.`,
  PM21: (firm) => `They need to confirm their final report from ${firm} has arrived.`,
};

function theyLine(line: string): string {
  const m = line.match(/\bneeds? to\b/);
  if (!m || m.index === undefined) return line;
  return `They need to ${line.slice(m.index + m[0].length).trimStart()}`;
}
function sideClientNames(clients: PreviewClient[], side: "vendor" | "purchaser"): string[] {
  return clients.filter((c) => c.role === side).map((c) => extractFirstName(c.name)).filter(Boolean);
}
function sideFirm(solicitors: PreviewSolicitor[], side: "vendor" | "purchaser"): string | null {
  return solicitors.find((s) => s.side === side)?.firmName ?? null;
}
function partyName(holder: string | undefined, clients: PreviewClient[], solicitors: PreviewSolicitor[]): string | null {
  const clientsOf = (side: "vendor" | "purchaser") => {
    const n = sideClientNames(clients, side);
    return n.length ? joinNames(n) : null;
  };
  switch (holder) {
    case "seller": return clientsOf("vendor") ?? "the seller";
    case "buyer": return clientsOf("purchaser") ?? "the buyer";
    case "seller_solicitor": return sideFirm(solicitors, "vendor") ?? "the seller's solicitor";
    case "buyer_solicitor": return sideFirm(solicitors, "purchaser") ?? "the buyer's solicitor";
    case "agent": return "the agent";
    default: return null;
  }
}
function composeReminderCopy(
  code: string | null,
  clients: PreviewClient[],
  solicitors: PreviewSolicitor[],
): { who: string; ask: string } | null {
  if (!code) return null;
  const spec = getActionHolder(code);
  if (!spec || spec.kind === "excluded") return null; // notification-only, not chased
  const side: "vendor" | "purchaser" = code.startsWith("PM") ? "purchaser" : "vendor";
  const names = sideClientNames(clients, side);
  const clientNames = names.length ? joinNames(names) : side === "vendor" ? "the seller" : "the buyer";
  const firm = sideFirm(solicitors, side) ?? (side === "vendor" ? "the seller's solicitor" : "the buyer's solicitor");
  const copy = renderChaseCardCopy(code, clientNames, firm, names.length <= 1);
  if (!copy) return null;
  const who = partyName(spec.holder, clients, solicitors) ?? clientNames;
  const ask = RECEIPT_REFRAME[code]?.(firm) ?? theyLine(copy.line);
  return { who, ask };
}

export type FilePreviewExtras = {
  ok: true;
  people: PreviewPerson[];
  clients: PreviewClient[];
  solicitors: PreviewSolicitor[];
  note: PreviewNote | null;
  reminder: PreviewReminder | null;
};
export type FilePreviewResult = FilePreviewExtras | { ok: false; error: "not_found" | "failed" };

export async function getFilePreviewExtras(id: string, opts?: { contactsOnly?: boolean; includeSolicitorAssignment?: boolean }): Promise<FilePreviewResult> {
  try {
    const session = await requireSession();
    const scope = getAccessScope(session);

    // Access gate — fail-closed. Also the source for the handling-team ids.
    const tx = await getTransactionByScope(id, scope);
    if (!tx) return { ok: false, error: "not_found" };

    // Horizontal-access gate: getTransactionByScope scopes a negotiator to the
    // whole agency, but opening/editing a file is own-files-or-see-all. Match
    // the file-open gate so the preview never returns client/solicitor PII for a
    // file this user could not open. (See lib/security/agent-file-access.ts.)
    if (!(await canAgentAccessFile(session, { agentUserId: tx.agentUserId, assignedUserId: tx.assignedUserId }))) {
      return { ok: false, error: "not_found" };
    }

    const terminal = isTerminalSale(tx.status);

    // ── Handling team (the "Handled by" people, now preview-only) ──
    // getTransactionByScope selects assignedUser {id,name,image} but not the
    // agent, and neither with email/phone — so fetch both users directly.
    const ids = Array.from(new Set([tx.agentUserId, tx.assignedUserId].filter((x): x is string => !!x)));
    const users = ids.length
      ? await prisma.user.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true, image: true, jobTitle: true, email: true, phone: true },
        })
      : [];
    const byId = new Map(users.map((u) => [u.id, u]));
    const people: PreviewPerson[] = [];
    const seen = new Set<string>();
    for (const [uid, slot] of [[tx.agentUserId, "agent"], [tx.assignedUserId, "assigned"]] as const) {
      if (!uid || seen.has(uid)) continue;
      const u = byId.get(uid);
      if (!u) continue;
      seen.add(uid);
      people.push({ id: u.id, name: u.name, image: getAvatarPublicUrl(u.image), jobTitle: u.jobTitle, email: u.email, phone: u.phone, slot });
    }

    // ── Clients (principal sellers + buyers) with contact details. Sellers
    // (vendors) first, then buyers, each labelled by their side. ──
    // Round-scope purchasers to the ACTIVE buyer round — on a relisted file the
    // old (fallen-through) buyer must not appear here; they live only in the
    // old-buyer history. Vendors are file-level and pass unconditionally.
    const activeRoundIds = await loadActiveRoundIds({ id });
    const clientRows = await prisma.contact.findMany({
      where: {
        propertyTransactionId: id,
        roleType: { in: ["vendor", "purchaser"] },
        isPrincipal: true,
        OR: contactRoundScopedOR(activeRoundIds),
      },
      select: { id: true, name: true, email: true, phone: true, roleType: true },
    });
    const clients: PreviewClient[] = clientRows
      .map((c) => ({ id: c.id, name: c.name, email: c.email, phone: c.phone, role: (c.roleType === "vendor" ? "vendor" : "purchaser") as "vendor" | "purchaser" }))
      .sort((a, b) => (a.role === b.role ? 0 : a.role === "vendor" ? -1 : 1));

    // ── Solicitors (firm name + the handler's contact details). A dedicated
    // read keyed by the id already proven in scope above, so it's Law-7 safe.
    const sol = await prisma.propertyTransaction.findUnique({
      where: { id },
      select: {
        agencyId: true,
        vendorSolicitorFirm:       { select: { id: true, name: true } },
        purchaserSolicitorFirm:    { select: { id: true, name: true } },
        vendorSolicitorContact:    { select: { id: true, name: true, email: true, phone: true, secondaryEmail: true } },
        purchaserSolicitorContact: { select: { id: true, name: true, email: true, phone: true, secondaryEmail: true } },
      },
    });
    const solicitors: PreviewSolicitor[] = [];
    if (sol) {
      await applyAgencySolicitorOverrides(sol);
      const vFirm = sol.vendorSolicitorFirm?.name ?? null, vC = sol.vendorSolicitorContact;
      if (vFirm || vC) solicitors.push({ side: "vendor", ...(opts?.includeSolicitorAssignment ? { firmId: sol.vendorSolicitorFirm?.id, contactId: vC?.id } : {}), firmName: vFirm ?? vC?.name ?? null, name: vC?.name ?? null, email: vC?.email ?? null, phone: vC?.phone ?? null, secondaryEmail: vC?.secondaryEmail ?? null });
      const pFirm = sol.purchaserSolicitorFirm?.name ?? null, pC = sol.purchaserSolicitorContact;
      if (pFirm || pC) solicitors.push({ side: "purchaser", ...(opts?.includeSolicitorAssignment ? { firmId: sol.purchaserSolicitorFirm?.id, contactId: pC?.id } : {}), firmName: pFirm ?? pC?.name ?? null, name: pC?.name ?? null, email: pC?.email ?? null, phone: pC?.phone ?? null, secondaryEmail: pC?.secondaryEmail ?? null });
    }

    // ── Latest human note ── focused, access-scoped read that shares the
    // activity feed's EXACT visibility gating (lib/services/comms.ts →
    // visibleCommsWhere), narrowed to the newest non-automated internal_note. No
    // full timeline, no media signing. Private (businessOnly) progressor notes
    // stay hidden from agencies because the real agencyId is passed through.
    let note: PreviewNote | null = null;
    if (!opts?.contactsOnly) {
      try {
        const latest = await getLatestVisibleNote(id, session.user.agencyId);
        if (latest) note = { body: latest.body, author: latest.author, at: latest.at.toISOString(), isSetup: latest.isSetup };
      } catch {
        /* note stays null — the panel shows its empty state */
      }
    }

    // ── Next reminder ── live, un-paused sales only. A terminal sale has nothing
    // to chase; an on-hold sale's chasing is paused, so we surface the hold state
    // in the panel instead (from the row's existing holdInfo) rather than a
    // misleading "upcoming reminder".
    let reminder: PreviewReminder | null = null;
    if (!opts?.contactsOnly && !terminal && tx.status !== "on_hold") {
      try {
        // Internal-staff sessions carry agencyId as "" (lib/auth.ts), and
        // getReminderLogsForTransaction gates on a strict `=== null` — so the
        // empty string would scope to a non-existent agency and throw, leaving
        // the reminder null (the card then fell back to the row's next-step text
        // for every TSP user). Normalise "" → null.
        const logs = await getReminderLogsForTransaction(id, session.user.agencyId || null);
        const now = new Date();
        // Logs are ordered nextDueDate asc; the first still-active one is "next".
        const next = logs.find((l) => classifyReminder(l, now) !== "inactive");
        if (next?.nextDueDate) {
          const copy = composeReminderCopy(next.reminderRule?.targetMilestoneCode ?? null, clients, solicitors);
          reminder = {
            dueAt: new Date(next.nextDueDate).toISOString(),
            label: next.reminderRule?.name ?? "Follow-up",
            state: classifyReminder(next, now),
            who: copy?.who ?? null,
            ask: copy?.ask ?? null,
          };
        }
      } catch {
        /* reminder stays null */
      }
    }

    return { ok: true, people, clients, solicitors, note, reminder };
  } catch {
    return { ok: false, error: "failed" };
  }
}
