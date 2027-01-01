"use server";

// "Email the chain" — build the draft the composer opens with: the subject
// (every sale's street line, bottom -> top) and the chain's agents (every other
// sale's agent, with the email we have on file, or null for the no-email flow).
//
// Reads the chain's links DIRECTLY (not via the display-stripped getChainV2) so a
// stub agent's email is visible exactly when the viewer may MANAGE that stub —
// the SAME rule as the edit drawer (canManageStub). Using the display rule here
// (canViewNodeIntel) stripped emails the viewer had just saved, which left the
// no-email flow going in circles. Read-only; the send goes through the normal
// composer path (which logs to your file and checks its own ownership).

import { requireSession } from "@/lib/session";
import { getAccessScope, scopeOwnershipWhere } from "@/lib/security/access-scope";
import { prisma } from "@/lib/prisma";
import { chainEmailDraftFor, type ChainEmailDraft } from "@/lib/services/chain-email-draft";
export type { ChainEmailAgent, ChainEmailStubEdit, ChainEmailDraft } from "@/lib/services/chain-email-draft";
import { buildSaleShareSummary } from "@/lib/chain/share-summary";
import { chainQuestionsFor, chainReportFor } from "@/lib/chain/chain-questions";
import { listCheckInsForScope } from "@/lib/services/chains";
import { extractFirstName } from "@/lib/contacts/displayName";

// "Compose full chain email" is founder-only while it's tested on prod (2026-11-09).
// Gate the button (canComposeFullChain) AND the action itself on this address.
const FULL_CHAIN_EMAIL_ALLOWED = new Set(["ellis@thesalesprogressor.co.uk"]);
function canComposeFullChainEmail(email: string | null | undefined): boolean {
  return FULL_CHAIN_EMAIL_ALLOWED.has((email ?? "").toLowerCase());
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export async function buildChainEmailDraft(
  transactionId: string,
): Promise<{ ok: true; draft: ChainEmailDraft } | { ok: false; error: string }> {
  const session = await requireSession();
  return chainEmailDraftFor(session, transactionId, canComposeFullChainEmail(session.user.email));
}

// "Compose full chain email" (founder-only, prod testing). Conjures the whole
// body: OUR sale's "Share our latest" block, then a line per other sale in the
// chain. For each neighbour we read the nine ticks WE'VE confirmed and either ask
// the holding agent one or two correctly-timed questions (when they're on the
// email) or simply report what we've noted (when they're not). `recipientEmails`
// is the composer's current To/Cc/Bcc at click time, so the ask/report split
// tracks exactly who the email is going to.
export async function composeChainQuestionsEmail(input: {
  transactionId: string;
  recipientEmails: string[];
}): Promise<{ ok: true; html: string } | { ok: false; error: string }> {
  const session = await requireSession();
  if (!canComposeFullChainEmail(session.user.email)) return { ok: false, error: "Not available." };
  const scope = getAccessScope(session);

  // Law 7: only from a sale you can access, and it must be in a chain.
  const owned = await prisma.propertyTransaction.findFirst({
    where: scopeOwnershipWhere(scope, input.transactionId),
    select: { id: true, chainLink: { select: { chainId: true } } },
  });
  if (!owned) return { ok: false, error: "You don't have access to this sale." };
  if (!owned.chainLink) return { ok: false, error: "This sale isn't in a chain yet." };
  const chainId = owned.chainLink.chainId;

  // Our sale's progress block + every OTHER sale in this chain (listCheckInsForScope
  // already excludes our own nodes and scopes the nine-step marks to our side).
  const [shareInner, allRows] = await Promise.all([
    buildSaleShareSummary(input.transactionId),
    listCheckInsForScope(scope),
  ]);
  const rows = allRows.filter((r) => r.chainId === chainId);

  const recips = new Set(input.recipientEmails.map((e) => e.trim().toLowerCase()).filter(Boolean));

  const neighbourLis: string[] = [];
  for (const r of rows) {
    const addr = escapeHtml(r.address);
    const onEmail = !!r.agentEmail && recips.has(r.agentEmail.toLowerCase());
    if (onEmail) {
      const first = r.agentName ? escapeHtml(extractFirstName(r.agentName)) : null;
      const who = first ? ` (${first})` : "";
      const qs = chainQuestionsFor(r.steps).map(escapeHtml).join(" ");
      neighbourLis.push(`<li><strong>${addr}</strong>${who} — ${qs}</li>`);
    } else {
      neighbourLis.push(`<li><strong>${addr}</strong> — ${escapeHtml(chainReportFor(r.steps))}.</li>`);
    }
  }

  const parts: string[] = [];
  if (shareInner) parts.push(shareInner);
  if (neighbourLis.length) {
    parts.push(
      `<p><strong>Here's where I have the rest of the chain, with a couple of things it'd help to confirm:</strong></p>` +
        `<ul>${neighbourLis.join("")}</ul>`,
    );
  }
  if (parts.length === 0) return { ok: false, error: "Nothing to compose for this chain yet." };

  return { ok: true, html: `<div data-cem-share="1">${parts.join("")}</div>` };
}
