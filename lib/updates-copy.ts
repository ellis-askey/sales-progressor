// Natural-language confirmation sentences for the Updates surfaces (the bell
// drawer, the /agent/comms feed). Each milestone has a possessive "core" (the
// bit that follows "her" / "Joanne's"); the builder wraps it per confirmer:
//
//   client confirms  -> "Joanne Phillips confirmed her mortgage application has been submitted"
//   agent confirms   -> "Ellis Askey confirmed that Joanne Phillips' mortgage application has been submitted"
//   solicitor        -> "Cameron & Co confirmed: Searches ordered"
//     (a solicitor IS the client's solicitor, so "confirmed that {client}'s
//      solicitor has …" would read as the firm reporting its own action
//      second-hand — we use the plain solicitor-facing step label instead.)
//
// Names + pronouns: one client -> his/her from title (else their); two or more
// -> always "their", and when someone else confirms, all clients are named.
// Reviewed + approved by Ellis 2026-08-12.

import { solicitorStepLabel } from "@/lib/solicitor-confirm/codes";
import { extractFirstName, getTitlePrefix, nameWithoutTitle } from "@/lib/contacts/displayName";

// Possessive client label from a side's contact names, first-names only, so a
// notification reads with the real people rather than "the buyer". Handles one
// or several: []→fallback, [Ben]→"Ben's", [Ben,Molly]→"Ben and Molly's",
// [A,B,C]→"A, B and C's". `fallback` is already possessive (e.g. "The buyer's").
export function possessiveClientLabel(names: string[], fallback: string): string {
  const firsts = names.map((n) => extractFirstName(n).trim()).filter(Boolean);
  if (firsts.length === 0) return fallback;
  const joined =
    firsts.length === 1
      ? firsts[0]
      : firsts.length === 2
        ? `${firsts[0]} and ${firsts[1]}`
        : `${firsts.slice(0, -1).join(", ")} and ${firsts[firsts.length - 1]}`;
  return `${joined}'s`;
}

// The possessive core per code. VM19/PM26 (exchange) are non-possessive and
// live in GENERAL below.
const CORES: Record<string, string> = {
  // Seller
  VM1: "solicitor has been instructed",
  VM2: "memorandum of sale has arrived",
  VM3: "solicitor's welcome pack has arrived",
  VM4: "ID and AML checks are complete",
  VM5: "property information forms have arrived",
  VM6: "completed property forms have been returned",
  VM7: "solicitor has issued the draft contract pack",
  VM8: "solicitor has requested the management pack",
  VM9: "solicitor has received the management pack",
  VM10: "solicitor has received the initial enquiries",
  VM11: "solicitor now has the initial replies",
  VM12: "solicitor has replied to the buyer's solicitor",
  VM13: "solicitor has received the additional enquiries",
  VM14: "solicitor now has the additional replies",
  VM15: "solicitor has sent the additional replies on",
  VM16: "contract is ready to sign",
  VM17: "contract has been signed and returned",
  VM18: "solicitor is ready to exchange",
  VM20: "sale has completed",
  // Buyer
  PM1: "solicitor has been instructed",
  PM2: "memorandum of sale has arrived",
  PM3: "ID and AML checks are complete",
  PM4: "money on account has been paid to the solicitor",
  PM5: "mortgage application has been submitted",
  PM6: "lender's valuation has been booked",
  PM7: "solicitor has received the draft contract pack",
  PM8: "solicitor has ordered the searches",
  PM9: "survey has been booked",
  PM10: "survey report has arrived",
  PM11: "mortgage offer has come through",
  PM12: "solicitor has received the management pack",
  PM13: "searches have come back for review",
  PM14: "solicitor has raised the initial enquiries",
  PM15: "solicitor has received the initial replies",
  PM16: "solicitor has reviewed the initial replies",
  PM17: "solicitor has raised additional enquiries",
  PM18: "solicitor has received the additional replies",
  PM19: "solicitor has reviewed the additional replies",
  PM21: "solicitor's final report has arrived",
  PM22: "contract is ready to sign",
  PM23: "contract has been signed and returned",
  PM24: "deposit has been transferred",
  PM25: "solicitor is ready to exchange",
  PM27: "purchase has completed",
};

// Non-possessive facts (contracts exchanged, all enquiries satisfied): the same
// clause however it's said, with no "{client}'s" prefix.
const GENERAL: Record<string, string> = {
  VM19: "contracts have exchanged",
  PM26: "contracts have exchanged",
  VM21: "all enquiries are now satisfied",
  PM20: "all enquiries are now satisfied",
};

// PM6 has two shapes: a booked physical valuation (has an eventDate) and a
// desktop valuation (no date, no visit). The default core "lender's valuation
// has been booked" reads wrong for a desktop one, so swap the core when it's
// desktop. It slots under the same possessive wrap as the physical core:
//   client: "her lender is carrying out a desktop valuation, so there's no visit to arrange"
//   agent:  "that Joanne's lender is carrying out a desktop valuation, so there's no visit to arrange"
const PM6_DESKTOP_CORE = "lender is carrying out a desktop valuation, so there's no visit to arrange";

// Bespoke, possessive, pronoun-driven clauses for the onward-neighbour email —
// the onward agent hearing that their buyer has progressed. "{poss}" becomes
// his / her / their (from any title on the name, else "their"). Purpose-written
// so it reads naturally ("his solicitor has received his mortgage offer"),
// never the raw milestone name. Falls back to the milestone name for any
// uncovered code. See lib/services/chain-neighbour-updates.ts.
const NEIGHBOUR_CLAUSES: Record<string, string> = {
  PM1:  "{poss} solicitor has been instructed",
  PM2:  "{poss} solicitor has the memorandum of sale",
  PM3:  "{poss} ID and money-laundering checks are done",
  PM4:  "{poss} money on account is with {poss} solicitor",
  PM5:  "{poss} mortgage application is in",
  PM6:  "{poss} lender valuation is booked",
  PM7:  "{poss} solicitor has the draft contract pack",
  PM8:  "{poss} solicitor has ordered the searches",
  PM9:  "{poss} survey is booked",
  PM10: "{poss} survey report is back",
  PM11: "{poss} solicitor has received {poss} mortgage offer",
  PM12: "{poss} solicitor has the management pack",
  PM13: "{poss} solicitor has received {poss} search results",
  PM14: "{poss} solicitor has raised enquiries with the seller's solicitor",
  PM15: "{poss} solicitor has the replies to those enquiries",
  PM16: "{poss} solicitor has reviewed the replies",
  PM17: "{poss} solicitor has raised further enquiries",
  PM18: "{poss} solicitor has the replies to the further enquiries",
  PM19: "{poss} solicitor has reviewed the further replies",
  PM20: "{poss} enquiries are all satisfied",
  PM21: "{poss} solicitor's final report is in",
  PM22: "{poss} contract is ready to sign",
  PM23: "{poss} signed contract is back with {poss} solicitor",
  PM24: "{poss} deposit has been transferred",
  PM25: "{poss} solicitor is ready to exchange",
};

// Selling-side mirror — the related-sale neighbour email, where the actor is the
// SELLER of the property the recipient agent is handling. Same possessive style.
// Covers only the steps a client actually sees on the collapsed tracker (the
// granular enquiry steps VM11-VM15 are retired, so no clause is needed). Exchange
// (VM19) and completion (VM20) are capped and never relayed.
const NEIGHBOUR_CLAUSES_VENDOR: Record<string, string> = {
  VM1:  "{poss} solicitor has been instructed",
  VM2:  "{poss} solicitor has the memorandum of sale",
  VM3:  "{poss} solicitor has sent {poss} welcome pack",
  VM4:  "{poss} ID and money-laundering checks are done",
  VM5:  "{poss} solicitor has sent out the property forms",
  VM6:  "{poss} property forms are back with {poss} solicitor",
  VM7:  "{poss} solicitor has issued the draft contract pack",
  VM8:  "{poss} solicitor has requested the management pack",
  VM9:  "{poss} solicitor has the management pack",
  VM10: "{poss} solicitor has received the buyer's enquiries",
  VM21: "{poss} enquiries are all satisfied",
  VM16: "{poss} contract is ready to sign",
  VM17: "{poss} signed contract is back with {poss} solicitor",
  VM18: "{poss} solicitor is ready to exchange",
};

export function neighbourStepClause(code: string, sideContact: SideContact | null, milestoneName: string): string {
  const poss = sideContact ? clientPronoun([sideContact]) : "their";
  const template = NEIGHBOUR_CLAUSES[code] ?? NEIGHBOUR_CLAUSES_VENDOR[code];
  return template ? template.replace(/\{poss\}/g, poss) : milestoneName;
}

// First-person-plural clauses for when the CONFIRMER is the solicitor. Reads
// "{firm} confirmed {clause}" — natural, and never "{firm} confirmed that
// {client}'s solicitor has …" (the firm IS the client's solicitor). Approved
// wording, Ellis 2026-08-25. Covers every solicitor-facing / chased step.
const SOLICITOR_CONFIRM_CLAUSES: Record<string, string> = {
  // Seller's solicitor
  VM5:  "they have issued the property information forms",
  VM7:  "they have issued the draft contract pack to the buyer's solicitor",
  VM8:  "they have requested the management pack",
  VM9:  "they have received the management pack",
  VM10: "they have received the initial enquiries from the buyer's solicitor",
  VM12: "they have sent their replies to the initial enquiries",
  VM13: "they have received the further enquiries",
  VM15: "they have sent their replies to the further enquiries",
  VM16: "they have issued the contract to {clients} for signing",
  VM17: "they have received the signed contract back from {clients}",
  VM18: "they are ready to exchange",
  // Buyer's solicitor
  PM7:  "they have received the draft contract pack",
  PM8:  "they have ordered the searches",
  PM11: "they have received the mortgage offer",
  PM12: "they have received the management pack",
  PM13: "they have received the search results",
  PM14: "they have raised the initial enquiries with the seller's solicitor",
  PM15: "they have received the replies to the initial enquiries",
  PM16: "they have reviewed the replies to the initial enquiries",
  PM17: "they have raised further enquiries",
  PM18: "they have received the replies to the further enquiries",
  PM19: "they have reviewed the replies to the further enquiries",
  PM20: "they are satisfied with all the enquiries",
  PM22: "they have issued the contract to {clients} for signing",
  PM23: "they have received the signed contract back from {clients}",
  PM25: "they are ready to exchange",
};

/** The one place a solicitor confirmation sentence is built — used at read time
 *  (agent notifications, comms feed, client portal) AND at store time
 *  (MilestoneCompletion.summaryText), so every surface reads identically.
 *  Falls back to the neutral label for any code without a written clause. */
// True for the steps a solicitor actually confirms (they have written clauses).
// Used to keep demo/seed data from attributing a solicitor confirm to a step a
// solicitor would never confirm (which would fall back to the neutral label).
export function getSolicitorUpdateClause(code: string): string | undefined {
  return SOLICITOR_CONFIRM_CLAUSES[code];
}

export function hasSolicitorClause(code: string): boolean {
  return code in SOLICITOR_CONFIRM_CLAUSES;
}

export function solicitorConfirmationSentence(
  firm: string,
  code: string,
  milestoneName: string,
  sideContacts?: SideContact[],
): string {
  const clause = SOLICITOR_CONFIRM_CLAUSES[code];
  if (!clause) return `${firm} confirmed: ${solicitorStepLabel(code, milestoneName)}`;
  // Some clauses name the clients (e.g. "issued the contract to {clients}").
  const filled = clause.includes("{clients}")
    ? clause.replace("{clients}", clientsOrParty(sideContacts, code))
    : clause;
  return `${firm} confirmed ${filled}`;
}

function clientsOrParty(contacts: SideContact[] | undefined, code: string): string {
  if (contacts && contacts.length > 0) return joinNames(contacts.map((c) => c.name));
  return code.startsWith("VM") ? "the seller" : "the buyer";
}

// A mortgage advisor confirming via their /a/<token> link. The advisor is named
// (it's the buyer's own broker) using the possessive core clause. Used for the
// stored summary + the agency-facing timeline; the buyer-facing "...your..."
// phrasing is handled in portalConfirmationSentence.
export function advisorConfirmationSentence(
  name: string,
  code: string,
  milestoneName: string,
): string {
  const core = CORES[code];
  if (!core) return `${name} confirmed: ${milestoneName}`;
  return `${name} confirmed the ${core}`;
}

export type UpdateConfirmer =
  | { kind: "client" }
  // A helper/representative on the side confirmed on the principals' behalf.
  // sideContacts passed alongside are the PRINCIPALS (the real clients).
  | { kind: "helper"; name: string }
  | { kind: "agent"; name: string }
  | { kind: "solicitor"; firm: string }
  // A mortgage advisor confirmed via their portal. `name` is the advisor's own
  // name (the buyer's broker). `overseerName` is the progressor/agent running the
  // file — used only on the OTHER side's feed, where the agency gets the credit.
  | { kind: "advisor"; name: string; overseerName?: string | null };

export type SideContact = { name: string; title?: string | null };

function possessive(name: string): string {
  return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}
function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
function clientPossessive(contacts: SideContact[], side: "vendor" | "purchaser"): string {
  if (contacts.length === 0) return side === "vendor" ? "the seller's" : "the buyer's";
  return possessive(joinNames(contacts.map((c) => nameWithoutTitle(c.name))));
}
// All clients on a side, joined ("Sarah and James Whitfield"), so a joint
// buyer/seller reads correctly when they confirm a step. Falls back to the
// generic party label when we have no named contacts.
function allClientNames(contacts: SideContact[], side: "vendor" | "purchaser"): string {
  if (contacts.length === 0) return side === "vendor" ? "The seller" : "The buyer";
  return joinNames(contacts.map((c) => nameWithoutTitle(c.name)));
}
function clientPronoun(contacts: SideContact[]): "his" | "her" | "their" {
  // Two or more clients -> always "their". One client -> his/her from a title
  // (a title field, or a leading "Mr/Mrs/Ms/Miss/Dr" on the name), else "their".
  if (contacts.length !== 1) return "their";
  const c = contacts[0];
  const t = (c.title ?? getTitlePrefix(c.name) ?? "").toLowerCase().replace(/\./g, "");
  if (t === "mr") return "his";
  if (t === "mrs" || t === "ms" || t === "miss") return "her";
  return "their";
}

/** Build the third-person confirmation sentence for the agent Updates surfaces.
 *  milestoneName is the plain step name, used as a safety fallback if a code
 *  ever has no written core.
 *
 *  confirmer null = no named person acted (a twin close — the mirrored half of
 *  a paired step, e.g. contract-pack issued/received, or the enquiries pair).
 *  Renders as a plain statement of fact with no confirmer, the same voice the
 *  portal uses for the other party's steps: "The seller's solicitor has issued
 *  the draft contract pack." The half someone actually confirmed keeps its
 *  named sentence alongside. */
export function confirmationSentence(opts: {
  code: string;
  side: "vendor" | "purchaser";
  confirmer: UpdateConfirmer | null;
  sideContacts: SideContact[];
  milestoneName: string;
  // PM6 only: true when the lender ran a desktop valuation (no eventDate), so
  // the sentence doesn't wrongly imply a physical visit was booked.
  isDesktopValuation?: boolean;
}): string {
  const { code, side, confirmer, sideContacts, milestoneName, isDesktopValuation } = opts;
  const general = GENERAL[code];
  const core = code === "PM6" && isDesktopValuation ? PM6_DESKTOP_CORE : CORES[code];

  if (!confirmer) {
    if (general) return capitalise(general);
    if (!core) return milestoneName;
    return capitalise(`the ${side === "vendor" ? "seller" : "buyer"}'s ${core}`);
  }

  if (confirmer.kind === "client") {
    const name = allClientNames(sideContacts, side);
    if (general) return `${name} confirmed ${general}`;
    if (!core) return `${name} confirmed: ${milestoneName}`;
    return `${name} confirmed ${clientPronoun(sideContacts)} ${core}`;
  }

  // A helper confirmed on the principals' behalf. sideContacts are the
  // principals (the real clients). Reads "Lucy confirmed on behalf of Mrs Ayres
  // that her solicitor has issued the draft contract pack".
  if (confirmer.kind === "helper") {
    const principals = allClientNames(sideContacts, side);
    if (general) return `${confirmer.name} confirmed on behalf of ${principals} that ${general}`;
    if (!core) return `${confirmer.name} confirmed on behalf of ${principals}: ${milestoneName}`;
    return `${confirmer.name} confirmed on behalf of ${principals} that ${clientPronoun(sideContacts)} ${core}`;
  }

  // A solicitor confirming their own step reads in the first person plural
  // ("{firm} confirmed they have …"), never "{firm} confirmed that {client}'s
  // solicitor has …" (the firm IS the client's solicitor).
  if (confirmer.kind === "solicitor") {
    return solicitorConfirmationSentence(confirmer.firm, code, milestoneName, sideContacts);
  }
  const who = confirmer.name;
  if (general) return `${who} confirmed that ${general}`;
  if (!core) return `${who} confirmed: ${milestoneName}`;
  return `${who} confirmed that ${clientPossessive(sideContacts, side)} ${core}`;
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Classify who confirmed a milestone into an UpdateConfirmer, and return the
// side's PRINCIPAL contacts (helpers excluded from every name). Shared by every
// agent surface so the wording is identical everywhere. A portal confirm by a
// non-principal contact becomes a "helper" confirmer (the "on behalf of" copy).
export function resolveConfirmer(
  m: {
    confirmedByPortal: boolean;
    confirmedByContactId: string | null;
    confirmedBySolicitorFirmId: string | null;
    confirmedBySolicitorFirm?: { name: string } | null;
    completedBy?: { name: string | null } | null;
  },
  sideContacts: { id: string; name: string; isPrincipal: boolean }[],
): { confirmer: UpdateConfirmer | null; principals: SideContact[] } {
  const principals: SideContact[] = sideContacts.filter((c) => c.isPrincipal).map((c) => ({ name: c.name }));
  if (m.confirmedByPortal) {
    const c = m.confirmedByContactId ? sideContacts.find((x) => x.id === m.confirmedByContactId) : null;
    if (c && !c.isPrincipal) return { confirmer: { kind: "helper", name: c.name }, principals };
    return { confirmer: { kind: "client" }, principals };
  }
  if (m.confirmedBySolicitorFirmId) {
    return { confirmer: { kind: "solicitor", firm: m.confirmedBySolicitorFirm?.name ?? "The solicitor" }, principals };
  }
  if (m.completedBy) {
    return { confirmer: { kind: "agent", name: m.completedBy.name ?? "A colleague" }, principals };
  }
  return { confirmer: null, principals };
}

/** Client-portal wording. When the step is on the VIEWER's own side it's
 *  second person ("You confirmed your survey…", "Ellis Askey confirmed your
 *  survey…"). When it's the OTHER party's step it's a plain third-person fact
 *  with no confirmer named ("The seller's solicitor has issued the draft
 *  contract pack"). */
// Critique #20 — the client portal enquiries line names the COUNTERPART firm:
// the buyer hears "…raised initial enquiries with {seller's firm}", the seller
// "…received initial enquiries from {buyer's firm}". Portal-only; the internal
// confirmationSentence keeps its generic phrasing.
const ENQ_FIRM_CLAUSE: Record<string, (firm: string) => string> = {
  PM14: (firm) => `solicitor has raised initial enquiries with ${firm}`,
  VM10: (firm) => `solicitor has received initial enquiries from ${firm}`,
};
const ENQ_FIRM_FALLBACK: Record<string, string> = {
  PM14: "the seller's solicitor",
  VM10: "the buyer's solicitor",
};

// #278/#279 — honest phrasing on the auto-closed half of an ASYMMETRIC dual-linked
// pair. The two halves describe genuinely different moments (a pack is issued by
// one solicitor, then received by the other; enquiries are raised by one side,
// received by the other), so the side nobody confirmed must not be told its own
// solicitor acted. Instead it hears the fact that WAS confirmed — the other
// party's action — keyed here by the MIRROR code the viewer is looking at.
// "your" resolves to the viewer's own solicitor (the mirror is always on their
// own side). Simultaneous pairs (exchange VM19/PM26, completion VM20/PM27,
// enquiries satisfied PM20/VM21) are honest as-is and are deliberately absent.
const PORTAL_MIRROR_FACT: Record<string, string> = {
  PM7: "the seller's solicitor has issued the draft contract pack",
  VM7: "the buyer's solicitor has received the draft contract pack",
  VM10: "the buyer's solicitor has raised initial enquiries with your solicitor",
  PM14: "the seller's solicitor has received initial enquiries from your solicitor",
};

// The confirmed sibling of each restated mirror code. The portal shows this
// sibling's OTHER-side subtext under the restated sentence, so the supporting
// line matches the honest fact instead of the own-side "your solicitor…" copy.
const PORTAL_MIRROR_SIBLING: Record<string, string> = {
  PM7: "VM7", VM7: "PM7", VM10: "PM14", PM14: "VM10",
};

// For the portal: when a dual-linked mirror is being restated, the code whose
// OTHER-side subtext should accompany it (null when no restate applies).
export function portalMirrorSiblingCode(code: string, reflected: boolean | undefined): string | null {
  return reflected && PORTAL_MIRROR_FACT[code] ? PORTAL_MIRROR_SIBLING[code] : null;
}

export function portalConfirmationSentence(opts: {
  code: string;
  side: "vendor" | "purchaser";
  viewerSide: "vendor" | "purchaser";
  // null = no named person acted (the mirrored half of a paired step). Own-side
  // view reads as a second-person fact ("Your solicitor has issued the draft
  // contract pack"); the other-party view is already neutral below.
  confirmer: UpdateConfirmer | null;
  milestoneName: string;
  // Command Centre override for the confirmation clause (client portal only).
  coreOverride?: string | null;
  // PM6 only: desktop valuation (no visit) — see confirmationSentence.
  isDesktopValuation?: boolean;
  // Critique #20: counterpart solicitor firm for the enquiries line (PM14/VM10).
  counterpartFirm?: string | null;
  // #278/#279: this entry is the auto-closed mirror half of a dual-linked pair.
  // On an asymmetric pair it triggers the honest restate (see PORTAL_MIRROR_FACT).
  reflected?: boolean;
}): string {
  const { code, side, viewerSide, confirmer, milestoneName, coreOverride, isDesktopValuation, counterpartFirm, reflected } = opts;
  const enqBuild = code === "PM14" || code === "VM10" ? ENQ_FIRM_CLAUSE[code] : undefined;
  const isGeneral = enqBuild ? false : GENERAL[code] !== undefined;
  const clause = coreOverride && coreOverride.trim()
    ? coreOverride.trim()
    : enqBuild
      ? enqBuild((counterpartFirm && counterpartFirm.trim()) || ENQ_FIRM_FALLBACK[code])
      : (code === "PM6" && isDesktopValuation ? PM6_DESKTOP_CORE : (GENERAL[code] ?? CORES[code] ?? null));

  // The other party's progress — generic, no name, no confirmer.
  if (side !== viewerSide) {
    const party = side === "vendor" ? "seller" : "buyer";
    if (!clause) return milestoneName;
    if (isGeneral) return capitalise(clause);
    return capitalise(`the ${party}'s ${clause}`);
  }

  // Honest mirror (#278/#279): the viewer's own side closed automatically because
  // the OTHER side was confirmed. Don't claim the viewer's solicitor acted — state
  // the confirmed sibling's fact, credited to whoever ran the file. Only the
  // asymmetric pairs are in PORTAL_MIRROR_FACT; simultaneous pairs fall through to
  // the honest own-side wording below.
  if (reflected && PORTAL_MIRROR_FACT[code]) {
    const fact = PORTAL_MIRROR_FACT[code];
    const who = confirmer
      ? confirmer.kind === "solicitor"
        ? confirmer.firm
        : confirmer.kind === "client"
          ? null
          : confirmer.name
      : null;
    return who ? `${who} confirmed ${fact}` : capitalise(fact);
  }

  // The viewer's own step, no named confirmer (twin close): plain fact,
  // second person.
  if (!confirmer) {
    if (!clause) return milestoneName;
    if (isGeneral) return capitalise(clause);
    return `Your ${clause}`;
  }

  // The viewer's own step.
  if (confirmer.kind === "client") {
    if (!clause) return `You confirmed: ${milestoneName}`;
    if (isGeneral) return `You confirmed ${clause}`;
    return `You confirmed your ${clause}`;
  }
  // A helper confirmed on the viewer's behalf ("Lucy confirmed on your behalf
  // that your solicitor has issued the draft contract pack").
  if (confirmer.kind === "helper") {
    if (!clause) return `${confirmer.name} confirmed on your behalf: ${milestoneName}`;
    if (isGeneral) return `${confirmer.name} confirmed on your behalf that ${clause}`;
    return `${confirmer.name} confirmed on your behalf that your ${clause}`;
  }
  // A solicitor is the client's own solicitor, so read it in the first person
  // plural rather than "{firm} confirmed your solicitor has …".
  if (confirmer.kind === "solicitor") {
    return solicitorConfirmationSentence(confirmer.firm, code, milestoneName);
  }
  const who = confirmer.name;
  if (!clause) return `${who} confirmed: ${milestoneName}`;
  if (isGeneral) return `${who} confirmed that ${clause}`;
  return `${who} confirmed your ${clause}`;
}

// The hardcoded default confirmation clause for a code (possessive core or the
// non-possessive general clause). Command Centre editor default + resolver base.
export function getDefaultUpdateCore(code: string): string | null {
  return GENERAL[code] ?? CORES[code] ?? null;
}
// True for exchange codes (VM19/PM26) whose clause is non-possessive.
export function isGeneralUpdateCode(code: string): boolean {
  return GENERAL[code] !== undefined;
}

// ── Bell phrasing for non-confirmation client updates (audit #6 follow-on) ──
// Clients who reply to a chase can set an expected date or leave a note. Those
// already create Notifications (portal_expected_date_set / portal_chase_note)
// — this renders them as warm, for-your-awareness sentences in the bell,
// alongside confirmations. Names the person who actually updated us; uses
// singular "they" (we don't store gender); the client's own words go in quotes.
function lowerFirst(s: string): string {
  return s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

export function bellNotificationSentence(type: string, payload: Record<string, unknown>): string {
  const name = String(payload.contactName ?? "A client");
  const label = lowerFirst(String(payload.milestoneLabel ?? "their sale"));
  if (type === "portal_expected_date_set") {
    const raw = payload.expectedDate ? new Date(String(payload.expectedDate)) : null;
    const date = raw && !isNaN(raw.getTime())
      ? raw.toLocaleDateString("en-GB", { day: "numeric", month: "long" })
      : "soon";
    return `We followed up with ${name} about ${label}. They expect it by ${date}.`;
  }
  if (type === "portal_chase_note") {
    const note = String(payload.notePreview ?? "").trim();
    return `We followed up with ${name} about ${label}, and they replied: "${note}"`;
  }
  if (type === "portal_chases_paused") {
    const raw = payload.pausedUntil ? new Date(String(payload.pausedUntil)) : null;
    const date = raw && !isNaN(raw.getTime())
      ? raw.toLocaleDateString("en-GB", { day: "numeric", month: "long" })
      : "soon";
    return `${name} paused their chase reminders until ${date}.`;
  }
  if (type === "mortgage_offer_expiring") {
    const isOnward = payload.side === "seller_onward";
    const poss = String(payload.clientLabel ?? (isOnward ? "The seller's" : "The buyer's"));
    const onward = isOnward ? " onward" : "";
    if (String(payload.stage) === "expired") {
      return `${poss}${onward} mortgage offer has expired. Check whether a new offer or extension is in place.`;
    }
    const days = Number(payload.daysUntil ?? 0);
    const when = days <= 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
    const tail = isOnward
      ? "Check whether an extension will be needed."
      : "Check whether an extension is being arranged.";
    return `${poss}${onward} mortgage offer expires ${when}. ${tail}`;
  }
  if (type === "checkpoint_confirmed") {
    const cp = String(payload.checkpointLabel ?? "a checkpoint");
    return `${name} confirmed "${cp}".`;
  }
  if (type === "note_reply") {
    const replier = String(payload.replierName ?? "A colleague");
    return `${replier} replied to your note`;
  }
  if (type === "note_mention") {
    const who = String(payload.mentionerName ?? "A colleague");
    return `${who} mentioned you`;
  }
  // enquiries_stalled + solicitor_update carry a ready-made `message`;
  // portal_chain_agent_updated + others carry a pre-rendered body/title.
  return String(payload.message ?? payload.body ?? payload.title ?? "Update on your file");
}

// The non-confirmation notification types the agent bell surfaces. Shared with
// the Updates feed so "View all updates" always contains whatever pinged the
// bell (the bell stays the curated recent view; Updates is the full list).
export const BELL_NOTIFICATION_TYPES = [
  "portal_chain_agent_updated",
  "portal_expected_date_set",
  "portal_chase_note",
  "portal_chases_paused",
  "enquiries_stalled",
  "enquiries_raise_stalled",
  "solicitor_update",
  "broker_callback_requested",
  "broker_callback_bounced",
  "mortgage_offer_expiring",
  "checkpoint_confirmed",
  "note_reply",
  "note_mention",
];

// The small pill shown on a bell/feed item, per notification type. "Paused" for
// a chase pause; "Stalled" for the enquiries escalation; "Update" otherwise.
export function pillLabelForType(type: string): string {
  if (type === "portal_chases_paused") return "Paused";
  if (type === "enquiries_stalled" || type === "enquiries_raise_stalled") return "Stalled";
  if (type === "broker_callback_requested" || type === "broker_callback_bounced") return "Broker";
  if (type === "mortgage_offer_expiring") return "Expiring";
  if (type === "checkpoint_confirmed") return "Confirmed";
  if (type === "note_reply") return "Reply";
  if (type === "note_mention") return "Mention";
  return "Update";
}
