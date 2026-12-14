// On-demand inbound message content for the Growth inbox (Business OS Batch 7
// §2.2 correction A).
//
// The reconciliation ledger (OutreachMailboxMessage) stores METADATA as its
// source of truth; the founder's chosen model for reading what a prospect
// actually wrote is on-demand retrieval with caching, NOT mirroring the
// mailbox. When a conversation is opened we fetch the message body from Graph
// once, SANITISE THE HTML ON THE SERVER (raw provider HTML is never cached and
// never reaches a browser), and cache bodyText + bodyHtmlSanitised +
// bodyFetchedAt on the ledger row. No client / fetch failure → an honest
// { available: false, reason } the UI renders truthfully.
//
// Sanitisation reuses the existing server-side sanitiser approach and
// dependency: the allowlist-based `xss` (js-xss) package, exactly as
// lib/email/sanitize-signature.ts does for pasted signatures (no new
// dependency). The policy here is STRICTER than the signature one because the
// input is hostile inbound email:
// - script/style/iframe/object/embed/form (and friends) removed WITH content;
// - every attribute not allowlisted (so ALL on* event handlers) removed;
// - NO style attributes at all (CSS can trigger remote loads);
// - REMOTE images are never loaded: any <img> that is not a small inline
//   data: image is replaced by a <span data-blocked-image> placeholder the UI
//   renders as "External image blocked";
// - links survive only with http(s)/mailto schemes, are hardened with
//   target="_blank" rel="noopener noreferrer nofollow", and have their ACTUAL
//   host appended visibly so the text can't disguise the destination;
// - trailing quoted history (gmail_quote / Outlook reply divs / blockquote /
//   "On … wrote:" — best-effort heuristics) is wrapped in
//   <div data-quoted-history> so the UI can collapse it behind a toggle.
//
// DEPENDENCY NOTE: this module is deliberately importable from the Playwright
// e2e spec (e2e/isolated-growth-replies.spec.ts seeds its fixture through the
// REAL sanitiser). Runtime imports are therefore limited to `xss`; the Prisma
// and Graph-client types are type-only (erased), and the outreach mailbox is
// read from the environment here rather than value-importing
// lib/outreach/graph-dispatch (which would drag the whole dispatch engine —
// prisma, launch, flow-ops — into the spec's process).

import { FilterXSS } from "xss";
import type { PrismaClient } from "@prisma/client";
import type { GraphMailClient } from "@/lib/outreach/graph-dispatch";

export type MessageContentDb = Pick<PrismaClient, "outreachMailboxMessage">;

// Bounds: inbound mail can be arbitrarily large; the cache is for reading a
// conversation, not archiving attachments-as-HTML.
const MAX_RAW_HTML = 400_000;
const MAX_STORED_HTML = 200_000;
const MAX_STORED_TEXT = 20_000;
const MAX_DATA_URI = 60_000; // same ceiling as the signature sanitiser

// ---------------------------------------------------------------------------
// Quoted-history detection (best-effort, honest)
// ---------------------------------------------------------------------------

/** Strip tags crudely — only used to ask "is there any visible text before X". */
function visibleText(html: string): string {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .trim();
}

/**
 * Split trailing quoted correspondence off an inbound email's HTML.
 * Heuristics (earliest marker wins): Gmail's gmail_quote container, Outlook's
 * reply/forward divider divs, an "On … wrote:" attribution line, or a
 * blockquote that has some original text before it. Best-effort by design —
 * when nothing identifiable is found the whole message stays in `main`.
 */
export function splitQuotedEmailHtml(html: string): { main: string; quoted: string | null } {
  const candidates: number[] = [];

  const gmail = html.search(/<(?:div|blockquote)[^>]*class=["'][^"']*gmail_quote[^"']*["']/i);
  if (gmail >= 0) candidates.push(gmail);

  const outlook = html.search(/<(?:div|hr)[^>]*id=["'](?:divRplyFwdMsg|appendonsend|x_divRplyFwdMsg)["']/i);
  if (outlook >= 0) candidates.push(outlook);

  const wrote = html.search(/On [^<>\n]{3,200}? wrote:/i);
  if (wrote >= 0) candidates.push(wrote);

  const bq = html.search(/<blockquote\b/i);
  if (bq > 0 && visibleText(html.slice(0, bq)).length > 0) candidates.push(bq);

  if (candidates.length === 0) return { main: html, quoted: null };
  const idx = Math.min(...candidates);
  // A marker at the very start means the whole message IS the quote — don't
  // hide everything behind the toggle.
  if (idx === 0 || visibleText(html.slice(0, idx)).length === 0) return { main: html, quoted: null };
  return { main: html.slice(0, idx), quoted: html.slice(idx) };
}

/** Same idea for plain-text bodies: "On … wrote:" or a trailing > quote run. */
export function splitQuotedEmailText(text: string): { main: string; quoted: string | null } {
  const lines = text.split(/\r?\n/);
  let idx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (/^On .{3,200} wrote:\s*$/.test(lines[i]) || /^>/.test(lines[i])) {
      idx = i;
      break;
    }
  }
  if (idx <= 0) return { main: text, quoted: null };
  const main = lines.slice(0, idx).join("\n").trim();
  const quoted = lines.slice(idx).join("\n").trim();
  if (!main || !quoted) return { main: text, quoted: null };
  return { main, quoted };
}

// ---------------------------------------------------------------------------
// The sanitiser
// ---------------------------------------------------------------------------

const BLOCKED_IMAGE_PLACEHOLDER = '<span data-blocked-image="">External image blocked</span>';

// Allowlist: basic formatting only. NO style attributes anywhere (CSS url()
// loads are a remote-tracking channel), no class/id (except our own wrappers,
// injected AFTER filtering so they never need allowlisting).
const inboundFilter = new FilterXSS({
  whiteList: {
    a: ["href"],
    p: [], br: [], blockquote: [], div: [], span: [],
    ul: [], ol: [], li: [],
    b: [], strong: [], i: [], em: [], u: [], s: [], small: [], sub: [], sup: [],
    h1: [], h2: [], h3: [], h4: [], h5: [], h6: [],
    hr: [], pre: [], code: [],
    table: [], thead: [], tbody: [], tfoot: [], tr: [], td: [], th: [],
    img: ["src", "alt"],
  },
  // Remove disallowed tags but keep their text …
  stripIgnoreTag: true,
  // … except these, which are removed WITH their content.
  stripIgnoreTagBody: [
    "script", "style", "svg", "iframe", "object", "embed", "noscript", "title",
    "form", "input", "button", "textarea", "select", "option", "link", "meta", "base", "head", "audio", "video",
  ],
  onTag(tag, rawTag, options) {
    if (tag === "img" && !(options as { isClosing?: boolean }).isClosing) {
      // Only small inline data: images may render; EVERYTHING else (http,
      // https, cid:, protocol-relative, unparseable) becomes the placeholder —
      // no remote load can ever originate from cached content.
      const m = rawTag.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const src = (m?.[1] ?? m?.[2] ?? m?.[3] ?? "").trim();
      const inlineOk = /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(src) && src.length <= MAX_DATA_URI;
      if (!inlineOk) return BLOCKED_IMAGE_PLACEHOLDER;
      return undefined; // default allowlist handling keeps the inline image
    }
    return undefined;
  },
  safeAttrValue(tag, name, value) {
    if (tag === "a" && name === "href") {
      return /^(?:https?:|mailto:)/i.test(value.trim()) ? value.trim() : "";
    }
    if (tag === "img" && name === "src") {
      // onTag already rejected non-inline images; re-assert here for depth.
      return /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(value) && value.length <= MAX_DATA_URI ? value : "";
    }
    if (tag === "img" && name === "alt") {
      return value.replace(/[<>"'&]/g, "");
    }
    return "";
  },
});

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** The visible destination for a hardened link: host for http(s), address for mailto. */
export function linkHostLabel(href: string): string | null {
  try {
    if (/^mailto:/i.test(href)) {
      const addr = href.replace(/^mailto:/i, "").split("?")[0].trim();
      return addr || null;
    }
    return new URL(href).host || null;
  } catch {
    return null;
  }
}

// Harden anchors AFTER allowlist filtering: add target/rel and append the
// actual destination host visibly so link text can't disguise where it goes.
function hardenLinks(clean: string): string {
  return clean.replace(/<a href="([^"]*)">([\s\S]*?)<\/a>/gi, (_m, href: string, inner: string) => {
    if (!href) return inner; // scheme was stripped → no destination → plain text
    const host = linkHostLabel(href);
    const hostNote = host && !inner.includes(host) ? ` <span data-link-host="">(${escapeHtml(host)})</span>` : "";
    return `<a href="${href}" target="_blank" rel="noopener noreferrer nofollow">${inner}${hostNote}</a>`;
  });
}

/**
 * Server-side sanitiser for hostile inbound email HTML. Returns clean HTML in
 * which any identified trailing quoted history is wrapped in
 * <div data-quoted-history> (the UI collapses it behind "Show quoted text").
 * Exported as a pure function so the e2e spec seeds its fixture through the
 * REAL sanitiser. See the module docstring for the policy.
 */
export function sanitiseEmailHtml(dirty: string): string {
  if (!dirty || !dirty.trim()) return "";
  const bounded = dirty.length > MAX_RAW_HTML ? dirty.slice(0, MAX_RAW_HTML) : dirty;
  const { main, quoted } = splitQuotedEmailHtml(bounded);
  const cleanMain = hardenLinks(inboundFilter.process(main)).trim();
  const cleanQuoted = quoted ? hardenLinks(inboundFilter.process(quoted)).trim() : "";
  const joined = cleanQuoted ? `${cleanMain}\n<div data-quoted-history="">${cleanQuoted}</div>` : cleanMain;
  return joined.length > MAX_STORED_HTML ? joined.slice(0, MAX_STORED_HTML) : joined;
}

/** Plain text from SANITISED html (for the AI-suggestion context and text fallback). */
export function htmlToPlainText(cleanHtml: string): string {
  return cleanHtml
    .replace(/<br\s*\/?>(?=.)/gi, "\n")
    .replace(/<\/(?:p|div|blockquote|li|tr|h[1-6]|pre)>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ---------------------------------------------------------------------------
// Cache-or-fetch
// ---------------------------------------------------------------------------

export type LedgerMessageContent =
  | { available: true; bodyText: string | null; bodyHtmlSanitised: string | null }
  | { available: false; reason: "not_connected" | "fetch_failed" | "not_in_mailbox" | "ledger_row_missing" };

/** Mirrors graph-dispatch.outreachMailboxAddress — see the dependency note above. */
function mailboxFromEnv(): string | null {
  const v = process.env.OUTREACH_MAILBOX_ADDRESS?.trim().toLowerCase();
  return v && v.includes("@") ? v : null;
}

/**
 * Content for one ledger message: cached when bodyFetchedAt is set; otherwise
 * fetched from Graph via the injected client, sanitised ON THE SERVER, cached,
 * and returned. A null client (Outlook not connected / mailbox not configured)
 * or a failed fetch returns an honest { available: false, reason } — never a
 * fabricated or raw body. Failures are NOT negatively cached: a later open
 * retries.
 */
export async function getLedgerMessageContent(
  db: MessageContentDb,
  client: GraphMailClient | null,
  ledgerMessageId: string,
  now: Date = new Date(),
): Promise<LedgerMessageContent> {
  const row = await db.outreachMailboxMessage.findFirst({
    where: { id: ledgerMessageId },
    select: { id: true, providerMessageId: true, bodyText: true, bodyHtmlSanitised: true, bodyFetchedAt: true },
  });
  if (!row) return { available: false, reason: "ledger_row_missing" };
  if (row.bodyFetchedAt) return { available: true, bodyText: row.bodyText, bodyHtmlSanitised: row.bodyHtmlSanitised };

  const mailbox = mailboxFromEnv();
  if (!client || !mailbox) return { available: false, reason: "not_connected" };

  let raw: { bodyHtml: string | null; bodyText: string | null } | null;
  try {
    raw = await client.getMessageContent(mailbox, row.providerMessageId);
  } catch {
    return { available: false, reason: "fetch_failed" };
  }
  if (raw === null) return { available: false, reason: "not_in_mailbox" };

  // Sanitise BEFORE caching — raw provider HTML is never stored.
  const bodyHtmlSanitised = raw.bodyHtml ? sanitiseEmailHtml(raw.bodyHtml) || null : null;
  const providerText = raw.bodyText?.trim() || null;
  const derivedText = bodyHtmlSanitised ? htmlToPlainText(bodyHtmlSanitised) || null : null;
  const bodyText = (providerText ?? derivedText)?.slice(0, MAX_STORED_TEXT) ?? null;

  await db.outreachMailboxMessage.update({
    where: { id: row.id },
    data: { bodyText, bodyHtmlSanitised, bodyFetchedAt: now },
  });
  return { available: true, bodyText, bodyHtmlSanitised };
}
