// Outreach Outlook connection storage (Business OS Batch 8E — runbook doc 11
// Phase B). The callback-side half of the separate outreach OAuth flow: after
// the member credential consents and the code is exchanged, this module
// validates the GRANTED scopes and persists exactly one purpose:"outreach"
// OutlookConnection row. It never reads or writes a purpose:"filing" row —
// every write below is keyed to the outreach row (or creates it).
//
// Shared-mailbox model (doc 11): the SIGNED-IN identity is the MEMBER's
// licensed account (the shared mailbox has no sign-in), so `email` holding the
// member's address is expected and correct. The sending identity is enforced
// elsewhere by targeting /users/{OUTREACH_MAILBOX_ADDRESS} on every Graph call
// (lib/integrations/outlook/graph-mail-client.ts).

import type { PrismaClient } from "@prisma/client";
import { encryptSecret } from "@/lib/security/token-crypto";
import type { GraphIdentity, OutlookTokenResponse } from "@/lib/integrations/outlook/config";

export type OutreachConnectDb = Pick<PrismaClient, "outlookConnection">;

// The honest next-action recorded when Microsoft granted LESS than the two
// shared-mailbox scopes (admin consent not granted yet in Entra). Stored as
// lastError and surfaced verbatim in Growth → Inbox.
export const MISSING_SHARED_SCOPES_ERROR =
  "missing shared-mailbox permissions — grant admin consent for Mail.ReadWrite.Shared and Mail.Send.Shared in Entra, then reconnect";

/**
 * Whether the GRANTED scope string includes both shared-mailbox scopes the
 * outreach engine requires. Microsoft returns scopes space-delimited, in any
 * casing, sometimes as full resource URIs — compare on the trailing segment,
 * case-insensitively. Substring matching is deliberately avoided
 * (Mail.ReadWrite.Shared must not be satisfied by Mail.ReadWrite).
 */
export function hasRequiredOutreachScopes(granted: string | null | undefined): boolean {
  const tokens = (granted ?? "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((t) => (t.split("/").pop() ?? t).toLowerCase());
  return tokens.includes("mail.readwrite.shared") && tokens.includes("mail.send.shared");
}

export type StoreOutreachConnectionResult =
  | { ok: true; connectionId: string; scopesOk: boolean }
  | { ok: false; reason: "account_connected_for_filing" };

/**
 * Persists the outreach connection after a successful token exchange.
 *
 * Invariants:
 * - AT MOST ONE purpose:"outreach" row exists: a second connect UPDATES the
 *   existing row in place (same id — the reconciliation ledger's FK history is
 *   preserved; deleting would cascade it away) and any stray extra outreach
 *   rows are removed. The target mailbox is fixed by OUTREACH_MAILBOX_ADDRESS,
 *   so the ledger stays about the same mailbox whichever member credential
 *   authorises it.
 * - purpose:"filing" rows are NEVER touched. If this exact member account
 *   (userId + microsoftUserId) is already connected for FILING, we refuse
 *   rather than flip that row's purpose (the schema's unique [userId,
 *   microsoftUserId] allows only one row per account) — an honest error, not a
 *   silent overwrite.
 * - SCOPE VALIDATION: when the granted scopes lack Mail.ReadWrite.Shared or
 *   Mail.Send.Shared, the row is stored UNUSABLE: needsReconnect:true +
 *   lastError = MISSING_SHARED_SCOPES_ERROR. Everything downstream fails
 *   closed on needsReconnect (gateDispatchCycle, createLiveGraphMailClient),
 *   so a half-consented connection can never sync or send.
 * - When a different member account replaces the previous credential, the
 *   folder delta cursors + freshness stamp are reset (a fresh baseline) —
 *   cursors must never claim continuity the new grant didn't earn.
 */
export async function storeOutreachConnection(
  db: OutreachConnectDb,
  args: {
    userId: string;
    me: GraphIdentity;
    tokens: OutlookTokenResponse & { refresh_token: string };
    grantedScopeFallback: string;
    now?: Date;
  },
): Promise<StoreOutreachConnectionResult> {
  const now = args.now ?? new Date();

  // Refuse to collide with a FILING connection for this same Microsoft account
  // (never update or re-purpose it).
  const filingSameAccount = await db.outlookConnection.findFirst({
    where: { userId: args.userId, microsoftUserId: args.me.id, purpose: "filing" },
    select: { id: true },
  });
  if (filingSameAccount) return { ok: false, reason: "account_connected_for_filing" };

  const grantedScope = args.tokens.scope || args.grantedScopeFallback;
  const scopesOk = hasRequiredOutreachScopes(grantedScope);

  const data = {
    agencyId: null,
    email: args.me.email,
    displayName: args.me.displayName,
    microsoftUserId: args.me.id,
    accessToken: encryptSecret(args.tokens.access_token),
    refreshToken: encryptSecret(args.tokens.refresh_token),
    tokenExpiresAt: new Date(now.getTime() + args.tokens.expires_in * 1000),
    scope: grantedScope,
    purpose: "outreach",
    needsReconnect: !scopesOk,
    lastError: scopesOk ? null : MISSING_SHARED_SCOPES_ERROR,
  };

  const existing = await db.outlookConnection.findFirst({
    where: { purpose: "outreach" },
    select: { id: true, microsoftUserId: true },
  });

  if (existing) {
    const sameCredential = existing.microsoftUserId === args.me.id;
    await db.outlookConnection.update({
      where: { id: existing.id },
      data: {
        ...data,
        userId: args.userId,
        // A new member credential means a fresh delta baseline; the same
        // credential reconnecting keeps its cursors (the mailbox is unchanged).
        ...(sameCredential ? {} : { inboxDeltaLink: null, sentDeltaLink: null, lastInboxSyncAt: null }),
      },
    });
    // Belt-and-braces for the at-most-one invariant (scoped to outreach only —
    // filing rows are structurally out of reach of this filter).
    await db.outlookConnection.deleteMany({
      where: { purpose: "outreach", id: { not: existing.id } },
    });
    return { ok: true, connectionId: existing.id, scopesOk };
  }

  const created = await db.outlookConnection.create({
    data: { userId: args.userId, ...data },
    select: { id: true },
  });
  return { ok: true, connectionId: created.id, scopesOk };
}
