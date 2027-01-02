import { excludeSuppressed } from "@/lib/email/queue-delivery";
import { assignedTransactionWhere } from "@/lib/security/access-scope";
// lib/services/comms.ts
// Sprint 5: Communication record CRUD and activity timeline queries.
// Sprint 7: Added AI generation fields (chaseTaskId, generatedText, tone, wasAiGenerated, wasEdited)
//           and chaseCount increment on outbound chase comms.

import { prisma } from "@/lib/prisma";
import { resolveSolicitorContactForAgency } from "@/lib/services/solicitor-cc";
import type { CommType, CommMethod, OutboundStatus, Prisma } from "@prisma/client";
import type { EmailSuggestion } from "@/lib/services/email-read";
import { pushToTransaction } from "@/lib/services/push";
import { sendEmail } from "@/lib/email";
import { resolveAgencySenderForTransaction } from "@/lib/email/agency-sender";
import { resolveEmailTheme } from "@/lib/email/brand-theme";
import { buildClientUpdateEmail } from "@/lib/emails/client-update-email";
import { touchLastActivity } from "@/lib/services/activity";
import { buildGreeting } from "@/lib/portal-copy";
import { scopeOwnershipWhere, TSP_ONLY_TX_WHERE, type AccessScope } from "@/lib/security/access-scope";
import { extractFirstName } from "@/lib/contacts/displayName";
import { isActiveRoundContact } from "@/lib/contacts/round-scope";
import { chaseRecordId, commitChaseLog, scopedChaseTask } from "@/lib/services/chase-log";
import { applyChaseToTask } from "@/lib/services/reminders";
import { postChaseEcho } from "@/lib/services/chase-echo";
import type { EchoSide } from "@/lib/portal/chase-echo-copy";
import { forRound, milestoneScopeWhere, type MilestoneScope } from "@/lib/services/milestone-scope";
import { confirmationSentence, resolveConfirmer } from "@/lib/updates-copy";
import { confirmationSubtext, confirmerBucket } from "@/lib/milestone-confirmation-subtext";
import { getWhatsAppMediaSignedUrlMap } from "@/lib/supabase-storage";
import type { ActorRole } from "@/components/ui/Avatar";

// ─── Types ────────────────────────────────────────────────────────────────────

// A reply hanging under a top-level activity note (internal-only, Phase 2). A
// reply is itself an `internal_note` whose `parentNoteId` points at the note it
// answers; threads are exactly one level deep. Author name/photo/actor are
// resolved EXACTLY as a top-level comm row (same resolveCommActor), so a reply
// renders with identical identity. Never client-visible — replies are excluded
// from the portal feed (see getPortalTimeline).
export type NoteReply = {
  id: string;
  content: string;
  at: Date;
  createdById: string | null;
  createdByName: string | null;
  createdByImage: string | null;
  createdByRole: string | null;
  actorRole: ActorRole;
  actorName: string;
  actorImage: string | null;
  wasEdited: boolean;
  // Real last-edit time of the reply (null = never edited).
  editedAt: Date | null;
  // Whether the author may edit this reply's text. A reply is always an own
  // internal note, so this is the manual-log rule (isAuthorEditableComm) applied
  // to the reply row; the UI pairs it with the own-only check.
  editableByAuthor: boolean;
  // Emoji reactions on this reply, aggregated as { emoji, users[] }. Empty when
  // nobody has reacted. (Activity comment thread.)
  reactions: CommReaction[];
};

export type ActivityEntry =
  | {
      kind: "milestone";
      id: string;
      at: Date | null;
      summaryText: string | null;
      milestoneName: string;
      milestoneCode: string;
      completedByName: string | null;
      isNotRequired: boolean;
      confirmedByClient: boolean;
      confirmerName: string | null;
      // Inline "{who} confirmed {clause}" sentence + the confirmer's name/photo,
      // so the timeline reads as one line (matches the agent Updates feed).
      // who = the agent/progressor's full name, the client's name(s), or the
      // solicitor firm. See lib/updates-copy.ts confirmationSentence.
      sentence: string;
      byName: string | null;
      byImage: string | null;
      // Avatar/colour for the person who completed the step.
      actorRole: ActorRole;
      actorName: string;
      actorImage: string | null;
      // Approved one-line progress note shown under the sentence. Keyed by
      // milestone code + who confirmed. Null for skipped steps or any
      // code/confirmer pairing with no supplied line. See
      // lib/milestone-confirmation-subtext.ts.
      subtext: string | null;
      // Emoji reactions + threaded internal comments on this milestone row (the
      // same discussion affordance as a comm row). Comments anchor to the
      // MilestoneCompletion via OutboundMessage.parentMilestoneId.
      reactions: CommReaction[];
      replies: NoteReply[];
    }
  | {
      kind: "comm";
      id: string;
      at: Date;
      type: CommType;
      method: CommMethod | null;
      // Delivery channel (e.g. "in_app" for a portal note vs "email" for a real
      // email) — lets the activity badge tell a Portal update apart from a
      // "System email". Optional so optimistic client-side rows can omit it.
      channel?: string;
      content: string;
      createdById: string | null;
      createdByName: string | null;
      createdByImage: string | null;
      createdByRole: string | null;
      contactNames: string[];
      // Raw fields exposed so the inline edit form on ActivityTimeline can
      // pre-populate without a second round-trip. contactIds drives the
      // contact picker; visibleToClient drives the toggle; wasEdited drives
      // the "(edited)" indicator next to the timestamp.
      contactIds: string[];
      // Recipient shown as a pill when the message went to someone who ISN'T a
      // Contact on the file — e.g. an agency agent (a User). Client emails leave
      // this null and name the recipient via contactIds instead. See
      // logAgentSystemEmailToActivity.
      recipientName: string | null;
      visibleToClient: boolean;
      wasEdited: boolean;
      // Last-edit time, surfaced as "edited {time}" next to the row. The
      // OutboundMessage row's updatedAt is bumped by @updatedAt on every edit,
      // so when wasEdited is true it IS the last-edit time. Only meaningful
      // then — null otherwise (and for rows that can't be edited).
      editedAt: Date | null;
      wasAiGenerated: boolean;
      isAutomated: boolean;
      // True = a system-generated audit/change-log line (e.g. "Purchase price
      // updated…"), not a written note. Drives the Activity filter's "Audit
      // trail" bucket. See prisma OutboundMessage.isAuditNote.
      isAuditNote: boolean;
      tone: string | null;
      // "Setup note" marks internal notes written from the new-sale
      // form's notes box (2026-08-19) — the Notes card pins these.
      subject: string | null;
      // For synced inbound emails: the full untrimmed original (quoted history +
      // signature), when it differs from the cleaned `content`. Null when there's
      // nothing extra to show. Drives the "show original" toggle. (Phase B.)
      rawOriginal: string | null;
      // Email conversation id (synced inbound emails only; null otherwise). Used
      // to group a back-and-forth into one thread card in the feed. (Phase C.)
      conversationId: string | null;
      // AI read of a synced inbound email: a one-line summary + suggested
      // milestone/chain-step confirms or to-dos, each carrying its ORIGINAL index
      // (so accept/dismiss target the right stored suggestion). Dismissed ones are
      // filtered out; null when nothing is left to show. Suggest-only. (Phase D.)
      aiRead: { summary: string; suggestions: (EmailSuggestion & { index: number })[] } | null;
      // Signature → contact phone suggestion (synced inbound emails only). Present
      // when the sender is a known contact missing a phone and their signature had
      // one. Cleared once applied or dismissed. Suggest-only. (Phase F2.)
      contactSuggestion: { contactId: string; contactName: string; phone: string } | null;
      // WhatsApp: resolved sender display name + stored media (null for other
      // channels). senderLabel is shown as the row's author. mediaUrl is a
      // ready-to-use signed URL (or null); mediaType drives how it renders.
      senderLabel: string | null;
      mediaUrl: string | null;
      mediaType: string | null;
      // Email attachments filed to the Documents tab (synced inbound mail and
      // agent-sent mail), read from providerWebhookData.attachments. Rendered as
      // 📎 markers on the row. Optional so optimistic client rows can omit it.
      attachments?: { filename: string; size: number }[] | null;
      // Who the row represents — avatar photo/colour + name + optional sublabel
      // ("Seller" / "Buyer" / "Solicitor"). See resolveActor.
      actorRole: ActorRole;
      actorName: string;
      actorImage: string | null;
      actorSubLabel: string | null;
      // Delivery status for OUTBOUND emails, from the SendGrid webhook: "sent"
      // (no confirmation yet / mailbox-routed), "delivered" (reached the inbox
      // server) or "bounced" (never arrived — reason powers a tooltip). Null for
      // inbound, internal notes, WhatsApp and non-email rows (no dot shown).
      // Optional so optimistic client rows + other builders can omit it.
      delivery?: { state: "sent" | "delivered" | "bounced"; reason: string | null } | null;
      // Replies hanging under this note (one level deep, oldest-first). Empty for
      // every non-note comm and for notes with no replies. Reply rows are excluded
      // from the top-level feed (parentNoteId null in the query) — they only ever
      // appear here, nested under their parent note. (Note threading, Phase 2.)
      replies: NoteReply[];
      // Whether the person who LOGGED this row may edit its text: a manual log
      // (note or manually-logged outbound), never a real send / automated /
      // inbound. Single source of truth: isAuthorEditableComm. The UI pairs it
      // with the own-only (createdById) + not-optimistic check before showing
      // the pencil. (Author-edit broadening, 2026-11.)
      editableByAuthor: boolean;
      // Emoji reactions on this row, aggregated as { emoji, users[] }. Empty when
      // nobody has reacted. (Activity comment thread.)
      reactions: CommReaction[];
    };

// ─── Author-edit rule (single source of truth) ─────────────────────────────────
// A comm row's CONTENT is editable by the person who logged it when it is a
// MANUAL LOG — a note, or a manually-logged outbound (logged call / SMS / email,
// etc.) — and is NOT an actually-sent email (real sends carry providerMessageId
// / sentEmailHtml), NOT automated, and NOT inbound (received rows are never
// editable). The own-only check (createdById === the current user) is applied by
// each caller — the edit guard (updateCommunicationRecord) and the UI — not here.
// Used BOTH to compute the feed's `editableByAuthor` flag and to gate the guard,
// so the two can never drift.
export function isAuthorEditableComm(c: {
  type: CommType;
  isAutomated: boolean;
  providerMessageId: string | null;
  sentEmailHtml: string | null;
}): boolean {
  return (
    (c.type === "internal_note" || c.type === "outbound")
    && !c.isAutomated
    && !c.providerMessageId
    && !c.sentEmailHtml
  );
}

// ─── Actor role helpers (activity avatars) ─────────────────────────────────────

// Internal-staff role → progressor (SP team) vs agent (customer agency).
function userRoleToActor(role: string | null | undefined): ActorRole {
  if (role === "sales_progressor" || role === "admin" || role === "superadmin") return "progressor";
  return "agent"; // director / negotiator / viewer / anything else
}
// Contact role → seller / buyer / solicitor(grey). Broker + other → grey too.
function contactRoleToActor(roleType: string | null | undefined): ActorRole {
  if (roleType === "vendor") return "seller";
  if (roleType === "purchaser") return "buyer";
  return "solicitor";
}
function actorSubLabel(role: ActorRole): string | null {
  if (role === "seller") return "Seller";
  if (role === "buyer") return "Buyer";
  if (role === "solicitor") return "Solicitor";
  return null; // progressor / agent / system carry no sublabel
}

// Portal-view notes historically read "Name (vendor) viewed their client
// portal…". The side is now shown by the actor's coloured avatar, so the "(role)"
// is stripped for display (the source no longer writes it — see
// lib/services/portal.ts). Only touches the portal-view line; other content is
// returned untouched.
function stripPortalViewSide(content: string): string {
  return content.replace(
    /^(.+?) \((?:vendor|purchaser|buyer|seller|broker|solicitor)\) (viewed their client portal)/i,
    "$1 $2",
  );
}

// ─── Queries ──────────────────────────────────────────────────────────────────

// Single source of truth for which OutboundMessage rows are visible in a file's
// activity feed. Used by BOTH getActivityTimeline (the full feed) and
// getLatestVisibleNote (the file-preview's focused note read) so the two can
// never drift. Each clause and its rationale is documented at the original call
// site inside getActivityTimeline:
//   · businessOnly: progression-business-private notes hidden from the owning
//     agency's staff (agencyId non-null ONLY for director/negotiator viewers).
//   · NOT automated-chase bookkeeping internal_notes (they live in the chase
//     timeline now).
//   · WhatsApp excluded from the feed (its own surface) — null-safe so notes
//     (method = null) are kept.
//   · Round scoping: buyer-attributed comms scope to the active round; file-level
//     (NULL buyerRound) rows pass if they post-date the active round.
export function visibleCommsWhere(args: {
  transactionId: string;
  agencyId: string | null;
  activeBuyerRoundId: string | null;
  activeRoundCreatedAt: Date | null;
}): Prisma.OutboundMessageWhereInput {
  return {
    transactionId: args.transactionId,
    ...(args.agencyId !== null ? { businessOnly: false } : {}),
    NOT: { type: "internal_note", isAutomated: true, chaseTaskId: null },
    AND: [
      { OR: [{ method: null }, { method: { not: "whatsapp" } }] },
      ...(args.activeBuyerRoundId
        ? [{
            OR: [
              {
                buyerRoundId: null,
                ...(args.activeRoundCreatedAt ? { createdAt: { gte: args.activeRoundCreatedAt } } : {}),
              },
              { buyerRoundId: args.activeBuyerRoundId },
            ],
          }]
        : [{ buyerRoundId: null }]),
    ],
  };
}

export type LatestVisibleNote = { body: string; author: string | null; at: Date; isSetup: boolean };

// The latest HUMAN internal note a viewer is permitted to see — the exact same
// visibility rules as the activity feed (via visibleCommsWhere), narrowed to
// non-automated internal_notes and read as a single row. Lightweight by design
// (one indexed row, no milestones / portal messages / media signing) for the
// All Files floating preview. Access is gated the same way getActivityTimeline
// gates it: the owning-agency filter when agencyId is non-null; callers that
// need stricter per-scope access check it first (file-preview via
// getTransactionByScope). `isAutomated: false` matches the feed's own
// human-note selection exactly.
export async function getLatestVisibleNote(
  transactionId: string,
  agencyId: string | null,
): Promise<LatestVisibleNote | null> {
  const tx = await prisma.propertyTransaction.findFirst({
    where: agencyId ? { id: transactionId, agencyId } : { id: transactionId },
    select: { activeBuyerRoundId: true, activeBuyerRound: { select: { createdAt: true } } },
  });
  if (!tx) return null;

  const note = await prisma.outboundMessage.findFirst({
    where: {
      ...visibleCommsWhere({
        transactionId,
        agencyId,
        activeBuyerRoundId: tx.activeBuyerRoundId,
        activeRoundCreatedAt: tx.activeBuyerRound?.createdAt ?? null,
      }),
      type: "internal_note",
      isAutomated: false,
      // Skip portal-view log rows ("… viewed their client portal") — they're
      // internal_notes but tell the agent nothing, so they'd otherwise dominate
      // the preview's "Latest note". Same signal the Activity timeline hides.
      content: { not: { contains: "viewed their client portal" } },
      // Match the feed: replies (parentNoteId) and milestone comments
      // (parentMilestoneId) are nested under their target, never a standalone
      // "latest note". Keeps this focused read identical to getActivityTimeline.
      parentNoteId: null,
      parentMilestoneId: null,
    },
    orderBy: { createdAt: "desc" },
    select: { content: true, createdAt: true, subject: true, senderLabel: true, createdBy: { select: { name: true } } },
  });
  if (!note) return null;
  return {
    body: note.content,
    author: note.senderLabel ?? note.createdBy?.name ?? null,
    at: note.createdAt,
    isSetup: !!note.subject,
  };
}

export async function getActivityTimeline(
  transactionId: string,
  agencyId: string | null,
  // Phase 1 commit 4d — optional milestone scope. Default (omitted) =
  // active-round view used by the live agent file detail. The archived-
  // round view in Phase 1 commit 7/8 will pass forRound(archivedId, txId)
  // to read THAT round's PMs + vendor file-level. Comms are file-level
  // and not filtered by scope; only the milestone completions side is.
  milestoneScope?: MilestoneScope,
): Promise<ActivityEntry[]> {
  const tx = await prisma.propertyTransaction.findFirst({
    where: agencyId ? { id: transactionId, agencyId } : { id: transactionId },
    select: {
      id: true,
      agencyId: true,
      activeBuyerRoundId: true,
      // Pass 3 B2: relist-clean timeline. NULL-stamped rows (status-change
      // internal_notes, pre-Phase-0 unstamped rows) that pre-date the active
      // round's createdAt are old-sale residue. Filter them out so the live
      // timeline reads as just-this-sale, matching the buyer-attributed scope.
      activeBuyerRound: { select: { createdAt: true } },
      // agency name → outbound "Your team" sub-label (Email redesign Phase 1).
      agency: { select: { name: true } },
      // email added so an inbound email's sender can be resolved to the person
      // on the file (real sender identity, not "System"). (Email redesign P1.)
      contacts: { select: { id: true, name: true, roleType: true, image: true, isPrincipal: true, email: true, buyerRoundId: true } },
      // Solicitor contacts ride on the same outboundMessage.contactIds
      // array as vendor/purchaser contacts (CommsEntry lets the agent
      // toggle either row when logging the comm). They must be in the
      // same name-lookup map below, otherwise the .filter(Boolean) on
      // the result drops the solicitor IDs and the row renders without
      // their names — looks to the agent like the solicitor was never
      // attached at all.
      // email/secondaryEmail/image/firm added so an inbound email FROM a
      // solicitor resolves to "<name> · Buyer's solicitor · <firm>" with photo.
      vendorSolicitorContact:    { select: { id: true, name: true, email: true, secondaryEmail: true, image: true, firm: { select: { name: true } } } },
      purchaserSolicitorContact: { select: { id: true, name: true, email: true, secondaryEmail: true, image: true, firm: { select: { name: true } } } },
    },
  });
  if (!tx) throw new Error("Transaction not found");

  type ContactInfo = { name: string; roleType: string | null; image: string | null };
  const contactInfo = new Map<string, ContactInfo>(
    tx.contacts.map((c) => [c.id, { name: c.name, roleType: c.roleType ?? null, image: c.image ?? null }]),
  );
  // Solicitor contacts are a separate model (no roleType/image) — grey avatar.
  // Solicitor display names honour the sale agency's own variation.
  const effVendorSol = await resolveSolicitorContactForAgency(tx.vendorSolicitorContact, tx.agencyId);
  const effPurchaserSol = await resolveSolicitorContactForAgency(tx.purchaserSolicitorContact, tx.agencyId);
  if (tx.vendorSolicitorContact)
    contactInfo.set(tx.vendorSolicitorContact.id, { name: effVendorSol?.name ?? tx.vendorSolicitorContact.name, roleType: "solicitor", image: null });
  if (tx.purchaserSolicitorContact)
    contactInfo.set(tx.purchaserSolicitorContact.id, { name: effPurchaserSol?.name ?? tx.purchaserSolicitorContact.name, roleType: "solicitor", image: null });

  // ── Sender resolution for inbound emails (Email redesign Phase 1) ──
  // Map a sender's email address to the person on this file, so an inbound email
  // reads as a real person (name · role · firm, with their photo), never "System".
  // Built deterministically from existing contact + solicitor records — no AI.
  const normEmail = (e: string | null | undefined) => (e ?? "").toLowerCase().trim();
  const contactByEmail = new Map<string, { name: string; roleType: string | null; image: string | null }>();
  for (const c of tx.contacts) {
    const key = normEmail(c.email);
    if (key) contactByEmail.set(key, { name: c.name, roleType: c.roleType ?? null, image: c.image ?? null });
  }
  type SolActor = { name: string; image: string | null; firm: string | null; side: "Buyer" | "Seller" };
  const solicitorByEmail = new Map<string, SolActor>();
  const addSolicitor = (
    sc: { name: string; email: string | null; secondaryEmail: string | null; image: string | null; firm: { name: string } | null } | null,
    eff: { name: string; email: string | null; secondaryEmail: string | null } | null,
    side: "Buyer" | "Seller",
  ) => {
    if (!sc) return;
    // Display name = the agency's variation; MATCH on BOTH the shared and the
    // agency's email so an inbound reply from either address still resolves.
    const entry: SolActor = { name: eff?.name ?? sc.name, image: sc.image ?? null, firm: sc.firm?.name ?? null, side };
    for (const e of [sc.email, sc.secondaryEmail, eff?.email, eff?.secondaryEmail]) {
      const k = normEmail(e);
      if (k) solicitorByEmail.set(k, entry);
    }
  };
  addSolicitor(tx.vendorSolicitorContact, effVendorSol, "Seller");
  addSolicitor(tx.purchaserSolicitorContact, effPurchaserSol, "Buyer");
  const agencyName = tx.agency?.name ?? null;

  const scope = milestoneScope ?? forRound(tx.activeBuyerRoundId, transactionId);

  const [completions, comms] = await Promise.all([
    prisma.milestoneCompletion.findMany({
      where: {
        transactionId,
        state: { in: ["complete", "not_required"] },
        // Hide VM21 ("all enquiries satisfied", seller side): it's a pure
        // reflection of the buyer's PM20 and completes in the same write, so
        // surfacing both here double-reports the one confirmation. Mirrors the
        // global updates feed (lib/services/agent.ts).
        milestoneDefinition: { code: { notIn: ["VM21"] } },
        ...milestoneScopeWhere(scope),
      },
      orderBy: { completedAt: "desc" },
      include: {
        milestoneDefinition: { select: { name: true, code: true, side: true } },
        completedBy: { select: { name: true, image: true, role: true } },
        confirmedBySolicitorFirm: { select: { name: true } },
      },
    }),
    // Phase-2 PR 3 (OutboundMessage scoping): scope buyer-attributed
    // comms to the active round. File-level rows (buyerRoundId NULL —
    // vendor / shared / pre-Phase-0) pass through unchanged.
    // A relisted file no longer surfaces Sale 1's chase emails, portal-
    // action notes, or internal_notes about the fall-through buyer on
    // the live activity timeline.
    //
    // Pass 3 B2: NULL-stamped rows are further gated on
    // `createdAt >= activeBuyerRound.createdAt` so an old-sale
    // status-change internal_note doesn't leak through the "file-level"
    // branch. Legacy files (no active round) fall back to "all NULL".
    prisma.outboundMessage.findMany({
      // Visibility rules (private businessOnly notes, automated-chase
      // bookkeeping, WhatsApp exclusion, active-round scoping) are the single
      // source of truth in visibleCommsWhere above — shared with the file-preview
      // note read so the two can never drift. The behaviour is byte-identical to
      // the former inline where; see that helper for the per-clause rationale.
      where: {
        ...visibleCommsWhere({
          transactionId,
          agencyId,
          activeBuyerRoundId: tx.activeBuyerRoundId,
          activeRoundCreatedAt: tx.activeBuyerRound?.createdAt ?? null,
        }),
        // Note threading (Phase 2): the top-level feed lists only parent notes
        // and non-note comms. Reply rows (parentNoteId set) and milestone
        // comments (parentMilestoneId set) are fetched separately and nested
        // under their target, never shown as their own feed row.
        parentNoteId: null,
        parentMilestoneId: null,
      },
      orderBy: { createdAt: "desc" },
      include: {
        createdBy: { select: { name: true, image: true } },
      },
    }),
  ]);

  // #279: hide the auto-completed mirror half of a dual-linked pair, so a
  // bilateral confirm shows ONE entry (the side actually confirmed), not two.
  // Client portals are built elsewhere (lib/services/portal.ts) and still show
  // each client their own side.
  const milestoneEntries: ActivityEntry[] = completions.filter((c) => !c.reflected).map((c) => {
    const confirmedByClient = c.confirmedByPortal;
    const side = c.milestoneDefinition.side as "vendor" | "purchaser";
    // Scope buyer names to the ACTIVE round so a relisted file's timeline never
    // names an archived previous buyer alongside the new one.
    const activeRoundId = tx.activeBuyerRoundId ?? null;
    const sideContacts = tx.contacts
      .filter((ct) => ct.roleType === side && (side !== "purchaser" || activeRoundId === null || ct.buyerRoundId === null || ct.buyerRoundId === activeRoundId))
      .map((ct) => ({ id: ct.id, name: ct.name, isPrincipal: ct.isPrincipal }));

    // Classify who confirmed (a helper reads "on behalf of ...") and get the
    // side's PRINCIPAL names — helpers are never in the named list. Null = a
    // genuine system auto-confirm.
    const { confirmer, principals } = resolveConfirmer(c, sideContacts);

    const sentence = c.state === "not_required"
      ? (c.summaryText ?? c.milestoneDefinition.name)
      : confirmer
        ? confirmationSentence({ code: c.milestoneDefinition.code, side, confirmer, sideContacts: principals, milestoneName: c.milestoneDefinition.name, isDesktopValuation: c.milestoneDefinition.code === "PM6" && !c.eventDate })
        : (c.summaryText ?? c.milestoneDefinition.name);

    // The confirmer's name + photo for the inline avatar. For a portal confirm
    // this is the specific client; otherwise the completing user.
    const clientContact = confirmedByClient
      ? (tx.contacts.find((ct) => ct.id === c.confirmedByContactId)
         // Relist safety: the fallback (legacy rows with no confirmedByContactId)
         // must pick from the ACTIVE round only, not a fallen-through buyer.
         ?? tx.contacts.find((ct) => ct.roleType === side && (side !== "purchaser" || activeRoundId === null || ct.buyerRoundId === null || ct.buyerRoundId === activeRoundId)))
      : null;
    const byName = confirmedByClient ? (clientContact?.name ?? null) : (c.completedBy?.name ?? null);
    const byImage = confirmedByClient ? (clientContact?.image ?? null) : (c.completedBy?.image ?? null);

    return {
      kind: "milestone",
      id: c.id,
      at: c.completedAt,
      summaryText: c.summaryText,
      milestoneName: c.milestoneDefinition.name,
      milestoneCode: c.milestoneDefinition.code,
      completedByName: c.completedBy?.name ?? null,
      isNotRequired: c.state === "not_required",
      confirmedByClient,
      confirmerName: confirmedByClient ? "Client (portal)" : null,
      sentence,
      byName,
      byImage,
      // Client confirmation → that client's side (seller blue / buyer green);
      // a solicitor-firm confirmation → the solicitor briefcase; staff → their
      // role; otherwise system (TSP mark). Avoids greying real confirmers.
      actorRole: confirmedByClient
        ? (clientContact ? contactRoleToActor(clientContact.roleType) : "other")
        : c.completedBy ? userRoleToActor(c.completedBy.role)
        : c.confirmedBySolicitorFirmId ? "solicitor"
        : "system",
      actorName: byName ?? "System",
      actorImage: byImage,
      // Skipped steps carry no subtext; completed steps take the approved
      // line for their code + confirmer bucket (null when none supplied).
      subtext: c.state === "not_required"
        ? null
        : confirmationSubtext(c.milestoneDefinition.code, confirmerBucket(confirmer)),
      // Reactions + comments are enriched after the reactor-name map is built.
      reactions: [],
      replies: [],
    };
  });

  // Who a comm row represents: automated → system; a real logging user →
  // progressor/agent; otherwise (e.g. a synced inbound email) → the linked
  // contact (seller/buyer/solicitor).
  const resolveCommActor = (c: (typeof comms)[number]) => {
    if (c.isAutomated) return { role: "system" as ActorRole, name: "System", image: null, sub: null };
    // A solicitor-left update (the /s/<token> flow) is stored as an
    // internal_note but authored by the firm, carried on senderLabel. Show the
    // firm as the author rather than the file's agent (whose id we borrow for
    // createdById because the solicitor isn't a system user).
    if (c.type === "internal_note" && c.senderLabel) {
      return { role: "solicitor" as ActorRole, name: c.senderLabel, image: null, sub: null };
    }
    // A "viewed their client portal" note is logged under the assigned user's
    // id (the client isn't a system user), but the EVENT is the client viewing.
    // Show the CLIENT as the actor (their photo / side-tinted avatar), not the
    // progressor. The client's contact id is on contactIds. See
    // lib/services/portal.ts where the note is created.
    if (c.type === "internal_note" && c.content.includes("viewed their client portal")) {
      const viewer = c.contactIds.map((id) => contactInfo.get(id)).find(Boolean);
      if (viewer) {
        const role = contactRoleToActor(viewer.roleType);
        return { role, name: viewer.name, image: viewer.image, sub: actorSubLabel(role) };
      }
    }
    // A synced inbound email: resolve the SENDER (stored on recipientEmail /
    // recipientName for inbound) to the real person on the file — never "System".
    // (Email redesign Phase 1.) Deterministic: known contact → known solicitor →
    // raw sender metadata as a last resort.
    // Only a genuinely synced inbound email carries sender metadata
    // (recipientEmail). A manually-logged inbound call/text has none — it should
    // fall through to the createdById branch and show the agent who logged it,
    // not "Unknown sender".
    if (c.type === "inbound" && c.recipientEmail) {
      const from = normEmail(c.recipientEmail);
      const known = from ? contactByEmail.get(from) : undefined;
      if (known) {
        const role = contactRoleToActor(known.roleType);
        return { role, name: known.name, image: known.image, sub: actorSubLabel(role) };
      }
      const sol = from ? solicitorByEmail.get(from) : undefined;
      if (sol) {
        return {
          role: "solicitor" as ActorRole,
          name: sol.name,
          image: sol.image,
          sub: `${sol.side}'s solicitor${sol.firm ? ` · ${sol.firm}` : ""}`,
        };
      }
      // Unknown sender — show the genuine sender metadata, not "System".
      const rawName = (c.recipientName ?? "").trim();
      const name = rawName || c.recipientEmail || "Unknown sender";
      const sub = rawName && c.recipientEmail ? c.recipientEmail : null;
      return { role: "other" as ActorRole, name, image: null, sub };
    }
    if (c.createdById) {
      const role = userRoleToActor(c.createdByRole);
      // Outbound email from our side → identify it as the team. (Email P1.)
      const sub =
        c.type === "outbound" ? (agencyName ? `${agencyName} · Your team` : "Your team") : null;
      // Founder god mode safety net: a superadmin never surfaces by name to the
      // agency. god-mode's logActivity already skips writing agency-visible notes,
      // so this only ever catches a stray non-note record — masked to the team.
      if (c.createdByRole === "superadmin") {
        return { role, name: "The Sales Progressor team", image: null, sub };
      }
      return {
        role,
        name: c.createdBy?.name ?? "Team",
        image: c.createdBy?.image ?? null,
        sub,
      };
    }
    const info = c.contactIds.map((id) => contactInfo.get(id)).find(Boolean);
    if (info) {
      const role = contactRoleToActor(info.roleType);
      return { role, name: info.name, image: info.image, sub: actorSubLabel(role) };
    }
    return { role: "system" as ActorRole, name: "System", image: null, sub: null };
  };

  // Agent-sent portal messages/replies live in their own table (PortalMessage),
  // so the activity timeline never saw them. Surface them here as outbound
  // "in_app" comms (rendered exactly like any outbound), round-scoped like the
  // rest of the feed. Client-sent portal messages (fromClient) are excluded —
  // those belong to the two-way portal thread, not the agent activity feed.
  const portalMsgs = await prisma.portalMessage.findMany({
    where: {
      transactionId,
      fromClient: false,
      ...(tx.activeBuyerRoundId ? { OR: [{ buyerRoundId: null }, { buyerRoundId: tx.activeBuyerRoundId }] } : {}),
    },
    select: { id: true, content: true, createdAt: true, contactId: true, sentById: true, generatedText: true },
    orderBy: { createdAt: "desc" },
  });
  const senderIds = [...new Set(portalMsgs.map((p) => p.sentById).filter((v): v is string => !!v))];
  const senders = senderIds.length
    ? await prisma.user.findMany({ where: { id: { in: senderIds } }, select: { id: true, name: true, image: true, role: true } })
    : [];
  const senderMap = new Map(senders.map((u) => [u.id, u]));
  const portalAsComms = portalMsgs.map((p) => {
    const u = p.sentById ? senderMap.get(p.sentById) : null;
    return {
      id: `pm_${p.id}`,
      type: "outbound",
      method: null,
      channel: "in_app",
      content: p.content,
      createdById: p.sentById,
      createdBy: u ? { name: u.name, image: u.image } : null,
      createdByRole: u?.role ?? null,
      contactIds: [p.contactId],
      recipientName: null,
      recipientEmail: null,
      senderLabel: null,
      visibleToClient: true,
      wasEdited: false,
      wasAiGenerated: !!p.generatedText,
      isAutomated: false,
      isAuditNote: false,
      tone: null,
      subject: null,
      providerWebhookData: null,
      conversationId: null,
      sentAt: null,
      createdAt: p.createdAt,
      updatedAt: p.createdAt,
      chaseTaskId: null,
    } as unknown as (typeof comms)[number];
  });

  // Note threading (Phase 2): fetch EVERY reply for the notes on this file in one
  // query (no N+1), then group by parent in memory. Replies resolve their author
  // name/photo/actor through the SAME resolveCommActor as a top-level comm row, so
  // a reply renders with identical identity. Oldest-first within each thread.
  // A comment/reply can now anchor to ANY top-level comm row (note, email,
  // call, text, WhatsApp) — not just notes — so the whole feed is commentable.
  // The anchor is still parentNoteId → the parent OutboundMessage; the child is
  // itself an internal_note, excluded from the top-level feed (parentNoteId:null).
  const commentableIds = comms.map((c) => c.id);
  const milestoneIds = completions.map((c) => c.id);
  const [replyRows, milestoneCommentRows] = await Promise.all([
    commentableIds.length
      ? prisma.outboundMessage.findMany({
          where: { transactionId, type: "internal_note", parentNoteId: { in: commentableIds } },
          orderBy: { createdAt: "asc" },
          include: { createdBy: { select: { name: true, image: true } } },
        })
      : Promise.resolve([]),
    // Comments threaded under a MILESTONE row — anchored via parentMilestoneId.
    milestoneIds.length
      ? prisma.outboundMessage.findMany({
          where: { transactionId, type: "internal_note", parentMilestoneId: { in: milestoneIds } },
          orderBy: { createdAt: "asc" },
          include: { createdBy: { select: { name: true, image: true } } },
        })
      : Promise.resolve([]),
  ]);
  // Resolve every reactor's id → display name once (who-reacted hover). Reactors
  // are internal staff / agency users, so one User lookup covers the whole feed.
  const reactorIds = new Set<string>();
  for (const c of comms) for (const rx of parseReactions(c.reactions)) for (const u of rx.users) reactorIds.add(u);
  for (const r of replyRows) for (const rx of parseReactions(r.reactions)) for (const u of rx.users) reactorIds.add(u);
  for (const c of completions) for (const rx of parseReactions(c.reactions)) for (const u of rx.users) reactorIds.add(u);
  for (const r of milestoneCommentRows) for (const rx of parseReactions(r.reactions)) for (const u of rx.users) reactorIds.add(u);
  const reactorNames = new Map<string, string>();
  if (reactorIds.size) {
    const users = await prisma.user.findMany({ where: { id: { in: [...reactorIds] } }, select: { id: true, name: true } });
    for (const u of users) if (u.name) reactorNames.set(u.id, u.name);
  }
  const namedReactions = (raw: unknown): CommReaction[] =>
    parseReactions(raw).map((rx) => ({ ...rx, names: rx.users.map((u) => reactorNames.get(u) ?? null) }));

  // Group milestone comments by their milestone, as NoteReply rows (same shape /
  // identity resolution as a comm reply), then enrich each milestone entry with
  // its comments + reactions (names resolved above).
  const milestoneRepliesById = new Map<string, NoteReply[]>();
  for (const r of milestoneCommentRows) {
    if (!r.parentMilestoneId) continue;
    const actor = resolveCommActor(r);
    const reply: NoteReply = {
      id: r.id,
      content: r.content,
      at: r.sentAt ?? r.createdAt,
      createdById: r.createdById ?? null,
      createdByName: r.createdBy?.name ?? null,
      createdByImage: r.createdBy?.image ?? null,
      createdByRole: r.createdByRole ?? null,
      actorRole: actor.role,
      actorName: actor.name,
      actorImage: actor.image,
      wasEdited: r.wasEdited,
      editedAt: r.editedAt ?? (r.wasEdited ? r.updatedAt : null),
      editableByAuthor: isAuthorEditableComm(r),
      reactions: namedReactions(r.reactions),
    };
    const arr = milestoneRepliesById.get(r.parentMilestoneId) ?? [];
    arr.push(reply);
    milestoneRepliesById.set(r.parentMilestoneId, arr);
  }
  const completionReactionsById = new Map(completions.map((c) => [c.id, c.reactions]));
  for (const e of milestoneEntries) {
    if (e.kind !== "milestone") continue;
    e.reactions = namedReactions(completionReactionsById.get(e.id));
    e.replies = milestoneRepliesById.get(e.id) ?? [];
  }

  const repliesByParent = new Map<string, NoteReply[]>();
  for (const r of replyRows) {
    if (!r.parentNoteId) continue;
    const actor = resolveCommActor(r);
    const reply: NoteReply = {
      id: r.id,
      content: r.content,
      at: r.sentAt ?? r.createdAt,
      createdById: r.createdById ?? null,
      createdByName: r.createdBy?.name ?? null,
      createdByImage: r.createdBy?.image ?? null,
      createdByRole: r.createdByRole ?? null,
      actorRole: actor.role,
      actorName: actor.name,
      actorImage: actor.image,
      wasEdited: r.wasEdited,
      editedAt: r.editedAt ?? (r.wasEdited ? r.updatedAt : null),
      editableByAuthor: isAuthorEditableComm(r),
      reactions: namedReactions(r.reactions),
    };
    const arr = repliesByParent.get(r.parentNoteId) ?? [];
    arr.push(reply);
    repliesByParent.set(r.parentNoteId, arr);
  }

  const commEntries: ActivityEntry[] = [...comms, ...portalAsComms]
    // Hide tagged auto-replies / out-of-office from the default feed (Phase A2).
    // The row is still stored (providerWebhookData.autoReply) so it's recoverable.
    .filter(
      (c) =>
        !(
          c.type === "inbound" &&
          (c.providerWebhookData as { autoReply?: boolean } | null)?.autoReply === true
        ),
    )
    .map((c) => {
    const actor = resolveCommActor(c);
    return {
    kind: "comm",
    id: c.id,
    // sentAt = actual message time (set on backdated WhatsApp imports);
    // createdAt = row-logged time (the legacy default). Backfilled rows slot
    // into chronological position by sentAt; normal rows keep createdAt.
    at: c.sentAt ?? c.createdAt,
    type: c.type,
    method: c.method,
    channel: c.channel,
    content: stripPortalViewSide(c.content),
    createdById: c.createdById ?? null,
    createdByName: c.createdBy?.name ?? null,
    createdByImage: c.createdBy?.image ?? null,
    createdByRole: c.createdByRole ?? null,
    actorRole: actor.role,
    actorName: actor.name,
    actorImage: actor.image,
    actorSubLabel: actor.sub,
    contactNames: c.contactIds
      .map((id) => contactInfo.get(id)?.name)
      .filter(Boolean) as string[],
    contactIds: c.contactIds,
    recipientName: c.recipientName ?? null,
    visibleToClient: c.visibleToClient,
    wasEdited: c.wasEdited,
    // Real edit-time column now exists; fall back to updatedAt for notes edited
    // before the column landed (wasEdited true, editedAt still null). (Phase 2.)
    editedAt: c.editedAt ?? (c.wasEdited ? c.updatedAt : null),
    wasAiGenerated: c.wasAiGenerated,
    isAutomated: c.isAutomated,
    isAuditNote: c.isAuditNote ?? false,
    tone: c.tone,
    subject: c.subject ?? null,
    // Delivery dot: only for outbound emails. A bounced/failed status is the
    // high-value red; a delivered/opened status (or a deliveredAt stamp) is
    // green; everything else (not yet confirmed, or a mailbox-routed send with
    // no SendGrid events) is a neutral "sent". See the SendGrid webhook.
    delivery:
      c.type === "outbound" && c.method === "email"
        ? c.status === "bounced" || c.status === "failed"
          ? { state: "bounced" as const, reason: c.failureReason ?? null }
          : c.deliveredAt || c.status === "delivered" || c.status === "opened" || c.status === "clicked"
            ? { state: "delivered" as const, reason: null }
            // Audit §2.2: a still-"queued" row is UNCONFIRMED / in-flight (the
            // claim-first engine pre-creates each attempt as "queued" and flips it
            // to "sent" only on confirmed provider acceptance). It is NOT a sent
            // chase, so show no delivery dot until it's confirmed — never a "sent".
            : c.status === "queued"
              ? null
              : { state: "sent" as const, reason: null }
        : null,
    rawOriginal: (() => {
      if (c.type !== "inbound") return null;
      const raw = (c.providerWebhookData as { raw?: string } | null)?.raw;
      const r = typeof raw === "string" ? raw.trim() : "";
      return r && r !== (c.content ?? "").trim() ? r : null;
    })(),
    // Thread key (Stage 4): group a conversation by its root message so SENT
    // emails and their replies show together, not just inbound. The References
    // root is the stable thread id across every client; fall back to this
    // message's own Message-ID (it IS the root of its thread) and finally to the
    // Outlook conversation id. Email only — notes/WhatsApp never carry these, so
    // they stay ungrouped. A non-threaded outbound email has none of these → null
    // (unchanged: it doesn't group).
    conversationId: c.method === "email"
      ? ((c.emailReferences?.match(/<[^>]+>/)?.[0]) ?? c.internetMessageId ?? c.conversationId ?? null)
      : null,
    aiRead: (() => {
      if (c.type !== "inbound") return null;
      const read = (c.providerWebhookData as { read?: { summary?: string; suggestions?: EmailSuggestion[]; dismissed?: number[] } } | null)?.read;
      if (!read) return null;
      const dismissed = new Set(read.dismissed ?? []);
      const suggestions = (read.suggestions ?? [])
        .map((s, index) => ({ ...s, index }))
        .filter((s) => !dismissed.has(s.index));
      const summary = read.summary ?? "";
      if (!summary && suggestions.length === 0) return null;
      return { summary, suggestions };
    })(),
    contactSuggestion: (() => {
      if (c.type !== "inbound") return null;
      const pwd = c.providerWebhookData as
        | { contactSuggestion?: { contactId: string; contactName: string; phone: string }; contactSuggestionResolved?: boolean }
        | null;
      const s = pwd?.contactSuggestion;
      if (!s || pwd?.contactSuggestionResolved) return null;
      return { contactId: s.contactId, contactName: s.contactName, phone: s.phone };
    })(),
    senderLabel: c.senderLabel ?? null,
    mediaUrl: c.mediaUrl ?? null, // object path here; signed below
    mediaType:
      (c.providerWebhookData as { media?: { type?: string } } | null)?.media?.type ?? null,
    attachments: (() => {
      const a = (c.providerWebhookData as { attachments?: { filename: string; size: number }[] } | null)?.attachments;
      return Array.isArray(a) && a.length ? a : null;
    })(),
    // Nested replies for a note (empty for every other comm). Keyed by this row's
    // id; portal-message rows (pm_*) and non-note comms never match → stay [].
    replies: repliesByParent.get(c.id) ?? [],
    // Portal-message rows (pm_*) aren't OutboundMessage rows, so they can never
    // be edited via editCommAction — always false. Everything else follows the
    // single-source manual-log rule.
    editableByAuthor: !c.id.startsWith("pm_") && isAuthorEditableComm(c),
    // Emoji reactions (OutboundMessage rows only; portal pm_* rows have none),
    // enriched with reactor display names for the who-reacted hover.
    reactions: namedReactions((c as { reactions?: unknown }).reactions),
    };
  });

  // Sign WhatsApp media object paths into short-lived URLs for rendering.
  const mediaPaths = commEntries
    .filter((e): e is Extract<ActivityEntry, { kind: "comm" }> => e.kind === "comm")
    .map((e) => e.mediaUrl);
  if (mediaPaths.some(Boolean)) {
    const signed = await getWhatsAppMediaSignedUrlMap(mediaPaths);
    for (const e of commEntries) {
      if (e.kind === "comm" && e.mediaUrl) e.mediaUrl = signed.get(e.mediaUrl) ?? null;
    }
  }

  return [...milestoneEntries, ...commEntries].sort(
    (a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0)
  );
}

// ─── WhatsApp reader ────────────────────────────────────────────────────────
// The activity timeline deliberately hides WhatsApp (method !== "whatsapp"),
// so the captured chats need their own reader. This groups a file's WhatsApp
// messages back into conversations (a file can have a buyer-side and a
// vendor-side group) and returns them chat-style: oldest-first within a chat,
// newest chat first, media pre-signed. Read-only — we never send from here.

export type WhatsAppChatMessage = {
  id: string;
  // "outbound" = sent from the linked account (the agent); "inbound" = the
  // other party. Drives which side of the thread the bubble sits on.
  direction: CommType;
  senderLabel: string | null;
  content: string;
  at: Date;
  mediaUrl: string | null; // ready-to-use signed URL (or null)
  mediaType: string | null;
};

export type WhatsAppConversation = {
  chatId: string; // "side:seller" | "side:buyer" | "side:other"
  title: string; // "Seller" | "Buyer" | "Other"
  // Whether to render a sender name above inbound bubbles. Always true here —
  // a side thread merges a group and 1:1 DMs, so it can carry several people.
  showSenders: boolean;
  lastAt: Date;
  messages: WhatsAppChatMessage[];
};

type Side = "seller" | "buyer" | "other";

export async function getWhatsAppConversations(
  transactionId: string,
  agencyId: string | null,
): Promise<WhatsAppConversation[]> {
  const tx = await prisma.propertyTransaction.findFirst({
    where: agencyId ? { id: transactionId, agencyId } : { id: transactionId },
    select: {
      id: true,
      activeBuyerRoundId: true,
      contacts: { select: { id: true, name: true, roleType: true } },
    },
  });
  if (!tx) throw new Error("Transaction not found");

  const contactById = new Map(tx.contacts.map((c) => [c.id, c]));

  // A chat's side comes from its mapping (group OR DM, once assigned). Paste
  // history has no mapping, so it falls back to the contacts a row was logged
  // against. This lets us merge a side's group + 1:1 DMs into one thread.
  const mappings = await prisma.whatsAppGroupMapping.findMany({
    where: { transactionId },
    select: { waChatId: true, side: true },
  });
  const sideByChat = new Map(mappings.map((m) => [m.waChatId, m.side]));

  const rows = await prisma.outboundMessage.findMany({
    where: {
      transactionId,
      method: "whatsapp",
      // PASTE-IMPORTED history only. Bridge- and Cloud-captured conversations
      // now render in the thread panel above (WhatsAppCloudPanel), so this legacy
      // reader is scoped to the one thing that panel can't show: chats an agent
      // pasted in manually (every paste row carries an importBatchId). This is
      // what retires the old panel's duplicate role. (2026-10-20)
      importBatchId: { not: null },
      // Match the activity timeline's relist scope: buyer-attributed rows
      // only for the active round, file-level (NULL) rows always. Stops an
      // old fall-through buyer's WhatsApp group surfacing on a relisted file.
      ...(tx.activeBuyerRoundId
        ? { OR: [{ buyerRoundId: null }, { buyerRoundId: tx.activeBuyerRoundId }] }
        : { buyerRoundId: null }),
    },
    orderBy: { sentAt: "asc" },
    select: {
      id: true,
      type: true,
      content: true,
      senderLabel: true,
      sentAt: true,
      createdAt: true,
      mediaUrl: true,
      providerWebhookData: true,
      contactIds: true,
      buyerRoundId: true,
    },
  });

  // Sign every media path in one round trip, then hand each row its URL.
  const signed = await getWhatsAppMediaSignedUrlMap(rows.map((r) => r.mediaUrl));

  type Meta = { waChatId?: string; media?: { type?: string } };

  const contactName = (contactIds: string[]): string | null => {
    for (const id of contactIds) {
      const n = contactById.get(id)?.name;
      if (n) return n;
    }
    return null;
  };
  const sideOf = (meta: Meta, contactIds: string[], buyerRoundId: string | null): Side => {
    // 1. The chat's mapped side (group or DM).
    if (meta.waChatId) {
      const s = sideByChat.get(meta.waChatId);
      if (s === "BUYER") return "buyer";
      if (s === "SELLER") return "seller";
    }
    // 2. Paste history / unmapped — infer from the contacts on the row.
    for (const id of contactIds) {
      const role = contactById.get(id)?.roleType;
      if (role === "vendor") return "seller";
      if (role === "purchaser") return "buyer";
    }
    return buyerRoundId ? "buyer" : "other";
  };

  const byChat = new Map<string, WhatsAppConversation>();
  for (const r of rows) {
    const meta = (r.providerWebhookData as Meta | null) ?? {};
    const at = r.sentAt ?? r.createdAt;
    const side = sideOf(meta, r.contactIds, r.buyerRoundId);
    const chatId = `side:${side}`;

    let convo = byChat.get(chatId);
    if (!convo) {
      const title = side === "seller" ? "Seller" : side === "buyer" ? "Buyer" : "Other";
      convo = { chatId, title, showSenders: true, lastAt: at, messages: [] };
      byChat.set(chatId, convo);
    }
    if (at > convo.lastAt) convo.lastAt = at;

    // Own (outbound) messages carry no name, WhatsApp-style. Inbound uses the
    // captured sender name, then the contact it was logged against.
    const senderLabel = r.type === "outbound" ? null : r.senderLabel ?? contactName(r.contactIds);

    convo.messages.push({
      id: r.id,
      direction: r.type,
      senderLabel,
      content: r.content,
      at,
      mediaUrl: r.mediaUrl ? signed.get(r.mediaUrl) ?? null : null,
      mediaType: meta.media?.type ?? null,
    });
  }

  // Order messages oldest-first within each side (group + DM interleave by time).
  for (const convo of byChat.values()) {
    convo.messages.sort((a, b) => a.at.getTime() - b.at.getTime());
  }
  // Seller / Buyer order: most-recently-active first so the reader opens live.
  return [...byChat.values()].sort((a, b) => b.lastAt.getTime() - a.lastAt.getTime());
}

// Counts automated CHASE emails per contact on a transaction, in a rolling
// 7-day window. Used by the contact rows on the file detail page to surface
// "is this person being over-chased *right now*?" — a signal the agent
// can't see otherwise because they didn't author these messages themselves.
//
// Scope: purpose = "chase" only (confirmations, notifications, digests,
// password resets etc. are explicitly excluded — the pill should only flag
// repeat chasing of an unresponsive contact, not e.g. a milestone-confirmed
// email that fires once). Window: rolling 7 days from now — so 20 chase
// emails over 3 months is fine (no pill) but 6 chase emails in a single
// week reads red.
//
// One round-trip + JS aggregation: per file there are typically <50 rows
// in the window and <8 contacts; not worth a groupBy or N count() queries.
export async function getAutomatedEmailCountsByContact(
  transactionId: string,
): Promise<Record<string, number>> {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const rows = await prisma.outboundMessage.findMany({
    where: {
      transactionId,
      isAutomated: true,
      channel: "email",
      purpose: "chase",
      sentAt: { gte: sevenDaysAgo },
    },
    select: { contactIds: true },
  });
  const counts: Record<string, number> = {};
  for (const r of rows) {
    for (const cid of r.contactIds) {
      counts[cid] = (counts[cid] ?? 0) + 1;
    }
  }
  return counts;
}

// Per-contact "last contacted" timestamp for the contact card on the file
// detail page. Outbound-only signal: tells the agent when WE last reached
// out to the contact (not when the contact last replied).
//
// What counts (three sources, max timestamp wins):
//   1. OutboundMessage with type = "outbound" AND a "past-the-wire" status
//      (sent / delivered / opened / clicked). The contactIds array contains
//      the contact's id. Manual chase emails, logged calls, WhatsApp paste
//      imports, etc. all land here.
//   2. PortalMessage with fromClient = false (agent → contact reply).
//   3. OutboundEmailQueue with sentAt non-null + recipientContactId set —
//      this is the daily client-chase digest path that bypasses
//      OutboundMessage entirely.
//
// What does NOT count:
//   - OutboundMessage type = "internal_note" (internal team only) or
//     "inbound" (from contact to us).
//   - OutboundMessage status in {draft, scheduled, queued, cancelled,
//     failed, bounced} — anything that didn't actually leave the platform.
//   - PortalMessage fromClient = true (from contact to us).
//   - ChaseTask state changes (ticking a chase done, the "↻ Chased"
//     advancement). These touch ChaseTask + ReminderLog and never insert
//     a comms row, so they're correctly invisible here.
//
// Returns a record keyed by contactId. Contacts with no qualifying event
// are absent from the map; callers should treat undefined as "never
// contacted" and render the empty-state pill.
// Portal-link-sent signal (resilience audit PR 7). A contact has "been sent
// their link" when a client-facing EMAIL carrying the portal link has actually
// gone to them: any automated client email (milestone updates, weekly, etc. all
// embed each client's portal link) OR the manual "Send invite" (logged with the
// marker subject "Portal invite"). Deliberately NOT any old outbound email — a
// one-off manual email that didn't carry the link shouldn't read as "invited".
// Powers the truthful "Invite sent" vs "Ready to invite" state on the contacts
// card. No new DB column: it reads records we already keep.
export async function getPortalLinkSentByContact(
  transactionId: string,
): Promise<Record<string, boolean>> {
  const rows = await prisma.outboundMessage.findMany({
    where: {
      transactionId,
      method: "email",
      // A send we recorded as "failed" must NOT read as invited (it's surfaced
      // separately as "Couldn't send" by getPortalInviteFailedByContact).
      status: { not: "failed" },
      OR: [{ isAutomated: true }, { subject: "Portal invite" }],
    },
    select: { contactIds: true },
  });
  const sent: Record<string, boolean> = {};
  for (const r of rows) {
    for (const id of r.contactIds) sent[id] = true;
  }
  return sent;
}

// Companion to getPortalLinkSentByContact: a contact whose portal invite was
// recorded as FAILED (the send threw). Callers layer this UNDER the sent signal
// — any successful link email wins — so this only surfaces for a contact who has
// a failed invite and no successful link email, powering the truthful
// "Couldn't send" status. Reads records we already keep; no new column.
export async function getPortalInviteFailedByContact(
  transactionId: string,
): Promise<Record<string, boolean>> {
  const rows = await prisma.outboundMessage.findMany({
    where: { transactionId, method: "email", status: "failed", subject: "Portal invite" },
    select: { contactIds: true },
  });
  const failed: Record<string, boolean> = {};
  for (const r of rows) {
    for (const id of r.contactIds) failed[id] = true;
  }
  return failed;
}

export async function getLastContactedByContact(
  transactionId: string,
): Promise<Record<string, string>> {
  const SENT_STATUSES: Array<"sent" | "delivered" | "opened" | "clicked"> = [
    "sent",
    "delivered",
    "opened",
    "clicked",
  ];

  // Phase-2 PR 4: load activeBuyerRoundId once so the PortalMessage query
  // below can scope to active-round purchaser contacts only. Cheap
  // findUnique on PK; runs in parallel with the Promise.all below would
  // be ideal but we need the value before the queries.
  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: { activeBuyerRoundId: true },
  });

  const [outboundRows, portalRows, queueRows] = await Promise.all([
    // Outbound logs (manual emails, phone calls, WhatsApp, etc.)
    prisma.outboundMessage.findMany({
      where: {
        transactionId,
        type: "outbound",
        status: { in: SENT_STATUSES },
      },
      select: { contactIds: true, sentAt: true, createdAt: true },
    }),
    // Portal messages the agent sent to the contact.
    //
    // Phase-2 PR 4 (PortalMessage scoping): scope to active-round buyer
    // contacts + file-level (vendor / solicitor / broker). Fall-through
    // purchaser portal threads no longer affect the live "last contacted"
    // value on the file detail's contact rows.
    prisma.portalMessage.findMany({
      where: {
        transactionId,
        fromClient: false,
        contact: {
          OR: [
            { roleType: { not: "purchaser" as const } },
            { buyerRoundId: null },
            ...(tx?.activeBuyerRoundId ? [{ buyerRoundId: tx.activeBuyerRoundId }] : []),
          ],
        },
      },
      select: { contactId: true, createdAt: true },
    }),
    // Automated client-chase digests that actually went out via the queue
    prisma.outboundEmailQueue.findMany({
      where: {
        ...excludeSuppressed,
        sentAt: { not: null },
        recipientContactId: { not: null },
        sourceId: { startsWith: `${transactionId}:` },
      },
      select: { recipientContactId: true, sentAt: true },
    }),
  ]);

  const out: Record<string, string> = {};

  function note(contactId: string, at: Date | null) {
    if (!at) return;
    const iso = at.toISOString();
    if (!out[contactId] || out[contactId] < iso) out[contactId] = iso;
  }

  for (const r of outboundRows) {
    const ts = r.sentAt ?? r.createdAt;
    for (const cid of r.contactIds) note(cid, ts);
  }
  for (const r of portalRows) {
    note(r.contactId, r.createdAt);
  }
  for (const r of queueRows) {
    if (r.recipientContactId) note(r.recipientContactId, r.sentAt);
  }

  return out;
}

// Phase 1 commit 4d post-fix — buyer-side detection rule for the
// OutboundMessage `buyerRoundId` stamp. Two-step logic, ordered by
// reliability:
//
//   1. If the caller supplies a `targetSide` hint (chase / digest /
//      AI-route paths derive it from chaseTask → rule.targetMilestoneCode;
//      "PM*" → purchaser, "VM*" → vendor), use it directly. This is the
//      AUTHORITATIVE signal — a chase to the purchaser-side solicitor is
//      a buyer-side comm even though the Contact row's roleType doesn't
//      say so.
//
//   2. Otherwise (manual logs without a chase task, WhatsApp imports),
//      fall back to the strict Phase 0 rule: every contactId resolves to
//      a Contact row with roleType='purchaser'. We do NOT pretend to
//      detect "the purchaser's solicitor" by Contact roleType — a
//      Contact row with roleType='solicitor' carries no side information
//      (the codebase convention at lib/services/summary.ts:32,
//      ChaseDrawer.tsx:102, app/api/ai/generate-chase/route.ts:43 all
//      use `contacts.find((c) => c.roleType === 'solicitor')`, treating
//      it as "the" solicitor with no side discrimination). Without a
//      caller-supplied hint there's no honest answer.
//
// PRIOR BUG (reverted in this fix): an earlier version compared
// contactId entries to tx.purchaserSolicitorContactId — but that FK
// targets SolicitorContact (the firm-directory table), not Contact.
// OutboundMessage.contactIds holds Contact.id values exclusively
// (ChaseDrawer.tsx:241, app/api/ai/generate-chase/route.ts:43), so the
// comparison was structurally impossible and silently never matched.

type StampDecisionInput = {
  contactIds: string[];
  targetSide?: "vendor" | "purchaser" | null;
};

async function decideBuyerSideStamp(input: StampDecisionInput, db: Prisma.TransactionClient = prisma): Promise<boolean> {
  // Authoritative path: caller knows the side.
  if (input.targetSide === "purchaser") return true;
  if (input.targetSide === "vendor") return false;

  // Fallback path — refined rule (Ellis-locked 2026-06-05 post-Phase-2-ledger):
  // stamp when AT LEAST ONE contact is purchaser-role AND all purchaser-role
  // contacts on the message share the same non-null buyerRoundId. Other-role
  // co-recipients (vendor / solicitor / broker) neither stamp nor block —
  // the purchaser's round attribution is unambiguous.
  //
  // The previous rule ("ALL contacts purchaser-role") was stricter than the
  // policy required and had a cost: a message to (active buyer + their
  // solicitor) stayed file-level, meaning it survived on the live timeline
  // after that buyer fell through — the exact leak this arc closes. The
  // ambiguity decision 5 originally guarded against was solicitor-ONLY
  // attribution; a message that includes an identifiable purchaser is not
  // ambiguous.
  if (input.contactIds.length === 0) return false;
  const contacts = await db.contact.findMany({
    where: { id: { in: input.contactIds } },
    select: { id: true, roleType: true, buyerRoundId: true },
  });
  if (contacts.length !== input.contactIds.length) return false;

  const purchasers = contacts.filter((c) => c.roleType === "purchaser");
  if (purchasers.length === 0) return false;
  if (purchasers.some((c) => c.buyerRoundId === null)) return false;
  const distinctRounds = new Set(purchasers.map((c) => c.buyerRoundId));
  if (distinctRounds.size > 1) return false;

  return true;
}

// ─── Mutations ────────────────────────────────────────────────────────────────

export type CreateCommInput = {
  transactionId: string;
  chaseTaskId?: string | null;
  type: CommType;
  method?: CommMethod | null;
  contactIds: string[];
  // Explicit client-visible audience, decoupled from contactIds (participants).
  // Only meaningful when visibleToClient is true. Empty = legacy fallback (the
  // portal scopes by contactIds + side). Set by the log-a-update "Who sees this"
  // control. Also scopes the push + email fan-out below to just this audience.
  sharedWithContactIds?: string[];
  content: string;
  ccEmails?: string;
  generatedText?: string | null;
  tone?: string | null;
  wasAiGenerated?: boolean;
  wasEdited?: boolean;
  isAutomated?: boolean;
  visibleToClient?: boolean;
  // Progression-business private note: visible only to the file's progression
  // business members (+ admins), hidden from the owning agency. Mutually
  // exclusive with visibleToClient (a private note is never client-visible).
  businessOnly?: boolean;
  createdById: string;
  createdByRole?: string | null;
  // scope replaces agencyId — use getAccessScope(session) at the call site.
  // scopeOwnershipWhere enforces assignedUserId for SP, agencyId for agents, bare id for admin.
  scope: AccessScope;
  // Phase 1 commit 4d post-fix — optional side hint for buyerRoundId
  // stamping. "purchaser" = active-round stamp; "vendor" = file-level.
  // Auto-derived from chaseTaskId when omitted; explicit override is
  // accepted for non-chase send paths that still know their target
  // (e.g. a milestone-confirmation notification to the buyer's
  // solicitor that doesn't go through a chase task).
  targetSide?: "vendor" | "purchaser" | null;
  // Optional explicit PK — lets a caller atomically CLAIM the record's identity before creating it
  // (the MCP recorder pre-generates the id to claim its queue row, so a concurrent/retried
  // recovery can't create a second record or advance a chase twice). Omit for the default cuid.
  id?: string;
  chaseOperationId?: string;
  // Optional delivery status. Default (undefined) keeps the schema default `sent`, so every
  // existing native caller is unchanged. The MCP recorder passes `queued` because the email is
  // handed to the outbound queue and HELD (intercept) — it is NOT sent/delivered at record time;
  // the drain/webhook move it to sent/delivered/bounced through the normal canonical lifecycle.
  status?: OutboundStatus;
};

// A private note must never fall back to shared Activity. Assignment-only
// progressors belong to a team too. Recheck both membership and current file
// access when writing or notifying, including the original author of a reply.
export function privateNoteBusiness(scope: AccessScope, userId: string): string | null {
  if (scope.kind === "business") return scope.businessId;
  return scope.kind === "assigned" && scope.userId === userId ? scope.businessId ?? null : null;
}

export async function canAccessPrivateNote(
  transactionId: string, businessId: string, userId: string, db: Prisma.TransactionClient = prisma,
) {
  const user = await db.user.findFirst({
    where: { id: userId, role: "sales_progressor", progressionBusinessId: businessId,
      agencyId: null, isDemo: false, deactivatedAt: null },
    select: { progressionBusinessRole: true, canViewAllFiles: true },
  });
  if (!user) return false;
  const scope: AccessScope = user.progressionBusinessRole === "owner" || user.canViewAllFiles === true
    ? { kind: "business", businessId } : { kind: "assigned", businessId, userId };
  return !!await db.propertyTransaction.findFirst({
    where: { AND: [scopeOwnershipWhere(scope, transactionId), { progressionBusinessId: businessId, isDemo: false }] },
    select: { id: true },
  });
}

async function requirePrivateNoteTeam(db: Prisma.TransactionClient, scope: AccessScope, transactionId: string, userId: string) {
  const business = privateNoteBusiness(scope, userId);
  if (!business || !await canAccessPrivateNote(transactionId, business, userId, db)) {
    throw new Error("Check your team and access to this file.");
  }
  return business;
}

async function writeCommunicationRecord(input: CreateCommInput, db: Prisma.TransactionClient, inTransaction: boolean) {
  const tx = await db.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(input.scope, input.transactionId),
    select: { id: true, propertyAddress: true, activeBuyerRoundId: true },
  });
  if (!tx) throw new Error("Transaction not found");
  if (input.businessOnly) {
    if (input.type !== "internal_note" || input.visibleToClient || input.sharedWithContactIds?.length ||
        input.isAutomated || input.chaseTaskId) throw new Error("A team note cannot be shared with a client.");
    await requirePrivateNoteTeam(db, input.scope, input.transactionId, input.createdById);
  }

  const chase = input.chaseTaskId ? await scopedChaseTask(input.transactionId, input.chaseTaskId, input.scope, db) : null;
  if (input.chaseTaskId && !chase) throw new Error("Chase task not found for this property");
  const code = chase?.reminderLog.reminderRule.targetMilestoneCode;
  const recordId = input.chaseTaskId && input.chaseOperationId
    ? chaseRecordId(input.createdById, input.transactionId, input.chaseTaskId, input.chaseOperationId)
    : input.id;
  if (input.chaseTaskId && recordId) {
    const existing = await db.outboundMessage.findUnique({ where: { id: recordId } });
    if (existing) {
      if (existing.transactionId !== input.transactionId || existing.chaseTaskId !== input.chaseTaskId ||
          existing.createdById !== input.createdById || existing.method !== (input.method ?? null) || existing.type !== input.type ||
          existing.content !== input.content) {
        throw new Error("Chase operation does not match the existing record");
      }
      return { record: existing, tx, replay: true, echo: null, code: null };
    }
  }

  // Phase 1 commit 4d post-fix — send-time round attribution. Side-hint
  // first (authoritative when present), Phase 0 contactIds fallback
  // otherwise. See banner above decideBuyerSideStamp for why the
  // earlier SolicitorContact-FK fiction was reverted.
  //
  // Auto-derive targetSide from chaseTaskId when the caller didn't
  // pass it explicitly — keeps existing call sites round-correct
  // without forcing every drawer/route to know about the rule.
  let stampBuyerRoundId: string | null = null;
  if (tx.activeBuyerRoundId) {
    let effectiveTargetSide = input.targetSide ?? null;
    if (effectiveTargetSide == null && input.chaseTaskId) {
      effectiveTargetSide = code?.startsWith("PM") ? "purchaser" : code?.startsWith("VM") ? "vendor" : null;
    }
    const stampDecision = await decideBuyerSideStamp({
      contactIds: input.contactIds,
      targetSide: effectiveTargetSide,
    }, db);
    if (stampDecision) stampBuyerRoundId = tx.activeBuyerRoundId;
  }

  const record = await db.outboundMessage.create({
    data: {
      ...(recordId ? { id: recordId } : {}),
      ...(input.status ? { status: input.status } : {}),
      transactionId: input.transactionId,
      chaseTaskId: input.chaseTaskId ?? null,
      type: input.type,
      method: input.method ?? null,
      contactIds: input.contactIds,
      sharedWithContactIds: input.sharedWithContactIds ?? [],
      content: input.content,
      ccEmails: input.ccEmails ?? null,
      generatedText: input.generatedText ?? null,
      tone: input.tone ?? null,
      wasAiGenerated: input.wasAiGenerated ?? false,
      wasEdited: input.wasEdited ?? false,
      isAutomated: input.isAutomated ?? false,
      visibleToClient: input.visibleToClient ?? false,
      businessOnly: !!input.businessOnly,
      createdById: input.createdById,
      createdByRole: input.createdByRole ?? null,
      buyerRoundId: stampBuyerRoundId,
    },
  });

  let echo: EchoSide | null = null;
  if (input.chaseTaskId && input.type === "outbound") {
    const advanced = await applyChaseToTask(input.chaseTaskId, {
      origin: input.isAutomated ? "auto" : "manual",
      transaction: inTransaction ? db : undefined,
    });
    if (!advanced) throw new Error("Chase task is no longer available");
    if (!input.isAutomated && chase?.chaseCount === 0) {
      echo = code?.startsWith("VM") ? "vendor" : code?.startsWith("PM") ? "purchaser" : null;
    }
  }
  return { record, tx, replay: false, echo, code };
}

// Client care records an already completed, private phone call alongside the promised task.
export async function writeCareCallback(input: CreateCommInput, db: Prisma.TransactionClient) {
  if (input.method !== "phone" || input.type !== "outbound" || input.visibleToClient || input.chaseTaskId) throw Error("Invalid callback");
  return (await writeCommunicationRecord(input, db, true)).record;
}

// An internal log in a caller-owned transaction. Never bypass the separate
// chase, client sharing or mail delivery paths for a record with side effects.
export async function writeInternalActivity(input: CreateCommInput, db: Prisma.TransactionClient) {
  if (input.visibleToClient || input.chaseTaskId || input.sharedWithContactIds?.length || input.isAutomated ||
      (input.type !== "internal_note" && (!input.method || input.method === "whatsapp" || !input.contactIds.length)) ||
      (input.businessOnly && (input.type !== "internal_note" || !privateNoteBusiness(input.scope, input.createdById)))) {
    throw new Error("Check the activity and its audience.");
  }
  const { record } = await writeCommunicationRecord(input, db, true);
  await touchLastActivity(input.transactionId, db);
  return record;
}

// A client-visible log needs its own signed audience and a post-commit
// delivery plan. Never permit the empty-audience legacy broadcast here.
export async function writeSharedActivity(input: CreateCommInput, db: Prisma.TransactionClient) {
  if (!input.visibleToClient || input.businessOnly || !input.sharedWithContactIds?.length ||
      !input.contactIds.length || input.chaseTaskId || input.isAutomated || input.type === "internal_note" ||
      !input.method || input.method === "whatsapp") throw new Error("Check the activity and the clients selected for sharing.");
  const { record } = await writeCommunicationRecord(input, db, true);
  await touchLastActivity(input.transactionId, db);
  return record;
}

export async function createCommunicationRecord(input: CreateCommInput) {
  if (input.chaseTaskId && input.type === "outbound" && !input.chaseOperationId && !input.id) {
    throw new Error("A chase operation identity is required");
  }
  const { record, tx, replay, echo, code } = input.chaseTaskId
    ? await commitChaseLog((db) => writeCommunicationRecord(input, db, true))
    : input.businessOnly
      ? await prisma.$transaction(db => writeCommunicationRecord(input, db, true), { isolationLevel: "Serializable" })
      : await writeCommunicationRecord(input, prisma, false);
  if (replay) return record;
  if (echo && code) {
    postChaseEcho({
      transactionId: input.transactionId,
      code,
      recipientType: input.contactIds.length === 0 ? "solicitor" : "client",
      chasedSide: echo,
      actorUserId: input.createdById,
    }).catch(() => {});
  }
  touchLastActivity(input.transactionId).catch(() => {});

  // Notify subscribed contacts when a client-visible update is logged. When an
  // explicit audience is set (the "Who sees this" control), scope both the push
  // and the email to exactly that audience — otherwise we'd email the seller
  // about a buyer-only share. Empty audience = legacy behaviour (notify all).
  if (input.visibleToClient) {
    const preview = input.content.length > 100
      ? input.content.slice(0, 97) + "…"
      : input.content;

    const audience = input.sharedWithContactIds && input.sharedWithContactIds.length
      ? input.sharedWithContactIds
      : undefined;

    const short = tx.propertyAddress.split(",")[0];
    pushToTransaction(input.transactionId, {
      title: `New update for ${short}`,
      body: preview,
      urlPath: "/updates",
    }, audience).catch(() => {});

    emailVisibleUpdateToClients(input.transactionId, input.content, record.id, audience).catch(() => {});
  }

  return record;
}

// Records an internal-only note when someone (agent or SP) copies a client's
// portal link off the contact card to share it manually (WhatsApp, text, their
// own email). Closes the "how did they get their link?" blind spot: a manually
// shared link otherwise leaves no trace on the file, so a contact can show
// "Active · Last viewed" with nothing in the history.
//
// Internal only: type internal_note, visibleToClient stays false — never
// surfaces in the client portal. Presents as the standard amber "Internal note"
// row, authored by whoever clicked. Reuses createCommunicationRecord so it
// inherits scope-ownership checks, buyer-round attribution, and last-activity
// touch identically to every other comm.
//
// Throttled to one note per contact per 30 minutes so repeated clicks (or a
// double-click) don't spam the timeline.
export async function logPortalLinkCopied(input: {
  transactionId: string;
  contactId: string;
  createdById: string;
  createdByRole: string | null;
  scope: AccessScope;
}): Promise<void> {
  const THROTTLE_MS = 30 * 60 * 1000;
  const recent = await prisma.outboundMessage.findFirst({
    where: {
      transactionId: input.transactionId,
      type: "internal_note",
      contactIds: { has: input.contactId },
      content: { contains: "portal link was copied" },
      createdAt: { gte: new Date(Date.now() - THROTTLE_MS) },
    },
    select: { id: true },
  });
  if (recent) return;

  // Confirm the contact belongs to this file (defence in depth — the action
  // already scope-checks the transaction, and createCommunicationRecord
  // re-checks ownership below).
  const contact = await prisma.contact.findFirst({
    where: { id: input.contactId, propertyTransactionId: input.transactionId },
    select: { name: true },
  });
  if (!contact) return;

  const first = extractFirstName(contact.name);
  const content = `${first}'s portal link was copied to share directly.`;

  await createCommunicationRecord({
    transactionId: input.transactionId,
    type: "internal_note",
    contactIds: [input.contactId],
    content,
    visibleToClient: false,
    createdById: input.createdById,
    createdByRole: input.createdByRole,
    scope: input.scope,
  });
}

// Mirrors an automated email sent to an AGENCY AGENT (a User, not a Contact)
// onto the file activity timeline, so operational sends like the survey /
// lender-valuation booking reminders are visible on the file — not only in the
// Command Centre agent-email log.
//
// Presents exactly like the client automated-email rows (logAutomatedEmail):
// type "outbound" + isAutomated → the "TSP" author + "System email" badge. The
// recipient agent's FULL name rides on recipientName so the timeline renders it
// as a recipient pill (the agent has no Contact row to name them by).
//
// Best-effort: a logging failure is swallowed so it can never break the send
// that already happened.
export async function logAgentSystemEmailToActivity(input: {
  transactionId: string;
  recipientName: string | null;
  recipientEmail: string | null;
  subject: string;
  bodyPlain: string;
  // Exact rendered HTML + From we sent, so "view email" is true-to-inbox
  // rather than reconstructed. Optional + forward-only.
  sentHtml?: string | null;
  fromEmail?: string | null;
}): Promise<void> {
  try {
    await prisma.outboundMessage.create({
      data: {
        transactionId: input.transactionId,
        type: "outbound",
        method: "email",
        isAutomated: true,
        contactIds: [],
        recipientName: input.recipientName,
        recipientEmail: input.recipientEmail,
        subject: input.subject,
        content: `Subject: ${input.subject}\n\n${input.bodyPlain}`,
        sentEmailHtml: input.sentHtml ?? null,
        sentFromEmail: input.fromEmail ?? null,
        createdById: null,
      },
    });
    touchLastActivity(input.transactionId).catch(() => {});
  } catch (err) {
    console.error("[logAgentSystemEmailToActivity] failed:", err);
  }
}

export type GlobalCommEntry = {
  id: string;
  transactionId: string;
  propertyAddress: string;
  type: CommType;
  method: CommMethod | null;
  content: string;
  createdByName: string | null;
  wasAiGenerated: boolean;
  createdAt: Date;
};

export async function getGlobalCommsLog(agencyId: string, limit = 150): Promise<GlobalCommEntry[]> {
  const records = await prisma.outboundMessage.findMany({
    where: { transaction: { agencyId } },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      transaction: { select: { propertyAddress: true } },
      createdBy: { select: { name: true } },
    },
  });

  return records
    .map((r) => ({
      id: r.id,
      transactionId: r.transactionId!,
      propertyAddress: r.transaction!.propertyAddress,
      type: r.type,
      method: r.method,
      content: r.content,
      createdByName: r.createdBy?.name ?? null,
      wasAiGenerated: r.wasAiGenerated,
      // sentAt overrides createdAt for backdated import rows (see ActivityTimeline)
      createdAt: r.sentAt ?? r.createdAt,
    }))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function deleteCommunicationRecord(id: string, scope: AccessScope, userId: string, db: Prisma.TransactionClient = prisma) {
  // Verify the comm's transaction is in scope before deleting.
  const where =
    scope.kind === "all"      ? { id, transaction: TSP_ONLY_TX_WHERE } :
    scope.kind === "platform" ? { id } :
    scope.kind === "assigned" ? { id, transaction: assignedTransactionWhere(scope) } :
    scope.kind === "business" ? { id, transaction: { progressionBusinessId: scope.businessId } } :
    scope.kind === "demo"     ? { id, transaction: { id: { in: scope.transactionIds }, isDemo: true } } :
                                { id, transaction: { agencyId: scope.agencyIds[0] } };
  const comm = await db.outboundMessage.findFirst({
    where,
    select: { id: true, type: true, isAutomated: true, createdById: true, parentNoteId: true },
  });
  if (!comm) throw new Error("Not found");
  // Only a NOTE you typed yourself can be removed. Sent/received comms, automated
  // sends, and anything another user (incl. TSP) entered are immutable records.
  if (comm.type !== "internal_note" || comm.isAutomated || comm.createdById !== userId) {
    throw new Error("You can only remove notes you added yourself.");
  }
  // A top-level note (parentNoteId null) carrying replies can't be removed until
  // its replies are gone — otherwise the thread's answers would be orphaned.
  // Removing a reply itself (parentNoteId set) stays allowed under the own-only
  // guard above.
  if (comm.parentNoteId === null) {
    const replyCount = await db.outboundMessage.count({
      where: { parentNoteId: id, type: "internal_note" },
    });
    if (replyCount > 0) {
      throw new Error("Remove the replies first.");
    }
  }
  return db.outboundMessage.delete({ where: { id } });
}

// ─── Emoji reactions (Activity comment thread) ──────────────────────────────────
// `users` are user ids (what's persisted). `names` is a feed-only enrichment,
// index-aligned with `users`, resolving each id to a display name for the
// who-reacted hover (null where a name can't be resolved). Never persisted.
export type CommReaction = { emoji: string; users: string[]; names?: (string | null)[] };

/** Read the stored reactions JSON into a clean, typed array. */
export function parseReactions(raw: unknown): CommReaction[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (r): r is CommReaction =>
      !!r && typeof r === "object" && typeof (r as { emoji?: unknown }).emoji === "string" && Array.isArray((r as { users?: unknown }).users),
  );
}

/**
 * Toggle the current user's emoji reaction on a note / reply. Anyone who can
 * access the file can react; the row must be in scope (same scope `where` as
 * delete/edit). Returns the next reactions array.
 */
// Toggle one user's emoji in a reactions list (add if absent, remove if present;
// drop an emoji once nobody holds it). Shared by comm + milestone reactions.
function nextReactionList(current: CommReaction[], emoji: string, userId: string): CommReaction[] {
  const existing = current.find((r) => r.emoji === emoji);
  return existing
    ? current
        .map((r) => (r.emoji !== emoji ? r : { ...r, users: r.users.includes(userId) ? r.users.filter((u) => u !== userId) : [...r.users, userId] }))
        .filter((r) => r.users.length > 0)
    : [...current, { emoji, users: [userId] }];
}

// Scope `where` that resolves a row of model `T` iff its transaction is in scope.
// The same shape works for OutboundMessage and MilestoneCompletion (both have a
// `transaction` relation), so reaction/comment guards stay identical across them.
function scopeByTransactionWhere(id: string, scope: AccessScope) {
  return (
    scope.kind === "all"      ? { id, transaction: TSP_ONLY_TX_WHERE } :
    scope.kind === "platform" ? { id } :
    scope.kind === "assigned" ? { id, transaction: assignedTransactionWhere(scope) } :
    scope.kind === "business" ? { id, transaction: { progressionBusinessId: scope.businessId } } :
    scope.kind === "demo"     ? { id, transaction: { id: { in: scope.transactionIds }, isDemo: true } } :
                                { id, transaction: { agencyId: scope.agencyIds[0] } }
  );
}

export async function toggleCommReaction(id: string, emoji: string, userId: string, scope: AccessScope,
  db: Prisma.TransactionClient = prisma): Promise<CommReaction[]> {
  const comm = await db.outboundMessage.findFirst({ where: scopeByTransactionWhere(id, scope), select: { id: true, reactions: true } });
  if (!comm) throw new Error("Not found");
  const next = nextReactionList(parseReactions(comm.reactions), emoji, userId);
  await db.outboundMessage.update({ where: { id }, data: { reactions: next } });
  return next;
}

// Same as toggleCommReaction, but the target is a MilestoneCompletion row.
export async function toggleMilestoneReaction(id: string, emoji: string, userId: string, scope: AccessScope,
  db: Prisma.TransactionClient = prisma): Promise<CommReaction[]> {
  const milestone = await db.milestoneCompletion.findFirst({ where: scopeByTransactionWhere(id, scope), select: { id: true, reactions: true } });
  if (!milestone) throw new Error("Not found");
  const next = nextReactionList(parseReactions(milestone.reactions), emoji, userId);
  await db.milestoneCompletion.update({ where: { id }, data: { reactions: next } });
  return next;
}

export type UpdateCommInput = {
  id: string;
  content: string;
  contactIds: string[];
  visibleToClient: boolean;
  scope: AccessScope;
  userId: string;
};

// Edits a manually-logged comms entry (phone / WhatsApp / note / etc.).
// Automated entries (system-fired emails) are not editable — they're
// already-sent transactional sends; pre-send edits happen via the
// email-preview modal on the queue row, not here.
//
// Scope semantics match deleteCommunicationRecord exactly:
//   admin / superadmin  → any file
//   sales_progressor    → assigned files
//   director / negotiator / viewer → their agency's files
//
// `wasEdited` flips to true on the first edit and stays true (no audit
// trail of individual edits in v1 — updatedAt + the flag is enough).
// Returns the updated row.
export async function updateCommunicationRecord(input: UpdateCommInput, db: Prisma.TransactionClient = prisma) {
  const { id, content, contactIds, visibleToClient, scope, userId } = input;
  const where =
    scope.kind === "all"      ? { id, transaction: TSP_ONLY_TX_WHERE } :
    scope.kind === "platform" ? { id } :
    scope.kind === "assigned" ? { id, transaction: assignedTransactionWhere(scope) } :
    scope.kind === "business" ? { id, transaction: { progressionBusinessId: scope.businessId } } :
    scope.kind === "demo"     ? { id, transaction: { id: { in: scope.transactionIds }, isDemo: true } } :
                                { id, transaction: { agencyId: scope.agencyIds[0] } };
  const comm = await db.outboundMessage.findFirst({
    where,
    select: { id: true, type: true, isAutomated: true, providerMessageId: true, sentEmailHtml: true, createdById: true, transactionId: true },
  });
  if (!comm) throw new Error("Not found");
  // Content is editable only on an update you LOGGED yourself — a note, or a
  // manually-logged call / SMS / email. A real send (providerMessageId /
  // sentEmailHtml), an automated send, an inbound, and anyone else's row stay
  // immutable. Same rule the feed uses (isAuthorEditableComm); own-only is kept.
  if (comm.createdById !== userId || !isAuthorEditableComm(comm)) {
    throw new Error("You can only edit updates you logged yourself.");
  }
  const updated = await db.outboundMessage.update({
    where: { id },
    data: {
      content,
      contactIds,
      visibleToClient,
      wasEdited: true,
      // Dedicated last-edit column (Phase 2) — the real edit time, no longer a
      // updatedAt proxy. wasEdited stays sticky across subsequent edits.
      editedAt: new Date(),
    },
  });
  if (comm.transactionId) {
    if (db === prisma) touchLastActivity(comm.transactionId).catch(() => {});
    else await touchLastActivity(comm.transactionId, db);
  }
  return updated;
}

export type AddNoteReplyInput = {
  transactionId: string;
  // Exactly one anchor: parentNoteId (comment under a comm row) OR
  // parentMilestoneId (comment under a milestone row).
  parentNoteId?: string;
  parentMilestoneId?: string;
  content: string;
  userId: string;
  userRole: string | null;
  // scope from getAccessScope(session) at the call site — same ownership gate as
  // every other comms writer (Law 7). No ad-hoc agencyId filter.
  scope: AccessScope;
};

// Creates a reply under an activity note. Internal-only: never client-visible,
// so it can't surface in the portal. Threads are exactly ONE level deep — a
// reply pointed at another reply re-attaches to that reply's top-level parent.
// A reply inherits its parent's `businessOnly`, so a reply to a team-private
// note stays private. Mirrors createCommunicationRecord's ownership check +
// last-activity touch.
//
// Returns the resolved reply (author name/photo/actor resolved like the
// timeline) so optimistic UI can match the server row, PLUS the resolved
// TOP-LEVEL note's author user id + a short preview of its content + the
// property address. The author id + preview come from the parent/root note load
// this function already does (no extra query / N+1); the address rides on the
// ownership-check `tx` read. These power the optional "Let {author} know"
// notification fired by replyToNoteAction (Law 7: author is a staff member
// already on this file).
export async function addNoteReply(
  input: AddNoteReplyInput,
  db: Prisma.TransactionClient = prisma,
): Promise<{ reply: NoteReply; noteAuthorId: string | null; notePreview: string; propertyAddress: string; privateBusinessId?: string }> {
  // Same access-scope / ownership gate as createCommunicationRecord.
  const tx = await db.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(input.scope, input.transactionId),
    select: { id: true, propertyAddress: true },
  });
  if (!tx) throw new Error("Transaction not found");

  // Resolve a freshly-created comment row into a NoteReply with the same actor
  // identity the timeline uses (internal staff → progressor/agent; a superadmin
  // is masked to the team, never named).
  const buildReply = (record: {
    id: string; content: string; sentAt: Date | null; createdAt: Date; createdById: string | null;
    createdByRole: string | null; wasEdited: boolean; editedAt: Date | null;
    createdBy: { name: string | null; image: string | null } | null;
  }): NoteReply => ({
    id: record.id,
    content: record.content,
    at: record.sentAt ?? record.createdAt,
    createdById: record.createdById ?? null,
    createdByName: record.createdBy?.name ?? null,
    createdByImage: record.createdBy?.image ?? null,
    createdByRole: record.createdByRole ?? null,
    actorRole: userRoleToActor(input.userRole),
    actorName: input.userRole === "superadmin" ? "The Sales Progressor team" : (record.createdBy?.name ?? "Team"),
    actorImage: input.userRole === "superadmin" ? null : (record.createdBy?.image ?? null),
    wasEdited: record.wasEdited,
    editedAt: record.editedAt ?? null,
    // A freshly-created reply/comment is always a manual internal_note → the
    // author can always edit it (same result isAuthorEditableComm would give).
    editableByAuthor: true,
    reactions: [],
  });

  // Milestone-anchored comment: a comment hung under a MilestoneCompletion row
  // (via parentMilestoneId). No flatten, no author-notify (a milestone has no
  // single author); the preview is the milestone's name.
  if (input.parentMilestoneId) {
    const milestone = await db.milestoneCompletion.findFirst({
      where: { id: input.parentMilestoneId, transactionId: input.transactionId },
      select: { id: true, milestoneDefinition: { select: { name: true } } },
    });
    if (!milestone) throw new Error("Milestone not found");
    const record = await db.outboundMessage.create({
      data: {
        transactionId: input.transactionId,
        type: "internal_note",
        parentMilestoneId: milestone.id,
        content: input.content,
        createdById: input.userId,
        createdByRole: input.userRole ?? null,
        visibleToClient: false,
        contactIds: [],
      },
      include: { createdBy: { select: { name: true, image: true } } },
    });
    if (db === prisma) touchLastActivity(input.transactionId).catch(() => {});
    else await touchLastActivity(input.transactionId, db);
    return { reply: buildReply(record), noteAuthorId: null, notePreview: milestone.milestoneDefinition.name, propertyAddress: tx.propertyAddress };
  }

  if (!input.parentNoteId) throw new Error("No reply target");

  // The target row must exist and live on this transaction. It can be ANY comm
  // row — a note, an email, a logged call/text, WhatsApp — so the whole feed is
  // commentable; the child we create is always an internal_note. (Only a reply's
  // own parent must resolve; the flatten step below handles replies-of-replies.)
  const parent = await db.outboundMessage.findFirst({
    where: { id: input.parentNoteId, transactionId: input.transactionId },
    select: { id: true, type: true, parentNoteId: true, businessOnly: true, createdById: true, content: true },
  });
  if (!parent) {
    throw new Error("Note not found");
  }

  // Flatten to one level: if the target is itself a reply, attach the new reply
  // to its top-level parent instead, inheriting the top-level note's privacy.
  // Track the TOP-LEVEL note's author + content for the notify path.
  let topLevelId = parent.id;
  let businessOnly = parent.businessOnly;
  let noteAuthorId = parent.createdById ?? null;
  let topLevelContent = parent.content;
  if (parent.parentNoteId) {
    const root = await db.outboundMessage.findFirst({
      where: { id: parent.parentNoteId, transactionId: input.transactionId },
      select: { id: true, businessOnly: true, createdById: true, content: true },
    });
    if (!root || root.businessOnly !== parent.businessOnly) throw new Error("Note not found");
    topLevelId = root.id;
    businessOnly = root.businessOnly;
    noteAuthorId = root.createdById ?? null;
    topLevelContent = root.content;
  }

  const privateBusinessId = businessOnly
    ? await requirePrivateNoteTeam(db, input.scope, input.transactionId, input.userId)
    : undefined;
  const record = await db.outboundMessage.create({
    data: {
      transactionId: input.transactionId,
      type: "internal_note",
      parentNoteId: topLevelId,
      content: input.content,
      createdById: input.userId,
      createdByRole: input.userRole ?? null,
      visibleToClient: false,
      businessOnly,
      contactIds: [],
    },
    include: { createdBy: { select: { name: true, image: true } } },
  });

  if (db === prisma) touchLastActivity(input.transactionId).catch(() => {});
  else await touchLastActivity(input.transactionId, db);

  const reply = buildReply(record);

  // Short, single-line preview of the note being replied to (for the bell/feed
  // payload). Ellipsis, not three dots, so no voice-gate concern.
  const flat = topLevelContent.replace(/\s+/g, " ").trim();
  const notePreview = flat.length > 80 ? `${flat.slice(0, 80).trimEnd()}…` : flat;

  return { reply, noteAuthorId, notePreview, privateBusinessId, propertyAddress: tx.propertyAddress };
}

// ─── WhatsApp chat bulk-import ────────────────────────────────────────────────
// Takes parsed messages + a sender→identity mapping and inserts them as
// individual OutboundMessage rows in a single transaction. Backdates the
// actual message time onto `sentAt` (NOT createdAt — see plan / audit).

export type SenderMapping = Record<
  string,
  // "me" carries an optional list of recipient contact IDs. Group chats
  // almost always have multiple recipients on the same outbound message,
  // so the field is an array. Each id is stored on
  // OutboundMessage.contactIds so the timeline reads
  // "Outbound to {names…}" rather than just "Outbound". Empty / omitted
  // = no specific recipient (backwards-compatible with legacy single-id
  // callers and pre-multi-recipient imports).
  | { kind: "me"; recipientContactIds?: string[] }
  | { kind: "contact"; contactId: string }
  | { kind: "skip" }
>;

export type ImportMessageInput = {
  rawSender: string;
  content: string;
  whatsappTimestamp: Date;
};

export type ImportResult = {
  inserted: number;
  skipped: number;
  importBatchId: string;
};

const UNDO_WINDOW_MS = 10 * 60 * 1000; // 10 minutes — defence in depth vs 5s client toast

export async function importWhatsAppChat(
  transactionId: string,
  messages: ImportMessageInput[],
  mapping: SenderMapping,
  createdById: string,
  createdByRole: string | null,
  scope: AccessScope,
): Promise<ImportResult> {
  if (messages.length === 0) {
    return { inserted: 0, skipped: 0, importBatchId: "" };
  }
  if (messages.length > 500) {
    throw new Error("Too many messages, maximum per import is 500");
  }

  // Verify transaction is in scope + load contacts to validate mapping IDs.
  // Phase 1 commit 4d post-fix — strict "all contactIds are Contact
  // rows with roleType='purchaser'" rule. The WhatsApp import has no
  // side hint per row (it's a bulk historical paste), so the fallback
  // is the only honest rule. NB the previous version mistakenly added
  // tx.purchaserSolicitorContactId / brokerContactId to the buyer-side
  // set — those FKs target SolicitorContact / BrokerContact tables and
  // never appear in Contact.id space, so the adds were dead.
  const tx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, transactionId),
    select: {
      id: true,
      agencyId: true,
      activeBuyerRoundId: true,
      contacts: { select: { id: true, roleType: true } },
    },
  });
  if (!tx) throw new Error("Transaction not found");
  const validContactIds = new Set(tx.contacts.map((c) => c.id));
  const buyerSideIds = new Set<string>();
  for (const c of tx.contacts) {
    if (c.roleType === "purchaser") buyerSideIds.add(c.id);
  }

  // Validate every unique sender has a mapping; every mapped contact belongs to this tx.
  const uniqueSenders = Array.from(new Set(messages.map((m) => m.rawSender)));
  for (const sender of uniqueSenders) {
    const m = mapping[sender];
    if (!m) throw new Error(`Sender "${sender}" is unmapped`);
    if (m.kind === "contact" && !validContactIds.has(m.contactId)) {
      throw new Error(`Contact ID for "${sender}" does not belong to this transaction`);
    }
    if (m.kind === "me" && m.recipientContactIds) {
      for (const rid of m.recipientContactIds) {
        if (!validContactIds.has(rid)) {
          throw new Error(`Recipient contact ID for "${sender}" does not belong to this transaction`);
        }
      }
    }
  }

  // Dedupe against the file's ENTIRE whatsapp history, not just the last 30 days.
  // The old 30-day window let a re-import of an OLDER conversation (or a re-paste
  // more than 30 days after the first) slip past the check and double every
  // message. A file's whatsapp history is bounded, so the full scan is cheap.
  const existing = await prisma.outboundMessage.findMany({
    where: { transactionId, method: "whatsapp" },
    select: { content: true, sentAt: true, createdAt: true },
  });
  const existingHashes = new Set(
    existing.map((e) => buildDedupeHash(e.content, e.sentAt ?? e.createdAt))
  );

  // Resolve mapping and filter
  type ToInsert = {
    type: "outbound" | "inbound";
    contactIds: string[];
    content: string;
    sentAt: Date;
    status: "sent" | "delivered";
  };
  const toInsert: ToInsert[] = [];
  let dropped = 0;

  for (const msg of messages) {
    const m = mapping[msg.rawSender];
    if (!m || m.kind === "skip") { dropped++; continue; }
    if (existingHashes.has(buildDedupeHash(msg.content, msg.whatsappTimestamp))) {
      dropped++;
      continue;
    }
    if (m.kind === "me") {
      toInsert.push({
        type: "outbound",
        // Multi-recipient outbound. Every selected contact id ends up on
        // the row's contactIds; the timeline renders them as a
        // comma-joined "Outbound to A, B" line. Empty array stays
        // backwards-compatible with legacy "no recipient" imports.
        contactIds: m.recipientContactIds ?? [],
        content: msg.content,
        sentAt: msg.whatsappTimestamp,
        status: "sent",
      });
    } else {
      toInsert.push({
        type: "inbound",
        contactIds: [m.contactId],
        content: msg.content,
        sentAt: msg.whatsappTimestamp,
        status: "delivered",
      });
    }
  }

  if (toInsert.length === 0) {
    return { inserted: 0, skipped: dropped, importBatchId: "" };
  }

  const importBatchId = crypto.randomUUID();

  // Single batched insert — one round-trip to the pooler regardless of
  // the message count. The previous implementation looped sequential
  // creates inside a $transaction which could exceed Prisma's default
  // 5 s transaction timeout on bigger pastes (39+ messages over a slow
  // pooler), causing the whole import to abort. createMany is a single
  // statement, internally atomic, and orders of magnitude faster.
  // Undo path is unaffected: every row carries the same importBatchId.
  await prisma.outboundMessage.createMany({
    data: toInsert.map((row) => {
      // Phase 1 commit 4d — per-row buyer-side check using the
      // pre-built set. Empty contactIds → file-level (no recipient).
      // Mixed sides → file-level. Buyer-side-only → active round.
      const allBuyerSide =
        row.contactIds.length > 0 && row.contactIds.every((id) => buyerSideIds.has(id));
      return {
        transactionId,
        agencyId: tx.agencyId,
        type: row.type,
        method: "whatsapp" as const,
        channel: "other" as const,         // explicit — no WhatsApp value in OutboundChannel
        purpose: "other" as const,         // manual log, not a chase
        status: row.status,                // sent for outbound, delivered for inbound
        contactIds: row.contactIds,
        content: row.content,
        // createdAt LEFT TO DEFAULT (now()) — these rows were logged just now.
        sentAt: row.sentAt,                // actual WhatsApp message time
        createdById,
        createdByRole,
        importBatchId,
        buyerRoundId: allBuyerSide ? tx.activeBuyerRoundId : null,
      };
    }),
  });

  touchLastActivity(transactionId).catch(() => {});

  return { inserted: toInsert.length, skipped: dropped, importBatchId };
}

export async function undoWhatsAppImport(
  importBatchId: string,
  scope: AccessScope,
): Promise<{ deleted: number }> {
  if (!importBatchId) return { deleted: 0 };
  const cutoff = new Date(Date.now() - UNDO_WINDOW_MS);

  // Verify scope — pick any one row from the batch and check ownership.
  const sample = await prisma.outboundMessage.findFirst({
    where: { importBatchId, createdAt: { gte: cutoff } },
    select: { transactionId: true },
  });
  if (!sample?.transactionId) return { deleted: 0 };

  const ownsTx = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, sample.transactionId),
    select: { id: true },
  });
  if (!ownsTx) throw new Error("Not authorised to undo this import");

  const res = await prisma.outboundMessage.deleteMany({
    where: { importBatchId, createdAt: { gte: cutoff } },
  });

  touchLastActivity(sample.transactionId).catch(() => {});

  return { deleted: res.count };
}

/** Stable hash for dedupe: same minute + same normalised content = same message. */
function buildDedupeHash(content: string, timestamp: Date): string {
  const minuteBucket = Math.floor(timestamp.getTime() / 60_000);
  const normalised = content.trim().replace(/\s+/g, " ");
  return `${minuteBucket}:${normalised}`;
}

async function emailVisibleUpdateToClients(transactionId: string, content: string, recordId: string, audienceIds?: string[]): Promise<void> {
  const tx = await prisma.propertyTransaction.findUnique({
    where: { id: transactionId },
    select: {
      propertyAddress: true,
      activeBuyerRoundId: true,
      agency: { select: { name: true } },
      contacts: {
        where: { roleType: { in: ["vendor", "purchaser"] }, portalEligible: true },
        select: { id: true, name: true, email: true, roleType: true, portalToken: true, buyerRoundId: true },
      },
    },
  });
  if (!tx) return;

  // Dead-round guard: on a relisted file the superseded (fallen-through) buyer is
  // still a portalEligible purchaser Contact, so an unfiltered client-update fan-out
  // would email them about the CURRENT buyer's sale (the confirmed breach). Drop any
  // purchaser off the active round first, then apply the explicit "who sees this"
  // audience. isActiveRoundContact keeps vendors + the live buyer + legacy null-round.
  const activeRoundContacts = tx.contacts.filter((c) => isActiveRoundContact(c, tx.activeBuyerRoundId));
  // When the comm carries an explicit audience, only email those contacts.
  const audience = audienceIds && audienceIds.length ? new Set(audienceIds) : null;
  const recipients = audience ? activeRoundContacts.filter((c) => audience.has(c.id)) : activeRoundContacts;

  const base      = process.env.NEXTAUTH_URL ?? "";
  const address   = tx.propertyAddress;
  const agency    = tx.agency.name;
  const sender    = await resolveAgencySenderForTransaction(transactionId, { persona: "personal" });
  const theme     = sender.theme ?? resolveEmailTheme(null);

  // Keep a representative copy of the email we sent (first recipient's render),
  // so the update comm row can be opened true-to-inbox later. Previously this
  // path stored nothing, so client milestone-update emails could never be viewed
  // (critique #298C). Per-recipient renders differ only in greeting + portal link.
  let storedHtml: string | null = null;

  for (const c of recipients) {
    if (!c.email || !c.portalToken) continue;
    const saleWord  = c.roleType === "vendor" ? "sale" : "purchase";
    const greeting = buildGreeting(c.name);
    const portalUrl = `${base}/portal/${c.portalToken}/updates`;

    const email = buildClientUpdateEmail({ agencyName: agency, address, saleWord, greeting, content, portalUrl, theme, studioTheme: sender.studioTheme, identityName: sender.brandName ?? agency, logoUrl: sender.logoUrl, tileColor: sender.tileColor });
    if (!storedHtml) storedHtml = email.html;
    await sendEmail({
      from: sender.from,
      replyTo: sender.replyTo,
      to: c.email,
      subject: email.subject,
      text: email.text,
      html: email.html,
      // P1-5: surface a failed send instead of swallowing it silently. A send
      // failure must still be observable in the logs rather than disappearing.
    }).catch((err) => console.error(`[comms] visible-update client email failed tx=${transactionId} to=${c.email}`, err));
  }

  // Attach the sent copy + real From to the update comm row the caller already
  // wrote — no new timeline rows, so "view email" shows the true client email
  // without duplicating the activity feed (critique #298C). Guarded on null so a
  // re-run can't clobber a stored copy.
  if (storedHtml) {
    await prisma.outboundMessage
      .updateMany({ where: { id: recordId, sentEmailHtml: null }, data: { sentEmailHtml: storedHtml, sentFromEmail: sender.from } })
      .catch(() => {});
  }
}
