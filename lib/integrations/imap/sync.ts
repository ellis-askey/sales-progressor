// IMAP connector: fetches recent mail from a connected IMAP mailbox and hands it
// to the shared, provider-neutral match + ingest core (lib/integrations/mail/*) —
// the exact same brain Outlook uses. This file owns only the IMAP-specific parts
// (decrypt the app-password, fetch), then delegates matching + storage.

import "server-only";
import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { decryptSecret } from "@/lib/security/token-crypto";
import { getMailboxFilingScope } from "@/lib/security/access-scope";
import { FilingAccessChanged, type FilingControl } from "@/lib/integrations/mail/operation";
import { runMailboxSync } from "@/lib/integrations/mail/ingest";
import type { SyncSummary } from "@/lib/integrations/mail/types";
import { fetchImapMessages } from "./client";

const BACKFILL_DAYS = 90;
const PER_FOLDER_CAP = 200;
const GLOBAL_CAP = 800;
// Sent-Items capture (Phase 2): separate 30-day first window + own cap so a busy
// Sent folder can't starve inbound property mail.
const SENT_BACKFILL_DAYS = 30;
const SENT_CAP = 200;

export type ImapConnRow = {
  id: string;
  email: string;
  provider: string;
  host: string;
  port: number;
  secure: boolean;
  encryptedPassword: string;
  lastSentSyncAt?: Date | null;
  // Set when this is a per-client inbound mailbox (client page); null otherwise.
  agencyId?: string | null;
};

export async function syncImapMailbox(conn: ImapConnRow, session: Session, control?: FilingControl): Promise<SyncSummary> {
  const scope = control?.scope ?? getMailboxFilingScope(session);
  const restrictAgencyId = conn.agencyId ?? null;
  const pass = decryptSecret(conn.encryptedPassword);

  const sentEnabled = process.env.SENT_ITEMS_ENABLED === "true";
  const sentSince = conn.lastSentSyncAt
    ? conn.lastSentSyncAt
    : new Date(Date.now() - SENT_BACKFILL_DAYS * 24 * 60 * 60 * 1000);

  try {
    const { messages, scannedFolders } = await fetchImapMessages(
      { host: conn.host, port: conn.port, secure: conn.secure, user: conn.email, pass },
      {
        sinceDays: BACKFILL_DAYS,
        perFolderCap: PER_FOLDER_CAP,
        globalCap: GLOBAL_CAP,
        ...(sentEnabled ? { sent: { sentSince, sentCap: SENT_CAP } } : {}),
      }
    );

    if (control) await control.authorize([]);
    const summary = await runMailboxSync({
      control,
      messages,
      mailboxEmail: conn.email,
      scope,
      source: conn.provider || "imap",
      scannedFolderNames: scannedFolders,
      mailboxUserId: session.user.id,
      mailboxAgencyId: restrictAgencyId ?? (control ? session.user.agencyId || null : session.user.agencyId ?? null),
      mailboxUserRole: session.user.role ?? null,
      restrictAgencyId,
    });

    if (control) await control.authorize([]);
    await prisma.imapConnection.update({
      where: { id: conn.id },
      data: {
        lastSyncedAt: new Date(),
        lastError: null,
        ...(sentEnabled ? { lastSentSyncAt: new Date() } : {}),
      },
    });
    return summary;
  } catch (err) {
    if (err instanceof FilingAccessChanged) throw err;
    if (control) await control.authorize([]);
    // Record a short reason so the UI can nudge a reconnect, then rethrow so the
    // caller (route/cron) can decide how to surface it.
    const reason = ((err as Error)?.message ?? "sync failed").slice(0, 300);
    await prisma.imapConnection
      .update({ where: { id: conn.id }, data: { lastError: reason } })
      .catch(() => {
        /* connection removed mid-sync — ignore */
      });
    throw err;
  }
}
