// lib/mcp/preview-disclosure.ts
//
// Pure response-wording derivations for the MCP PREVIEW responses (Phase 3 closure — response-accuracy
// follow-up). Extracted so the exact disclosure wording/payload shape is unit-testable WITHOUT a server
// runtime (the tool handlers import server-only), and so the MCP RESPONSE the model receives — not just
// the approval `display` payload rendered inside TSP — carries the full, accurate consequence. Every
// input is a CANONICAL fact already read by the handler (the rendered email, the link's invite/share
// state, the canonical sale-details delta, the caller's role); these helpers only PHRASE the
// already-determined outcome. They NEVER recompute a gate rule, invent a consequence, or hold a secret —
// the rendered body passed in is already redacted by the canonical render helpers (lib/services/mcp-invite.ts).

// ── Rendered-email preview exposed ON THE RESPONSE (issue: previews returned the body only inside the
// approval display, never in the MCP response). The body handed in is ALREADY redacted (the secure
// claim/portal link is replaced with a placeholder by renderPortalInvitePreview / renderChainInvitePreview),
// so this never leaks a credential. Returns a payload fragment to spread into the tool's `out(...)` payload.
export type RenderedEmailPreview = {
  from: string;
  replyTo?: string | null;
  to?: string;
  subject: string;
  bodyPreview: string;
} | null | undefined;

export function emailPreviewPayload(rendered: RenderedEmailPreview): {
  emailPreview?: { from: string; replyTo?: string; to?: string; subject: string; body: string; redaction: string };
} {
  if (!rendered) return {};
  return {
    emailPreview: {
      from: rendered.from,
      ...(rendered.replyTo ? { replyTo: rendered.replyTo } : {}),
      ...(rendered.to ? { to: rendered.to } : {}),
      subject: rendered.subject,
      body: rendered.bodyPreview,
      redaction: "The secure link is redacted; the real one-time link is generated only when the invite is actually sent.",
    },
  };
}

// ── Portal invite: reuse-vs-replace of the secure credential (issue: resend never said whether the
// existing portal link is reused or a new one issued). Canonical fact: the portal path has NO token
// rotation — a resend re-sends the SAME portalToken. Returns the sentence to append to the consequence;
// empty for a first invite (there is no prior credential to reuse).
export function portalInviteReuseNote(action: "invite" | "resend"): string {
  return action === "resend"
    ? " This re-sends the SAME secure portal link issued before — the existing credential is reused, never replaced or rotated, so any link the client already holds keeps working."
    : "";
}

// ── Chain share-link / invite approval expiry (issue: the trailing "The link expires in N minutes"
// used the bare word "link", colliding with the share-link's own "does NOT expire" / the emailed
// invite's "60 days"). Name it the APPROVAL link and point back to the credential's own validity.
export function approvalExpiryNote(expiresInS: number): string {
  return `The approval link expires in ${Math.round(expiresInS / 60)} minutes — that is the one-time approval, NOT the share link or emailed invite (each credential's own validity is stated above).`;
}

// ── Chain removal: the full consequence (issue: the preview did not say what happens to BOTH credential
// kinds, the resulting positions, AND whether notifications fire). Canonical facts (lib/services/chains.ts
// removeChainLink): deleting the link row drops its inviteToken + shareToken (so both credentials stop
// working), repackPositions renumbers ONLY the removed node's branch, and NO neighbour notification is
// enqueued anywhere on the remove path.
export function chainRemovalConsequence(opts: {
  foreignClaimed: boolean;
  hasEmailInvite: boolean;
  hasShareToken: boolean;
}): string {
  const structure = opts.foreignClaimed
    ? "Removes this placeholder from a chain that includes another party's claimed sale, and repacks the remaining positions in that branch of the chain. Other participants' view of the chain changes."
    : "Removes this placeholder and repacks the remaining positions in that branch of the chain. This is a change to shared chain structure, so it needs your confirmation.";

  const creds = opts.hasEmailInvite || opts.hasShareToken
    ? ` Outstanding invitations are invalidated: ${[
        opts.hasEmailInvite ? "the emailed invite's claim link" : null,
        opts.hasShareToken ? "any share link" : null,
      ].filter(Boolean).join(" and ")} for this placeholder stops working once it's removed.`
    : " It has no outstanding emailed invite or share link, so no credential is affected.";

  const notifications =
    " No notification is sent to the other participants; the change simply shows in their chain view when they next look.";

  return structure + creds + notifications;
}

// ── Sale-details amendment downstream (issue: expose the ACTUAL affected milestone dependencies +
// reminder/chase consequences, not a generic line). Names come straight from the canonical
// getSaleDetailsDelta (becomingNotRequired / becomingRequired); the cascade described is exactly what
// confirmSaleDetailsAction applies — reminders/chases on the now-not-required steps stand down, reactivated
// steps re-materialise theirs, and the exchange-readiness gate re-checks each affected side. Nothing invented.
export function amendDownstreamDisclosure(opts: {
  becomingNotRequired: string[];
  becomingRequired: string[];
  affectedSides: string[];
}): string {
  if (opts.becomingNotRequired.length === 0 && opts.becomingRequired.length === 0) {
    return "Downstream: no step changes required-status, so no reminder or chase is stood down or reactivated.";
  }
  const parts: string[] = [];
  if (opts.becomingNotRequired.length) {
    parts.push(`the active reminder/chase on each now-not-required step (${opts.becomingNotRequired.join("; ")}) is stood down`);
  }
  if (opts.becomingRequired.length) {
    parts.push(`the reactivated step${opts.becomingRequired.length === 1 ? "" : "s"} (${opts.becomingRequired.join("; ")}) re-materialise${opts.becomingRequired.length === 1 ? "s" : ""} its reminders`);
  }
  const sides = opts.affectedSides.length ? opts.affectedSides.join(" + ") : "affected";
  parts.push(`the exchange-readiness gate re-checks for the ${sides} side${opts.affectedSides.length === 1 ? "" : "s"}`);
  return `Downstream: ${parts.join(", ")}.`;
}

// ── Commercial-fee permission gate (issue: a READ of the referral was refused with wording that said
// "Amending commercial fee data…", which is wrong for a read). Role-neutral; the verb matches the purpose.
export function commercialFeeGateMessage(role: string | null, purpose: "amend" | "read"): string | null {
  if (role === "director" || role === "admin" || role === "superadmin") return null;
  const verb = purpose === "read" ? "Reading" : "Amending";
  return `${verb} commercial fee data requires director (or admin) permission, which this account doesn't have.`;
}
