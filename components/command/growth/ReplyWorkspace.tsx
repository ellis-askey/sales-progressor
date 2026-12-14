"use client";

// Growth inbox response workflow (Business OS Batch 6C, corrected in Batch 7
// §2.2). Inline per-row panel: open the conversation, read what the prospect
// ACTUALLY wrote (sanitised cached content rendered in a sandboxed iframe —
// the same safe pattern as EmailDetailDrawer's email preview), prepare a reply
// (optionally AI pre-filled, always editable), then EXPLICITLY approve and
// send. The reply's lifecycle state comes from the server's single derivation
// (deriveReplyState) and every state renders honestly:
// - awaiting_response → composer
// - failed → composer + "previous attempt failed before anything was sent" (retry is safe)
// - response_submitting → composer locked (an attempt is in flight)
// - uncertain → composer locked, DO NOT retry, the existing resolution controls
// - provider_accepted → sent, with the "awaiting mailbox confirmation" caveat
// - mailbox_confirmed → sent, mailbox-confirmed
// - responded_unverified → recorded as claimed but the reply record is missing; verify in the mailbox
// Nothing here can send without the server-side gates in
// lib/outreach/reply-send.ts agreeing. CC dark utilitarian styling; everything
// wraps, nothing overflows horizontally.

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  getInboxThreadAction,
  suggestInboxReplyAction,
  sendInboxReplyAction,
  type InboxThread,
} from "@/app/actions/outreach-admin";
import { UncertainResolutionControls } from "@/components/command/growth/UncertainResolutionControls";
import type { ReplySuggestionBasis, InboundContentState } from "@/lib/outreach/reply-suggest";

function fmt(d: Date | string | null): string {
  if (!d) return "unknown time";
  return new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
}

// The sandboxed-iframe document for one inbound message's SANITISED html —
// matches the EmailDetailDrawer pattern (srcDoc + sandbox="") so even the
// already-clean content runs with zero script/remote-load capability.
function emailSrcDoc(html: string, showQuoted: boolean): string {
  const css = [
    "html,body{margin:0;padding:10px;background:#0b1526;color:#d4d4d8;font:12px/1.55 system-ui,-apple-system,'Segoe UI',sans-serif;word-break:break-word;overflow-wrap:anywhere}",
    "a{color:#7dd3fc}",
    "blockquote{border-left:2px solid #3f3f46;margin:6px 0;padding:2px 0 2px 10px;color:#a1a1aa}",
    "[data-blocked-image]{display:inline-block;border:1px dashed #52525b;border-radius:4px;color:#a1a1aa;font-size:10px;padding:2px 8px}",
    "[data-link-host]{color:#71717a;font-size:11px}",
    `[data-quoted-history]{display:${showQuoted ? "block" : "none"}}`,
    "p{margin:0 0 8px} img{max-width:100%} table{max-width:100%} pre{white-space:pre-wrap}",
  ].join("");
  return `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${html}</body></html>`;
}

function contentUnavailableCopy(reason: string): string {
  return reason === "not_connected"
    ? "Message content unavailable — Outlook not connected."
    : "Message content unavailable — it could not be retrieved from the mailbox.";
}

// One inbound message's content: sanitised HTML in a sandboxed iframe (with
// the quoted history collapsed behind a toggle), plain text as a preformatted
// fallback, or the honest unavailable line.
function InboundContent({ content }: { content: InboundContentState }) {
  const [showQuoted, setShowQuoted] = useState(false);
  if (content.state === "unavailable") {
    return <p className="mt-1 text-[10px] text-neutral-500 italic">{contentUnavailableCopy(content.reason)}</p>;
  }
  const hasQuoted = !!content.htmlSanitised?.includes("data-quoted-history");
  if (content.htmlSanitised) {
    return (
      <div className="mt-1.5">
        <iframe
          title="Message content"
          sandbox=""
          srcDoc={emailSrcDoc(content.htmlSanitised, showQuoted)}
          style={{ width: "100%", height: showQuoted ? 280 : 160, border: "none", display: "block", borderRadius: 8, background: "#0b1526" }}
        />
        {hasQuoted && (
          <button
            type="button"
            onClick={() => setShowQuoted((v) => !v)}
            className="mt-1 text-[10px] text-neutral-500 hover:text-neutral-300 underline decoration-neutral-700"
          >
            {showQuoted ? "Hide quoted text" : "Show quoted text"}
          </button>
        )}
      </div>
    );
  }
  if (content.text) {
    return <pre className="mt-1 whitespace-pre-wrap break-words text-[11px] text-neutral-300 font-sans">{content.text}</pre>;
  }
  return <p className="mt-1 text-[10px] text-neutral-600 italic">This message has no body.</p>;
}

export function ReplyWorkspace({ ledgerMessageId }: { ledgerMessageId: string }) {
  const [open, setOpen] = useState(false);
  const [thread, setThread] = useState<InboxThread | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [suggestedBasis, setSuggestedBasis] = useState<ReplySuggestionBasis | null>(null);
  const [suggestError, setSuggestError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState<Date | null>(null);
  const [loading, startLoading] = useTransition();
  const [suggesting, startSuggesting] = useTransition();
  const [sending, startSending] = useTransition();

  function load() {
    setLoadError(null);
    startLoading(async () => {
      const res = await getInboxThreadAction(ledgerMessageId);
      if (!res.ok) setLoadError(res.error);
      else {
        setThread(res);
        setOpen(true);
      }
    });
  }

  function suggest() {
    setSuggestError(null);
    startSuggesting(async () => {
      const res = await suggestInboxReplyAction(ledgerMessageId);
      if (!res.ok) setSuggestError(res.error);
      else {
        setBody(res.text);
        setSuggestedBasis(res.basis);
      }
    });
  }

  function send() {
    setSendError(null);
    startSending(async () => {
      const res = await sendInboxReplyAction(ledgerMessageId, body);
      if (!res.ok) {
        setSendError(res.error);
        setConfirming(false);
      } else {
        setSentAt(new Date());
        setConfirming(false);
      }
    });
  }

  if (!open) {
    return (
      <div className="mt-1.5">
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="text-[11px] px-2 py-1 rounded-md border border-neutral-700 text-neutral-300 hover:border-neutral-500 hover:text-neutral-100 disabled:opacity-40"
        >
          {loading ? "Opening…" : "Open conversation"}
        </button>
        {loadError && <p className="text-[11px] text-red-400 mt-1">{loadError}</p>}
      </div>
    );
  }
  if (!thread) return null;

  const ctx = thread.context;
  // A send that just succeeded in THIS session is provider-accepted (the
  // mailbox sync confirms it later) — same honest caveat as the server state.
  const state = sentAt ? "provider_accepted" : thread.state;
  const composerOpen = state === "awaiting_response" || state === "failed";

  return (
    <div className="mt-2 border border-neutral-700 rounded-lg bg-neutral-950 overflow-hidden">
      {/* Prospect + campaign context strip */}
      <div className="px-3 py-2 border-b border-neutral-800 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
        {ctx.prospect ? (
          <>
            <Link
              href={`/command/prospects?q=${encodeURIComponent(ctx.prospect.agencyName)}`}
              className="text-sky-400 hover:text-sky-300 underline decoration-sky-800"
            >
              {ctx.prospect.agencyName}
            </Link>
            <span className="text-neutral-500">status: {ctx.prospect.status}</span>
            {ctx.prospect.location && <span className="text-neutral-600">{ctx.prospect.location}</span>}
          </>
        ) : (
          <span className="text-amber-400">No matched prospect. Replying is blocked until this message is triaged.</span>
        )}
        {ctx.campaign?.experimentTitle && (
          <span className="text-neutral-500">
            campaign: {ctx.campaign.experimentTitle}
            {ctx.campaign.stepIndex !== null && ` (step ${ctx.campaign.stepIndex + 1})`}
          </span>
        )}
        <button type="button" onClick={() => setOpen(false)} className="ml-auto text-neutral-500 hover:text-neutral-300">
          Close
        </button>
      </div>

      {/* Thread: outbound right, inbound left. Inbound messages render their
          ACTUAL sanitised content (fetched on demand and cached); when it can't
          be had the unavailable reason is stated, never papered over. */}
      <div className="px-3 py-3 space-y-2 max-h-[28rem] overflow-y-auto">
        {ctx.thread.map((m) => (
          <div key={m.ledgerMessageId} className={`flex ${m.direction === "outbound" ? "justify-end" : "justify-start"}`}>
            <div
              className={`min-w-0 rounded-lg px-3 py-2 border text-[11px] ${
                m.direction === "outbound"
                  ? "max-w-[85%] bg-neutral-900 border-neutral-700 text-neutral-300"
                  : "w-full sm:max-w-[92%] bg-sky-950/40 border-sky-900/60 text-neutral-200"
              }`}
            >
              <p className="text-[10px] text-neutral-500 mb-0.5">
                {m.direction === "outbound" ? "Us" : m.fromEmail} · {fmt(m.receivedAt)}
              </p>
              <p className="break-words font-medium">{m.subject ?? "(no subject)"}</p>
              {m.direction === "outbound" ? (
                m.body ? <p className="mt-1 whitespace-pre-wrap break-words text-neutral-400">{m.body}</p> : null
              ) : m.content ? (
                <InboundContent content={m.content} />
              ) : null}
            </div>
          </div>
        ))}
      </div>

      {/* Composer / state — one honest line per lifecycle state */}
      <div className="px-3 py-3 border-t border-neutral-800 space-y-2">
        {state === "mailbox_confirmed" && (
          <p className="text-[11px] text-emerald-400">
            Sent — mailbox-confirmed.{" "}
            <span className="text-neutral-500">The reply is in Sent Items{thread.respondedAt ? ` (responded ${fmt(thread.respondedAt)})` : ""}. This conversation has been answered.</span>
          </p>
        )}
        {state === "provider_accepted" && (
          <p className="text-[11px] text-emerald-400">
            Sent — provider accepted, awaiting mailbox confirmation.{" "}
            <span className="text-neutral-500">
              Graph accepted the submission{(sentAt ?? thread.respondedAt) ? ` ${fmt(sentAt ?? thread.respondedAt)}` : ""}; the next mailbox sync confirms it from Sent Items.
            </span>
          </p>
        )}
        {state === "response_submitting" && (
          <p className="text-[11px] text-amber-400">
            A reply is being submitted.{" "}
            <span className="text-neutral-500">The composer is locked until the attempt settles — approving again would risk a duplicate email.</span>
          </p>
        )}
        {state === "uncertain" && (
          <div className="space-y-1">
            <p className="text-[11px] text-amber-400">
              Reply outcome uncertain — do not retry.{" "}
              <span className="text-neutral-500">
                The send attempt ended ambiguously: it may have gone out. Retrying is the duplicate-email path. It resolves from mailbox evidence or your manual resolution below.
              </span>
            </p>
            {thread.reply && <UncertainResolutionControls prospectEmailId={thread.reply.prospectEmailId} />}
          </div>
        )}
        {state === "responded_unverified" && (
          <p className="text-[11px] text-amber-400">
            Recorded as answered, but the reply record is missing.{" "}
            <span className="text-neutral-500">Do not retry from here — check the mailbox's Sent Items to verify what actually went out.</span>
          </p>
        )}
        {state === "failed" && (
          <p className="text-[11px] text-red-400">
            The previous attempt failed before anything was sent.{" "}
            <span className="text-neutral-500">
              Nothing reached the prospect{thread.reply?.failReason ? ` (${thread.reply.failReason.replace(/^\[ledger:[^\]]*\]\s*/, "").slice(0, 120)})` : ""} — retrying is safe.
            </span>
          </p>
        )}

        {composerOpen && (
          <>
            {!thread.repliesEnabled && (
              <p className="text-[11px] text-neutral-500">
                Replies are switched off (OUTREACH_REPLIES_ENABLED). You can read the thread and prepare a draft, but the send is refused server-side until the replies switch is turned on. This switch is separate from campaign dispatch.
              </p>
            )}
            <textarea
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                setConfirming(false);
              }}
              rows={5}
              placeholder="Write the reply, or start from a suggestion"
              className="w-full bg-neutral-900 border border-neutral-700 rounded-md px-2.5 py-2 text-xs text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus:border-neutral-500 resize-y"
            />
            {suggestedBasis && (
              <p className="text-[10px] text-amber-400">
                {suggestedBasis === "full_content"
                  ? "AI suggestion, based on the prospect's actual message."
                  : "AI suggestion, based on subjects only (the message content was unavailable)."}{" "}
                Review and edit before sending; nothing goes out without your approval.
              </p>
            )}
            {suggestError && <p className="text-[11px] text-red-400">{suggestError}</p>}
            {sendError && <p className="text-[11px] text-red-400">{sendError}</p>}

            {!confirming ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={suggest}
                  disabled={suggesting || !thread.suggestionAvailable}
                  title={thread.suggestionAvailable ? undefined : "AI suggestions are not configured on this environment"}
                  className="text-[11px] px-2.5 py-1 rounded-md border border-neutral-700 text-neutral-300 hover:border-neutral-500 hover:text-neutral-100 disabled:opacity-40"
                >
                  {suggesting ? "Drafting…" : "Suggest a reply"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(true)}
                  disabled={body.trim().length === 0}
                  className="text-[11px] px-2.5 py-1 rounded-md bg-neutral-100 text-neutral-900 font-medium disabled:opacity-40"
                >
                  Approve and send
                </button>
              </div>
            ) : (
              <div className="border border-amber-900/60 rounded-lg p-3 bg-neutral-900 space-y-2">
                <p className="text-[11px] text-neutral-300">
                  This sends the reply above from <span className="text-neutral-100 font-medium">{thread.mailbox ?? "the outreach mailbox"}</span> in the same conversation thread, to {ctx.inbound.fromEmail}. It cannot be unsent.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={send}
                    disabled={sending}
                    className="text-[11px] px-2.5 py-1 rounded-md bg-neutral-100 text-neutral-900 font-medium disabled:opacity-40"
                  >
                    {sending ? "Sending…" : "Send the reply"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(false)}
                    disabled={sending}
                    className="text-[11px] px-2.5 py-1 rounded-md border border-neutral-700 text-neutral-400 hover:text-neutral-200"
                  >
                    Back
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
