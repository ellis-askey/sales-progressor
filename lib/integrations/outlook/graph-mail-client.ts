// Live GraphMailClient for the dedicated outreach shared mailbox
// (Business OS Batch 4B). Thin, explicit, and shared-mailbox-correct:
//
// - CREDENTIAL: the purpose="outreach" OutlookConnection row — the FOUNDER's
//   licensed member account (Full Access + Send As on the shared mailbox).
//   Reuses the existing encrypted-token storage + refresh (getValidAccessToken),
//   so a dead sign-in surfaces as needsReconnect and dispatch fails closed.
// - TARGET: every call addresses /users/{OUTREACH_MAILBOX_ADDRESS}/… — never
//   /me (the member's personal mailbox), never any other mailbox. With the
//   Send As permission, sending a draft created IN the shared mailbox goes out
//   AS the shared mailbox (From = hello@…), which is the required identity.
// - IDENTITY: createDraft/getMessage send Prefer: IdType="ImmutableId", so the
//   stored id survives Drafts→Sent Items (the adopted draft-first pattern).
//
// NOTE (externally unverified by design): no live connection exists in this
// batch; this client is exercised only through mocks. Live behaviour —
// including the Mail.ReadWrite.Shared / Mail.Send.Shared delegated scopes the
// member credential must carry — is verified at the separately-authorised
// activation step (manual instructions in ELLIS_MANUAL_TODO).

import { prisma } from "@/lib/prisma";
import { getValidAccessToken } from "@/lib/integrations/outlook/sync";
import { outreachMailboxAddress, type GraphMailClient } from "@/lib/outreach/graph-dispatch";

const GRAPH = "https://graph.microsoft.com/v1.0";
const TIMEOUT_MS = 15_000;

async function graphFetch(token: string, path: string, init: RequestInit & { immutable?: boolean } = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(`${GRAPH}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(init.immutable ? { Prefer: 'IdType="ImmutableId"' } : {}),
        ...(init.headers ?? {}),
      },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Returns null when the outreach mailbox or its member credential is not
 * configured — callers fail closed; nothing falls back to another sender.
 */
export function createLiveGraphMailClient(): GraphMailClient | null {
  const mailbox = outreachMailboxAddress();
  if (!mailbox) return null;

  async function token(): Promise<string | null> {
    const conn = await prisma.outlookConnection.findFirst({
      where: { purpose: "outreach", needsReconnect: false },
    });
    if (!conn) return null;
    try {
      return await getValidAccessToken(conn);
    } catch {
      return null; // refresh failed → dispatch gate reads needsReconnect next cycle
    }
  }

  return {
    async createDraft(targetMailbox, msg) {
      if (targetMailbox.toLowerCase() !== mailbox) throw new Error(`Refusing draft for non-outreach mailbox ${targetMailbox}`);
      const t = await token();
      if (!t) throw new Error("Outreach member credential unavailable");
      const res = await graphFetch(t, `/users/${encodeURIComponent(mailbox)}/messages`, {
        method: "POST",
        immutable: true,
        body: JSON.stringify({
          subject: msg.subject,
          body: { contentType: "Text", content: msg.text },
          toRecipients: [{ emailAddress: { address: msg.to } }],
        }),
      });
      if (res.status !== 201) throw new Error(`Graph draft create failed (${res.status})`);
      const body = (await res.json()) as { id?: string };
      if (!body.id) throw new Error("Graph draft create returned no id");
      return { id: body.id };
    },

    async sendDraft(targetMailbox, id) {
      if (targetMailbox.toLowerCase() !== mailbox) throw new Error(`Refusing send for non-outreach mailbox ${targetMailbox}`);
      const t = await token();
      if (!t) throw new Error("Outreach member credential unavailable");
      const res = await graphFetch(t, `/users/${encodeURIComponent(mailbox)}/messages/${encodeURIComponent(id)}/send`, {
        method: "POST",
        headers: { "Content-Length": "0" },
      });
      if (res.status !== 202) throw new Error(`Graph send failed (${res.status})`);
    },

    async getMessage(targetMailbox, id) {
      if (targetMailbox.toLowerCase() !== mailbox) throw new Error(`Refusing read for non-outreach mailbox ${targetMailbox}`);
      const t = await token();
      if (!t) throw new Error("Outreach member credential unavailable");
      // isDraft is part of the reconciliation EVIDENCE: a message that exists
      // but is still a draft was NOT sent (§3.3) — existence alone proves nothing.
      const res = await graphFetch(t, `/users/${encodeURIComponent(mailbox)}/messages/${encodeURIComponent(id)}?$select=id,sentDateTime,isDraft`, {
        method: "GET",
        immutable: true,
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Graph get message failed (${res.status})`);
      const body = (await res.json()) as { id: string; sentDateTime?: string | null; isDraft?: boolean | null };
      return { id: body.id, sentDateTime: body.sentDateTime ?? null, isDraft: body.isDraft ?? null };
    },

    async listDelta(targetMailbox, folder, cursor) {
      if (targetMailbox.toLowerCase() !== mailbox) throw new Error(`Refusing delta for non-outreach mailbox ${targetMailbox}`);
      const t = await token();
      if (!t) throw new Error("Outreach member credential unavailable");

      const folderId = folder === "inbox" ? "inbox" : "sentitems";
      const baseline = `/users/${encodeURIComponent(mailbox)}/mailFolders/${folderId}/messages/delta?$select=id,internetMessageId,conversationId,subject,receivedDateTime,sentDateTime,from,toRecipients&$top=50`;
      type DeltaPage = {
        value?: Array<{
          id: string; internetMessageId?: string | null; conversationId?: string | null;
          subject?: string | null; receivedDateTime?: string | null; sentDateTime?: string | null;
          from?: { emailAddress?: { address?: string | null } | null } | null;
          toRecipients?: Array<{ emailAddress?: { address?: string | null } | null }> | null;
        }>;
        "@odata.nextLink"?: string;
        "@odata.deltaLink"?: string;
      };

      // Stored cursors are full Graph URLs (nextLink mid-stream or deltaLink);
      // strip the host so graphFetch re-signs them. A rejected cursor (410
      // Gone) re-baselines once — cursor RECOVERY, reported via `reset`.
      const toPath = (url: string) => url.replace(/^https:\/\/graph\.microsoft\.com\/v1\.0/, "");
      let path = cursor ? toPath(cursor) : baseline;
      let reset = false;
      const messages: DeltaPage["value"] = [];
      const MAX_PAGES = 5; // bounded per run; the persisted nextLink resumes next cycle

      for (let page = 0; page < MAX_PAGES; page++) {
        const res = await graphFetch(t, path, { method: "GET", immutable: true });
        if (res.status === 410 && !reset) {
          reset = true;
          path = baseline;
          continue; // re-baseline once; a second 410 falls through as an error
        }
        if (!res.ok) throw new Error(`Graph delta ${folder} failed (${res.status})`);
        const body = (await res.json()) as DeltaPage;
        messages.push(...(body.value ?? []));
        if (body["@odata.nextLink"]) {
          path = toPath(body["@odata.nextLink"]);
          continue;
        }
        return { messages, cursor: body["@odata.deltaLink"] ?? null, reset };
      }
      // Page budget exhausted mid-stream: persist the nextLink and resume next run.
      return { messages, cursor: `https://graph.microsoft.com/v1.0${path}`, reset };
    },
  };
}
