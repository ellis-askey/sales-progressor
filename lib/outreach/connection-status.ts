// Outreach connection status + next-action derivation (Business OS Batch 8E).
//
// One pure function turning the purpose:"outreach" OutlookConnection row (or
// its absence) and the environment into an HONEST status with the EXACT next
// action, for the connection card at the top of Growth → Inbox. Complements
// deriveOutreachMailboxHealth (mailbox-ingest.ts), which feeds the exceptions
// system; this derivation is about the CONNECTION lifecycle the founder drives
// self-serve: configure env → connect → consent scopes → first sync → healthy.
//
// Connection ≠ activation: campaign dispatch (OUTREACH_DISPATCH_ENABLED) and
// replies (OUTREACH_REPLIES_ENABLED) are separate switches; nothing here reads
// or changes them — the card restates them so nobody mistakes a healthy
// connection for sending being on.

import { hasRequiredOutreachScopes } from "@/lib/integrations/outlook/outreach-connect";
import { SYNC_STALE_MS } from "@/lib/outreach/mailbox-ingest";

export type OutreachConnectionStatusKind =
  | "not_configured_env"
  | "not_connected"
  | "missing_scopes"
  | "needs_reconnect"
  | "unhealthy"
  | "never_synced"
  | "healthy";

export type OutreachConnectionStatus = {
  status: OutreachConnectionStatusKind;
  /** The exact next action — a button label or a verbatim instruction. */
  nextAction: string;
  /** One honest sentence about where the connection stands. */
  detail: string;
  /** Which affordances the card should offer (all superadmin-only). */
  showConnect: boolean;
  showReconnect: boolean;
  showDisconnect: boolean;
  showRunFirstSync: boolean;
};

export type OutreachConnForStatus = {
  email: string;
  scope: string;
  needsReconnect: boolean;
  lastError: string | null;
  lastInboxSyncAt: Date | null;
};

/**
 * Precedence (first match wins):
 * 1. not_configured_env — OUTREACH_MAILBOX_ADDRESS missing. Nothing can target
 *    the shared mailbox; fix the env first.
 * 2. not_connected — no purpose:"outreach" row.
 * 3. missing_scopes — the GRANTED scopes lack Mail.ReadWrite.Shared or
 *    Mail.Send.Shared (admin consent not granted in Entra yet). Checked before
 *    needsReconnect because the scope-validation path stores needsReconnect
 *    true + this exact problem — "Sign in again" alone would not fix it.
 * 4. needs_reconnect — the sign-in is dead (refresh rejected / revoked).
 * 5. unhealthy — a recorded lastError (shown verbatim), or a last sync older
 *    than the 35-minute staleness ceiling (the current mailbox state is
 *    unknown; dispatch would refuse anyway). Both are "connected but not
 *    trustworthy right now".
 * 6. never_synced — connected, nothing synced yet. The sync normally runs
 *    inside the gated dispatch cycle, which the kill-switch blocks while
 *    dispatch is off — hence the manual, read-only "Run first sync now"
 *    action (syncOutreachMailbox ingests mail; it sends nothing).
 * 7. healthy — synced within the last 35 minutes.
 */
export function deriveOutreachConnectionStatus(
  conn: OutreachConnForStatus | null,
  env: { mailboxAddress: string | null },
  now: Date,
): OutreachConnectionStatus {
  if (!env.mailboxAddress) {
    return {
      status: "not_configured_env",
      nextAction: "Set OUTREACH_MAILBOX_ADDRESS",
      detail:
        "The target shared mailbox is not configured. Set OUTREACH_MAILBOX_ADDRESS (the dedicated outreach mailbox) in the environment, then connect.",
      showConnect: false,
      showReconnect: false,
      showDisconnect: conn !== null,
      showRunFirstSync: false,
    };
  }
  if (!conn) {
    return {
      status: "not_connected",
      nextAction: "Connect outreach mailbox",
      detail: `No outreach connection exists. Sign in with the member account that has Full Access and Send As on ${env.mailboxAddress}.`,
      showConnect: true,
      showReconnect: false,
      showDisconnect: false,
      showRunFirstSync: false,
    };
  }
  if (!hasRequiredOutreachScopes(conn.scope)) {
    return {
      status: "missing_scopes",
      nextAction:
        "Grant admin consent for Mail.ReadWrite.Shared and Mail.Send.Shared in Entra, then reconnect",
      detail:
        conn.lastError ??
        "Microsoft granted fewer scopes than the shared mailbox needs — the connection is stored unusable until consent is granted and the sign-in repeated.",
      showConnect: false,
      showReconnect: true,
      showDisconnect: true,
      showRunFirstSync: false,
    };
  }
  if (conn.needsReconnect) {
    return {
      status: "needs_reconnect",
      nextAction: "Sign in again",
      detail: `${conn.email}: the Microsoft sign-in is expired or revoked. Nothing can sync or send until the member account reconnects.`,
      showConnect: false,
      showReconnect: true,
      showDisconnect: true,
      showRunFirstSync: false,
    };
  }
  if (conn.lastError) {
    return {
      status: "unhealthy",
      nextAction: conn.lastError,
      detail: `${conn.email}: the last sync failed and dispatch is blocked until a clean sync.`,
      showConnect: false,
      showReconnect: true,
      showDisconnect: true,
      showRunFirstSync: true,
    };
  }
  if (!conn.lastInboxSyncAt) {
    return {
      status: "never_synced",
      nextAction: "Run first sync now",
      detail:
        "Connected, waiting for the first sync. It runs automatically with the dispatch cron, but the dispatch kill-switch blocks that cycle while sending is off — run the first sync manually (it only reads the mailbox; it sends nothing).",
      showConnect: false,
      showReconnect: false,
      showDisconnect: true,
      showRunFirstSync: true,
    };
  }
  if (now.getTime() - conn.lastInboxSyncAt.getTime() > SYNC_STALE_MS) {
    return {
      status: "unhealthy",
      nextAction: "Run sync now",
      detail: `${conn.email}: the last successful sync was over 35 minutes ago, so the current mailbox state is unknown. Dispatch treats this as blocking.`,
      showConnect: false,
      showReconnect: false,
      showDisconnect: true,
      showRunFirstSync: true,
    };
  }
  return {
    status: "healthy",
    nextAction: "No action needed",
    detail: `${conn.email}: connected and synchronised. Connection alone sends nothing — dispatch and replies stay off until their own switches are turned on.`,
    showConnect: false,
    showReconnect: false,
    showDisconnect: true,
    showRunFirstSync: false,
  };
}
