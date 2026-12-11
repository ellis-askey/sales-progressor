// FG Reminders presentation — Future Glass ONLY.
//
// Produces a generic, person-name-free requirement TITLE and a role-based CONTEXT
// string per milestone code, so the FG rows stop duplicating people's names across the
// title, the context and the recipient. It DERIVES these from the authoritative Current
// chase-card templates (CHASE_CARD_COPY) by genericising the name tokens — it never
// changes renderChaseCardCopy or the Current list's output (which still fills the real
// {Client Names}/{Solicitor Firm}). The actual person being chased is shown separately
// (recipient avatar + name), handled in the row.
//
// Pure + client-safe (no fs, no server-only import). Current mode must never consume this.

import { CHASE_CARD_COPY } from "@/lib/chase/chase-card-copy";

export type ResponsibleParty = "buyer" | "seller" | "buyer's solicitor" | "seller's solicitor" | "broker" | null;

export interface FgReminderPresentation {
  title: string;              // generic — no person names
  context: string;            // role-based — no person names
  responsibleParty: ResponsibleParty;
}

// The three codes whose chase lines name a broker; the glossary collapses broker into
// "client", so surface it explicitly here. PM11 stays "buyer's solicitor" (it owns it).
const BROKER_CODES = new Set(["PM5", "PM6"]);

function cap(s: string): string { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

export function fgReminderPresentation(
  code: string | null | undefined,
  opts: { milestoneName?: string; responsible?: "client" | "solicitor" | null } = {},
): FgReminderPresentation {
  const isBuyer = !!code?.startsWith("PM");
  const clientRole = isBuyer ? "the buyer" : "the seller";
  const solicitorRole = isBuyer ? "the buyer's solicitor" : "the seller's solicitor";

  const entry = code ? CHASE_CARD_COPY[code] : undefined;
  // Prefer the singular variant so role substitution agrees grammatically
  // ("The buyer needs to…", not "The buyer need to…").
  const stepTpl = entry?.one?.step ?? entry?.step;
  const lineTpl = entry?.one?.line ?? entry?.line;

  const title = stepTpl
    // drop the "for/by/to {Client Name(s)}" clause — the person belongs on the recipient
    ? stepTpl
        .replace(/\s+(for|by|to)\s+\{Client Names?\}/gi, "")
        .replace(/\{Client Names?\}/gi, clientRole)
        .replace(/\{Solicitor Firm\}/gi, solicitorRole)
        .trim()
    : (opts.milestoneName ? cap(opts.milestoneName) : "Follow-up needed");

  const context = lineTpl
    ? cap(lineTpl.replace(/\{Client Names?\}/gi, clientRole).replace(/\{Solicitor Firm\}\s+need\b/gi, solicitorRole + " needs").replace(/\{Solicitor Firm\}/gi, solicitorRole))
    : "";

  let responsibleParty: ResponsibleParty = null;
  if (code && BROKER_CODES.has(code)) responsibleParty = "broker";
  else if (opts.responsible === "solicitor") responsibleParty = isBuyer ? "buyer's solicitor" : "seller's solicitor";
  else if (opts.responsible === "client") responsibleParty = isBuyer ? "buyer" : "seller";

  return { title, context, responsibleParty };
}

// "Chased once" / "Chased twice" / "Chased N times" — natural wording, never "1x".
export function chaseCountPhrase(n: number): string {
  if (n <= 0) return "Not chased yet";
  if (n === 1) return "Chased once";
  if (n === 2) return "Chased twice";
  return `Chased ${n} times`;
}
