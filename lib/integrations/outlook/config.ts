// lib/integrations/outlook/config.ts
//
// Server-only configuration + low-level helpers for the Microsoft Outlook
// (Microsoft Graph) integration. Phase 1 = connect only: build the authorize
// URL, exchange the auth code for tokens, and read the connected identity.
// Token refresh and mailbox reads are deliberately NOT implemented yet.
//
// All four values come from the Microsoft Entra app registration and must be
// set in the environment (see .env.example). Nothing here runs on the client.

import "server-only";
import type { IngestAttachment } from "@/lib/integrations/mail/types";

// Delegated Graph scopes. `offline_access` is what gets us a refresh token so a
// later phase can keep the connection alive without the user re-consenting.
export const OUTLOOK_SCOPES = [
  "offline_access",
  "User.Read",
  "Mail.Read",
  "Mail.Send",
] as const;

// Delegated scopes for the SEPARATE outreach connection (Business OS Batch 8E,
// runbook doc 11 Phase B). The member credential signs in; every Graph call
// targets /users/{OUTREACH_MAILBOX_ADDRESS} (the shared mailbox has no sign-in),
// so the `.Shared` variants are REQUIRED — plain Mail.Read / Mail.Send only
// cover the signed-in user's own mailbox and are deliberately NOT requested
// here (the outreach token should not be able to read the member's own mail).
// Mail.ReadWrite.Shared (not Mail.Read.Shared) because dispatch CREATES drafts.
export const OUTREACH_OUTLOOK_SCOPES = [
  "offline_access",
  "User.Read",
  "Mail.ReadWrite.Shared",
  "Mail.Send.Shared",
] as const;

export const OUTREACH_OUTLOOK_SCOPE_STRING = OUTREACH_OUTLOOK_SCOPES.join(" ");

// Thrown when Microsoft rejects the refresh token (expired / revoked / consent
// withdrawn). Signals the mailbox needs RECONNECTING — distinct from transient
// (5xx / network) failures. The sync flow catches it to flag needsReconnect.
export class OutlookAuthError extends Error {
  readonly needsReconnect = true;
  constructor(message: string) {
    super(message);
    this.name = "OutlookAuthError";
  }
}

export const OUTLOOK_SCOPE_STRING = OUTLOOK_SCOPES.join(" ");

type OutlookConfig = {
  clientId: string;
  clientSecret: string;
  tenantId: string;
  redirectUri: string;
  authorizeUrl: string;
  tokenUrl: string;
};

/** Reads + validates the Microsoft env vars. Throws a clear error if any are missing. */
export function getOutlookConfig(): OutlookConfig {
  const clientId = process.env.MICROSOFT_CLIENT_ID;
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET;
  const tenantId = process.env.MICROSOFT_TENANT_ID;
  const redirectUri = process.env.MICROSOFT_REDIRECT_URI;

  const missing = [
    ["MICROSOFT_CLIENT_ID", clientId],
    ["MICROSOFT_CLIENT_SECRET", clientSecret],
    ["MICROSOFT_TENANT_ID", tenantId],
    ["MICROSOFT_REDIRECT_URI", redirectUri],
  ]
    .filter(([, v]) => !v)
    .map(([k]) => k);

  if (missing.length > 0) {
    throw new Error(`[outlook] Missing environment variables: ${missing.join(", ")}`);
  }

  const base = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0`;
  return {
    clientId: clientId!,
    clientSecret: clientSecret!,
    tenantId: tenantId!,
    redirectUri: redirectUri!,
    authorizeUrl: `${base}/authorize`,
    tokenUrl: `${base}/token`,
  };
}

/**
 * OAuth app credentials for the OUTREACH connection (Business OS Batch 8E).
 * A config seam, not a decision: by default the outreach flow reuses the
 * existing Entra app registration (same client id/secret, same redirect URI —
 * only the scope set differs). If the founder later chooses a SEPARATE Entra
 * app registration for outreach (stronger blast-radius isolation), setting
 * OUTREACH_MS_CLIENT_ID + OUTREACH_MS_CLIENT_SECRET switches this flow to it
 * with no code change. Tenant + redirect URI stay shared either way (a second
 * app registers the same callback URL).
 */
export function outreachOAuthConfig(): OutlookConfig {
  const base = getOutlookConfig();
  const clientId = process.env.OUTREACH_MS_CLIENT_ID;
  const clientSecret = process.env.OUTREACH_MS_CLIENT_SECRET;
  if (clientId && clientSecret) {
    return { ...base, clientId, clientSecret };
  }
  return base;
}

/** Whether the integration is configured at all (used to render a helpful UI state). */
export function isOutlookConfigured(): boolean {
  return Boolean(
    process.env.MICROSOFT_CLIENT_ID &&
      process.env.MICROSOFT_CLIENT_SECRET &&
      process.env.MICROSOFT_TENANT_ID &&
      process.env.MICROSOFT_REDIRECT_URI
  );
}

// Per-flow overrides for the OAuth helpers below. Defaults preserve the
// existing (filing) behaviour exactly; the outreach flow passes
// { scope: OUTREACH_OUTLOOK_SCOPE_STRING, oauth: outreachOAuthConfig() }.
export type OAuthFlowOptions = {
  scope?: string;
  oauth?: OutlookConfig;
};

/**
 * Builds the Microsoft authorization-code-flow URL to redirect the user to.
 * An optional loginHint pre-selects a specific mailbox at Microsoft's sign-in
 * (the user can still switch accounts). `opts.scope` selects the scope set
 * (defaults to the existing filing scopes — existing callers are unchanged).
 */
export function buildAuthorizeUrl(state: string, loginHint?: string, opts: OAuthFlowOptions = {}): string {
  const cfg = opts.oauth ?? getOutlookConfig();
  const params = new URLSearchParams({
    client_id: cfg.clientId,
    response_type: "code",
    redirect_uri: cfg.redirectUri,
    response_mode: "query",
    scope: opts.scope ?? OUTLOOK_SCOPE_STRING,
    state,
    // Force the account picker/consent so a user who is signed into a different
    // Microsoft account in the browser can choose the right mailbox.
    prompt: "select_account",
  });
  if (loginHint) params.set("login_hint", loginHint);
  return `${cfg.authorizeUrl}?${params.toString()}`;
}

export type OutlookTokenResponse = {
  access_token: string;
  refresh_token?: string; // absent on some refreshes; present on initial code exchange
  expires_in: number; // seconds
  scope: string;
  token_type: string;
};

/** Exchanges an authorization code for tokens, server-side. Never call from the client. */
export async function exchangeCodeForTokens(code: string, opts: OAuthFlowOptions = {}): Promise<OutlookTokenResponse> {
  const cfg = opts.oauth ?? getOutlookConfig();
  const body = new URLSearchParams({
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    grant_type: "authorization_code",
    code,
    redirect_uri: cfg.redirectUri,
    scope: opts.scope ?? OUTLOOK_SCOPE_STRING,
  });

  const res = await fetch(cfg.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!res.ok) {
    // Microsoft returns { error, error_description }. Log only the error code,
    // never the response body wholesale (it can echo request params).
    let code = "unknown_error";
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) code = data.error;
    } catch {
      /* ignore parse failure */
    }
    throw new Error(`[outlook] Token exchange failed (${res.status}): ${code}`);
  }

  return (await res.json()) as OutlookTokenResponse;
}

/**
 * Exchanges a refresh token for a fresh access token. Never call from the client.
 * Outreach connections pass their own scope string + OAuth config (a refresh
 * token is bound to the app that issued it, and asking for scopes the grant
 * doesn't carry is rejected) — filing callers are unchanged by default.
 */
export async function refreshAccessToken(refreshToken: string, opts: OAuthFlowOptions = {}): Promise<OutlookTokenResponse> {
  const cfg = opts.oauth ?? getOutlookConfig();
  const body = new URLSearchParams({
    client_id: cfg.clientId,
    client_secret: cfg.clientSecret,
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    scope: opts.scope ?? OUTLOOK_SCOPE_STRING,
  });

  const res = await fetch(cfg.tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!res.ok) {
    let code = "unknown_error";
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) code = data.error;
    } catch {
      /* ignore */
    }
    // A 4xx here means Microsoft rejected the refresh token itself (expired,
    // revoked, consent withdrawn, "invalid_grant") — the sign-in is dead and the
    // mailbox must be RECONNECTED. Distinguish it so the caller can flag reconnect
    // rather than surfacing a generic "try again". 5xx / network errors are
    // transient and stay a plain Error.
    if (res.status >= 400 && res.status < 500) {
      throw new OutlookAuthError(`[outlook] Token refresh rejected (${res.status}): ${code}`);
    }
    throw new Error(`[outlook] Token refresh failed (${res.status}): ${code}`);
  }
  return (await res.json()) as OutlookTokenResponse;
}

export type OutlookMessage = {
  id: string;
  subject: string;
  from: string;
  fromName: string | null;
  to: string[];
  cc: string[];
  receivedDateTime: string;
  bodyPreview: string;
  body: string; // full body as plain text
  webLink: string | null;
  folder: string; // display name of the folder the message lives in
  // Threading metadata (capture-only; no consumer yet). Null when Graph omits them.
  conversationId: string | null;
  internetMessageId: string | null;
  inReplyTo: string | null;
  references: string | null;
  headers?: Record<string, string>;
  attachments?: IngestAttachment[];
};

export type MailFolder = { id: string; displayName: string; totalItemCount: number };

/**
 * Lists the mailbox's folders (top level plus one level of children — enough for
 * per-property folders filed under a parent). Well-known system folders are
 * included here; the caller decides which to scan.
 */
export async function listMailFolders(accessToken: string): Promise<MailFolder[]> {
  const out: MailFolder[] = [];
  let url: string | null =
    "https://graph.microsoft.com/v1.0/me/mailFolders?$top=100&$select=id,displayName,totalItemCount&$expand=childFolders($select=id,displayName,totalItemCount)";
  while (url) {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!res.ok) throw new Error(`[outlook] Folder list failed (${res.status})`);
    const data = (await res.json()) as {
      value?: (MailFolder & { childFolders?: MailFolder[] })[];
      "@odata.nextLink"?: string;
    };
    for (const f of data.value ?? []) {
      out.push({ id: f.id, displayName: f.displayName ?? "", totalItemCount: f.totalItemCount ?? 0 });
      for (const c of f.childFolders ?? []) {
        out.push({ id: c.id, displayName: c.displayName ?? "", totalItemCount: c.totalItemCount ?? 0 });
      }
    }
    url = data["@odata.nextLink"] ?? null;
  }
  return out;
}

const addr = (r?: GraphRecipient | null): string | null =>
  r?.emailAddress?.address ? String(r.emailAddress.address) : null;

// Pull the headers (lowercased) we actually read off Graph's
// internetMessageHeaders: the auto-reply set (for detectAutoReply) plus
// x-tsp-sent, which we stamp on our own Graph sends so the Sent-folder re-ingest
// can skip them (lib/integrations/mail/ingest.ts). Kept small on purpose.
const CAPTURED_HEADERS = new Set([
  "auto-submitted",
  "x-autoreply",
  "x-auto-response-suppress",
  "precedence",
  "x-tsp-sent",
]);
function pickHeaders(headers: GraphHeader[] | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const h of headers ?? []) {
    const name = (h.name ?? "").toLowerCase();
    if (CAPTURED_HEADERS.has(name) && h.value != null) out[name] = String(h.value);
  }
  return out;
}

export function mapGraphMessage(m: GraphMessageRaw, folder: string): OutlookMessage {
  return {
    id: m.id,
    subject: m.subject ?? "",
    from: addr(m.from) ?? "",
    fromName: m.from?.emailAddress?.name ?? null,
    to: (m.toRecipients ?? []).map(addr).filter((x): x is string => Boolean(x)),
    cc: (m.ccRecipients ?? []).map(addr).filter((x): x is string => Boolean(x)),
    receivedDateTime: m.receivedDateTime,
    bodyPreview: m.bodyPreview ?? "",
    body: m.body?.content ?? "",
    webLink: m.webLink ?? null,
    folder,
    conversationId: m.conversationId ?? null,
    internetMessageId: m.internetMessageId ?? null,
    inReplyTo: headerValue(m.internetMessageHeaders, "In-Reply-To"),
    references: headerValue(m.internetMessageHeaders, "References"),
    headers: pickHeaders(m.internetMessageHeaders),
  };
}

/**
 * Reads messages in one folder received on/after `sinceIso`, newest first,
 * following paging up to `cap` messages.
 */
export async function fetchFolderMessagesSince(
  accessToken: string,
  folder: MailFolder,
  sinceIso: string,
  cap = 200
): Promise<OutlookMessage[]> {
  const first = new URL(
    `https://graph.microsoft.com/v1.0/me/mailFolders/${folder.id}/messages`
  );
  first.searchParams.set(
    "$select",
    "id,subject,from,toRecipients,ccRecipients,receivedDateTime,bodyPreview,body,webLink,conversationId,internetMessageId,internetMessageHeaders,hasAttachments"
  );
  first.searchParams.set("$top", "50");
  first.searchParams.set("$filter", `receivedDateTime ge ${sinceIso}`);
  first.searchParams.set("$orderby", "receivedDateTime desc");

  const out: OutlookMessage[] = [];
  let next: string | null = first.toString();
  while (next && out.length < cap) {
    const res = await fetch(next, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        // Ask Graph for the body as plain text rather than HTML, so we store
        // readable content, not markup.
        Prefer: 'outlook.body-content-type="text"',
      },
    });
    if (!res.ok) throw new Error(`[outlook] Messages fetch failed (${res.status})`);
    const data = (await res.json()) as {
      value?: GraphMessageRaw[];
      "@odata.nextLink"?: string;
    };
    for (const m of data.value ?? []) {
      const mapped = mapGraphMessage(m, folder.displayName);
      // Pull attachments only when Graph says there are some (avoids a wasted
      // request per message). Best-effort — failures yield no attachments.
      if (m.hasAttachments) {
        mapped.attachments = await fetchMessageAttachments(accessToken, m.id);
      }
      out.push(mapped);
    }
    next = data["@odata.nextLink"] ?? null;
  }
  return out.slice(0, cap);
}

/** Reads a single message by id (used when logging an email on demand). */
export async function fetchMessageById(accessToken: string, id: string): Promise<OutlookMessage> {
  const url = new URL(`https://graph.microsoft.com/v1.0/me/messages/${id}`);
  url.searchParams.set(
    "$select",
    "id,subject,from,toRecipients,ccRecipients,receivedDateTime,bodyPreview,body,webLink,conversationId,internetMessageId,internetMessageHeaders,hasAttachments"
  );
  const res = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Prefer: 'outlook.body-content-type="text"',
    },
  });
  if (!res.ok) throw new Error(`[outlook] Message fetch failed (${res.status})`);
  const m = (await res.json()) as GraphMessageRaw;
  const mapped = mapGraphMessage(m, "");
  if (m.hasAttachments) {
    mapped.attachments = await fetchMessageAttachments(accessToken, m.id);
  }
  return mapped;
}

type GraphRecipient = { emailAddress?: { address?: string | null; name?: string | null } | null };
type GraphHeader = { name?: string | null; value?: string | null };
export type GraphMessageRaw = {
  id: string;
  subject?: string | null;
  from?: GraphRecipient | null;
  toRecipients?: GraphRecipient[] | null;
  ccRecipients?: GraphRecipient[] | null;
  receivedDateTime: string;
  bodyPreview?: string | null;
  body?: { contentType?: string; content?: string } | null;
  webLink?: string | null;
  // Threading metadata (Data Optionality capture). conversationId + internetMessageId
  // are direct Graph properties; In-Reply-To / References live in internetMessageHeaders
  // (only returned when explicitly $select-ed).
  conversationId?: string | null;
  internetMessageId?: string | null;
  internetMessageHeaders?: GraphHeader[] | null;
  hasAttachments?: boolean | null;
};

// A Graph attachment. Only #microsoft.graph.fileAttachment carries contentBytes
// (base64); item/reference attachments don't and are skipped.
type GraphAttachmentRaw = {
  "@odata.type"?: string;
  id?: string;
  name?: string | null;
  contentType?: string | null;
  size?: number | null;
  isInline?: boolean | null;
  contentId?: string | null;
  contentBytes?: string | null;
};

/**
 * Fetches the file attachments for one message. Returns [] on any failure or for
 * messages with no file attachments — attachments must never break a mail sync.
 */
export async function fetchMessageAttachments(
  accessToken: string,
  messageId: string
): Promise<IngestAttachment[]> {
  const url = new URL(
    `https://graph.microsoft.com/v1.0/me/messages/${messageId}/attachments`
  );
  url.searchParams.set(
    "$select",
    "id,name,contentType,size,isInline,contentId,contentBytes"
  );
  try {
    const res = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { value?: GraphAttachmentRaw[] };
    const out: IngestAttachment[] = [];
    for (const a of data.value ?? []) {
      // Only file attachments have bytes we can store.
      if (a["@odata.type"] !== "#microsoft.graph.fileAttachment") continue;
      if (!a.contentBytes) continue;
      const content = Buffer.from(a.contentBytes, "base64");
      out.push({
        filename: a.name ?? "attachment",
        contentType: a.contentType ?? "application/octet-stream",
        content,
        size: a.size ?? content.length,
        isInline: a.isInline ?? false,
        cid: a.contentId ?? null,
      });
    }
    return out;
  } catch {
    return [];
  }
}

/** Case-insensitive lookup of an RFC822 header value from Graph's internetMessageHeaders. */
function headerValue(headers: GraphHeader[] | null | undefined, name: string): string | null {
  if (!headers) return null;
  const target = name.toLowerCase();
  for (const h of headers) {
    if ((h.name ?? "").toLowerCase() === target && h.value) return String(h.value);
  }
  return null;
}

export type GraphIdentity = {
  id: string;
  email: string;
  displayName: string | null;
};

/** Calls Graph /me to identify the connected mailbox. */
export async function fetchGraphMe(accessToken: string): Promise<GraphIdentity> {
  const res = await fetch("https://graph.microsoft.com/v1.0/me", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`[outlook] Graph /me failed (${res.status})`);
  }
  const data = (await res.json()) as {
    id: string;
    mail?: string | null;
    userPrincipalName?: string | null;
    displayName?: string | null;
  };
  return {
    id: data.id,
    email: data.mail ?? data.userPrincipalName ?? "",
    displayName: data.displayName ?? null,
  };
}
