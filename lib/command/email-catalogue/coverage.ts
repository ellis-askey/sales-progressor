// Completeness guard for the Email Catalogue (critique #180-B, part 1).
//
// KIND_COVERAGE maps EVERY taxonomy'd agent/system email kind (AgentEmailKind)
// to the catalogue specimen that represents it. Because it is typed as
// Record<AgentEmailKind, ...>, adding a new email kind WITHOUT mapping it here
// is a TypeScript error — so a new email can't silently skip the catalogue
// (the exact class of bug behind #180). coverageReport() turns it into the
// on-screen "X kinds · Y catalogued · Z missing" banner, and flags any mapping
// that points at a specimen id that no longer exists.
//
// Client-facing emails (the milestone matrix, portal messages, chases) are not
// AgentEmailKind-tagged — they ARE the catalogue's client specimens directly, so
// they don't appear here.

import "server-only";

import type { AgentEmailKind } from "@/lib/email/agent-log";
import { EMAIL_SPECIMENS } from "./registry";

type Coverage = { specimenId: string | null; note?: string };

const KIND_COVERAGE: Record<AgentEmailKind, Coverage> = {
  weekly_brief: { specimenId: "weekly-brief" },
  morning_digest: { specimenId: "morning-brief" },
  retention: { specimenId: "retention-activation_day_1", note: "represented by the retention series specimens" },
  booking_diary: { specimenId: "booking-diary" },
  booking_morning: { specimenId: "booking-morning" },
  welcome: { specimenId: "retention-activation_day_1", note: "agency account welcome — same body as the retention day-1 email (buildActivationDay1), sent once via the welcome path" },
  claim_welcome: { specimenId: "retention-claim_welcome" },
  team_invite: { specimenId: "team-invitation" },
  team_accepted: { specimenId: "team-joined" },
  portal_message: { specimenId: "portal-message-to-agent" },
  domain_auth: { specimenId: "domain-auth" },
  work_email_check: { specimenId: "work-email-check" },
  verified_email: { specimenId: "email-verification" },
  chain_invite: { specimenId: "chain-invite" },
  chain_invite_nudge: { specimenId: "chain-still-moving" },
  chain_neighbour_update: { specimenId: "chain-update" },
  chain_neighbour_chase: { specimenId: "chain-neighbour-chase", note: "AI-drafted; the specimen shows the real email shell with a representative draft" },
  milestone_agent: { specimenId: "milestone-agent" },
  milestone_progressor: { specimenId: "client-confirmed-progressor" },
  password_reset: { specimenId: "password-reset" },
  client_agent_setup: { specimenId: "progression-client-agent-invite" },
  teammate_setup: { specimenId: "progression-teammate-invite" },
  customer_account_setup: { specimenId: "agency-invitation", note: "CC-provisioned customer account: the existing agency-invitation body carrying a live set-password link instead of /register" },
  client_invoice: { specimenId: null, note: "business→client invoice (billing suite); the PDF + covering email aren't a catalogue specimen" },
  completion_reminder: { specimenId: null, note: "day-before-completion heads-up (billing suite); not a catalogue specimen" },
  network_connect_request: { specimenId: "network-connect-request" },
  network_connect_accepted: { specimenId: "network-connect-accepted" },
  network_connect_declined: { specimenId: "network-connect-declined" },
};

export type CoverageReport = {
  total: number;
  catalogued: number;
  missing: { kind: string; note?: string }[];
  brokenRefs: { kind: string; specimenId: string }[];
};

export function coverageReport(): CoverageReport {
  const ids = new Set(EMAIL_SPECIMENS.map((s) => s.id));
  const entries = Object.entries(KIND_COVERAGE) as [AgentEmailKind, Coverage][];
  const missing = entries.filter(([, c]) => !c.specimenId).map(([kind, c]) => ({ kind, note: c.note }));
  const brokenRefs = entries
    .filter(([, c]) => c.specimenId && !ids.has(c.specimenId))
    .map(([kind, c]) => ({ kind, specimenId: c.specimenId as string }));
  return {
    total: entries.length,
    catalogued: entries.length - missing.length,
    missing,
    brokenRefs,
  };
}
