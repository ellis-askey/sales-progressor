import Link from "next/link";
import { commandDb } from "@/lib/command/prisma";
import { deriveOutreachMailboxHealth } from "@/lib/outreach/mailbox-ingest";
import { outreachMailboxAddress, isDispatchEnabled, getOutreachFunnel, type OutreachFunnel } from "@/lib/outreach/graph-dispatch";
import { UncertainResolutionControls } from "@/components/command/growth/UncertainResolutionControls";
import { ReplyWorkspace } from "@/components/command/growth/ReplyWorkspace";
import { OutreachConnectionCard } from "@/components/command/growth/OutreachConnectionCard";
import { deriveOutreachConnectionStatus } from "@/lib/outreach/connection-status";
import {
  repliesEnabled,
  deriveReplyState,
  failedReplyLedgerMarker,
  REPLY_TEMPLATE_KEY,
  type ReplyDisplayState,
} from "@/lib/outreach/reply-send";

// Growth → Inbox (Business OS Batch 4B — the MINIMUM reply surface, G2a).
// The operational gate before any live pilot: incoming replies with prospect
// context, unread/outstanding triage, NDRs, opt-outs, unmatched messages and
// honest mailbox/dispatch state. Server-rendered, CC dark utilitarian. The
// fuller inbox (threads, AI-drafted replies) is a later authorised batch.

function fmt(d: Date | null): string {
  if (!d) return "—";
  return new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
}

export async function InboxTab() {
  const now = new Date();
  const mailbox = outreachMailboxAddress();

  const emptyFunnel: OutreachFunnel = { attempts: 0, providerAccepted: 0, mailboxConfirmed: 0, uniqueProspectsContacted: 0, uncertain: 0 };
  const [conn, unmatchedCount, unmatched, replies, ndrs, optOuts, recentSent, funnel, uncertainRows] = await Promise.all([
    Promise.resolve()
      .then(() => commandDb.outlookConnection.findFirst({ where: { purpose: "outreach" }, select: { email: true, displayName: true, scope: true, needsReconnect: true, lastError: true, lastInboxSyncAt: true } }))
      .catch(() => null),
    Promise.resolve()
      .then(() => commandDb.outreachMailboxMessage.count({ where: { classification: "unmatched", processedAt: null } }))
      .catch(() => 0),
    Promise.resolve()
      .then(() => commandDb.outreachMailboxMessage.findMany({ where: { classification: "unmatched" }, orderBy: { receivedAt: "desc" }, take: 25 }))
      .catch(() => []),
    Promise.resolve()
      .then(() => commandDb.outreachMailboxMessage.findMany({ where: { classification: "reply" }, orderBy: { receivedAt: "desc" }, take: 50 }))
      .catch(() => []),
    Promise.resolve()
      .then(() => commandDb.outreachMailboxMessage.findMany({ where: { classification: "ndr" }, orderBy: { receivedAt: "desc" }, take: 25 }))
      .catch(() => []),
    commandDb.prospect
      .findMany({ where: { NOT: { optedOutAt: null } }, orderBy: { optedOutAt: "desc" }, take: 25, select: { id: true, agencyName: true, optedOutAt: true } })
      .catch(() => []),
    Promise.resolve()
      .then(() => commandDb.outreachMailboxMessage.findMany({ where: { classification: "sent" }, orderBy: { receivedAt: "desc" }, take: 25 }))
      .catch(() => []),
    Promise.resolve()
      .then(() => getOutreachFunnel(commandDb))
      .catch(() => emptyFunnel),
    Promise.resolve()
      .then(() =>
        commandDb.prospectEmail.findMany({
          where: { experimentId: { not: null }, sendState: "uncertain" },
          orderBy: { dispatchStartedAt: "desc" },
          take: 25,
          select: { id: true, toEmail: true, subject: true, failReason: true, dispatchStartedAt: true },
        }),
      )
      .catch(() => []),
  ]);

  const prospectIds = [...new Set([...replies, ...ndrs].map((m) => m.matchedProspectId).filter((v): v is string => !!v))];
  const prospects = prospectIds.length
    ? await commandDb.prospect.findMany({ where: { id: { in: prospectIds } }, select: { id: true, agencyName: true, status: true } })
    : [];
  const prospectById = new Map(prospects.map((p) => [p.id, p]));

  const health = deriveOutreachMailboxHealth(conn, unmatchedCount, now);
  const dispatchOn = isDispatchEnabled();
  const repliesOn = repliesEnabled();
  // Batch 8E: the self-serve connection workflow (status + exact next action).
  const connectionStatus = deriveOutreachConnectionStatus(conn, { mailboxAddress: mailbox }, now);

  // Response workflow (Batch 6C, state machine corrected in Batch 7 §2.2):
  // each reply's display state is the SERVER-DERIVED deriveReplyState — never
  // re-inferred from respondedAt alone. Evidence gathered in bulk:
  // the claim-linked reply rows, the latest failed attempts (found via their
  // [ledger:<id>] failReason marker after a claim release), and Sent Items
  // confirmation of each reply's provider id.
  const claimedEmailIds = [...new Set(replies.map((m) => m.respondedByEmailId).filter((v): v is string => !!v))];
  const [linkedEmails, failedAttempts] = await Promise.all([
    claimedEmailIds.length
      ? commandDb.prospectEmail
          .findMany({
            where: { id: { in: claimedEmailIds } },
            select: { id: true, sendState: true, sgMessageId: true, acceptedAt: true, failReason: true },
          })
          .catch(() => [])
      : Promise.resolve([]),
    commandDb.prospectEmail
      .findMany({
        where: { templateKey: REPLY_TEMPLATE_KEY, sendState: "failed_before_acceptance" },
        orderBy: { dispatchStartedAt: "desc" },
        take: 200,
        select: { id: true, sendState: true, sgMessageId: true, failReason: true },
      })
      .catch(() => []),
  ]);
  const linkedById = new Map(linkedEmails.map((e) => [e.id, e]));
  const replySgIds = linkedEmails.map((e) => e.sgMessageId).filter((v): v is string => !!v);
  const confirmedRows = replySgIds.length
    ? await commandDb.outreachMailboxMessage
        .findMany({ where: { folder: "sentitems", providerMessageId: { in: replySgIds } }, select: { providerMessageId: true } })
        .catch(() => [])
    : [];
  const confirmedSgIds = new Set(confirmedRows.map((r) => r.providerMessageId));

  const withState = replies.map((m) => {
    const linked = m.respondedByEmailId
      ? linkedById.get(m.respondedByEmailId) ?? null
      : failedAttempts.find((f) => f.failReason?.includes(failedReplyLedgerMarker(m.id))) ?? null;
    const mailboxConfirmed = !!(linked?.sgMessageId && confirmedSgIds.has(linked.sgMessageId));
    const state: ReplyDisplayState = deriveReplyState(m, linked, mailboxConfirmed);
    return { m, state };
  });

  // Outstanding = genuinely unanswered: never attempted, or a failed attempt
  // that is safe to retry. In-flight/uncertain are NEITHER outstanding NOR
  // responded — shown separately with honest labels. Responded = provider
  // accepted at least (with the mailbox-confirmation caveat spelt out).
  const outstanding = withState.filter(({ state }) => state === "awaiting_response" || state === "failed");
  const inFlight = withState.filter(({ state }) => state === "response_submitting" || state === "uncertain" || state === "responded_unverified");
  const responded = withState.filter(({ state }) => state === "provider_accepted" || state === "mailbox_confirmed");

  const inFlightLabel: Record<string, string> = {
    response_submitting: "Submitting — a reply attempt is in flight",
    uncertain: "Uncertain — do not retry; awaiting evidence or manual resolution",
    responded_unverified: "Recorded as answered but the reply record is missing — verify in the mailbox",
  };

  const chip = (state: string) =>
    state === "healthy" ? "bg-emerald-950 text-emerald-400 border-emerald-900" :
    state === "degraded" || state === "stale" ? "bg-amber-950 text-amber-400 border-amber-900" :
    state === "failed" ? "bg-red-950 text-red-400 border-red-900" :
    "bg-neutral-900 text-neutral-500 border-neutral-700 border-dashed";

  return (
    <div className="space-y-8">
      {/* Connection workflow (Batch 8E): connect/reconnect/disconnect/first-sync
          with the honest status + exact next action. Sits ABOVE the health strip:
          the connection has to exist before anything below is meaningful. */}
      <OutreachConnectionCard
        status={connectionStatus}
        member={conn ? { email: conn.email, displayName: conn.displayName } : null}
        mailbox={mailbox}
        dispatchOn={dispatchOn}
        repliesOn={repliesOn}
      />

      {/* Mailbox + dispatch state — honest, never green-by-silence */}
      <section className="flex flex-wrap gap-2">
        <div className={`px-3 py-1.5 rounded-lg border text-[11px] ${chip(health.state)}`} title={health.detail}>
          <span className="font-medium">Outreach mailbox{mailbox ? ` (${mailbox})` : ""}</span>
          <span className="mx-1.5 opacity-50">·</span>
          <span>{health.state.replace("_", " ")}</span>
        </div>
        <div className={`px-3 py-1.5 rounded-lg border text-[11px] ${dispatchOn ? "bg-amber-950 text-amber-400 border-amber-900" : "bg-neutral-900 text-neutral-500 border-neutral-700"}`}>
          <span className="font-medium">Dispatch</span>
          <span className="mx-1.5 opacity-50">·</span>
          <span>{dispatchOn ? "ENABLED" : "off (kill-switch)"}</span>
        </div>
        <div
          className={`px-3 py-1.5 rounded-lg border text-[11px] ${repliesOn ? "bg-amber-950 text-amber-400 border-amber-900" : "bg-neutral-900 text-neutral-500 border-neutral-700"}`}
          title="Conversational replies have their own activation switch (OUTREACH_REPLIES_ENABLED), separate from campaign dispatch; turning one on never turns on the other."
        >
          <span className="font-medium">Replies</span>
          <span className="mx-1.5 opacity-50">·</span>
          <span>{repliesOn ? "ENABLED" : "off (separate switch)"}</span>
        </div>
      </section>
      <p className="text-[11px] text-neutral-600 -mt-5">{health.detail}</p>

      {/* Funnel truth (§3.2) — four distinct counts, never conflated */}
      <section>
        <h2 className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider mb-3">Sending funnel — each stage is a different fact</h2>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          {[
            { label: "Dispatch attempts", value: funnel.attempts, hint: "Rows claimed for sending — includes failures and deferrals" },
            { label: "Provider accepted", value: funnel.providerAccepted, hint: "Graph accepted the submission (202). NOT delivery, NOT contact" },
            { label: "Mailbox-confirmed", value: funnel.mailboxConfirmed, hint: "Seen in Sent Items and matched — the sending fact we stand behind" },
            { label: "Prospects contacted", value: funnel.uniqueProspectsContacted, hint: "Unique prospects with at least one mailbox-confirmed send" },
            { label: "Uncertain", value: funnel.uncertain, hint: "Ambiguous submissions holding allowance until evidence or manual resolution" },
          ].map((c) => (
            <div key={c.label} className="border border-neutral-800 rounded-xl bg-neutral-900 px-4 py-3" title={c.hint}>
              <p className="text-lg text-neutral-100 tabular-nums">{c.value}</p>
              <p className="text-[10px] text-neutral-500 mt-0.5 leading-tight">{c.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Uncertain sends (§3.3) — never auto-resolved, never hidden */}
      {uncertainRows.length > 0 && (
        <section>
          <h2 className="text-[11px] font-semibold text-amber-400 uppercase tracking-wider mb-3">
            Uncertain sends — awaiting evidence or manual resolution ({uncertainRows.length})
          </h2>
          <div className="border border-amber-900/60 rounded-xl bg-neutral-900 overflow-hidden divide-y divide-neutral-800">
            {uncertainRows.map((u) => (
              <div key={u.id} className="px-5 py-2.5">
                <p className="text-xs text-neutral-200 truncate">{u.subject ?? "(no subject)"} → {u.toEmail}</p>
                <p className="text-[11px] text-neutral-500 mt-0.5 truncate">
                  {u.failReason ?? "awaiting mailbox reconciliation"}
                  <span className="text-neutral-600"> · attempted {fmt(u.dispatchStartedAt)}</span>
                </p>
                <UncertainResolutionControls prospectEmailId={u.id} />
              </div>
            ))}
          </div>
          <p className="text-[11px] text-neutral-600 mt-2">
            These hold their daily-allowance slot and their step cannot re-dispatch. Rows marked UNRESOLVABLE need a manual Sent Items check.
          </p>
        </section>
      )}

      {/* Replies — the point of this surface. Outstanding = not yet responded. */}
      <section>
        <h2 className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider mb-3">
          Replies{" "}
          {outstanding.length > 0 ? (
            <span className="text-sky-400">({outstanding.length} outstanding)</span>
          ) : (
            replies.length > 0 && <span className="text-neutral-600">(all responded)</span>
          )}
        </h2>
        {replies.length === 0 ? (
          <div className="border border-neutral-800 rounded-xl bg-neutral-900 px-5 py-4">
            <p className="text-sm text-neutral-500">No replies yet. When outreach goes live, every reply lands here with its prospect.</p>
          </div>
        ) : (
          <>
            {outstanding.length === 0 ? (
              <p className="text-sm text-neutral-600 mb-3">Nothing outstanding. Every reply has been answered or is settling.</p>
            ) : (
              <div className="border border-neutral-800 rounded-xl bg-neutral-900 overflow-hidden divide-y divide-neutral-800">
                {outstanding.map(({ m, state }) => {
                  const p = m.matchedProspectId ? prospectById.get(m.matchedProspectId) : null;
                  return (
                    <div key={m.id} className="px-5 py-3 flex items-start gap-3">
                      <span className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${state === "failed" ? "bg-red-400" : "bg-sky-400"}`} />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-neutral-200 truncate">{m.subject ?? "(no subject)"}</p>
                        <p className="text-[11px] text-neutral-500 mt-0.5 truncate">
                          {m.fromEmail}
                          {p && (
                            <>
                              {" · "}
                              <Link href={`/command/prospects?q=${encodeURIComponent(p.agencyName)}`} className="text-sky-400 hover:text-sky-300 underline decoration-sky-800">
                                {p.agencyName}
                              </Link>
                              <span className="ml-1 text-neutral-600">({p.status})</span>
                            </>
                          )}
                        </p>
                        {state === "failed" && (
                          <p className="text-[11px] text-red-400 mt-0.5">
                            Previous reply attempt failed before anything was sent — retry available.
                          </p>
                        )}
                        <ReplyWorkspace ledgerMessageId={m.id} />
                      </div>
                      <span className="text-[10px] text-neutral-600 shrink-0 whitespace-nowrap">{fmt(m.receivedAt)}</span>
                    </div>
                  );
                })}
              </div>
            )}
            {inFlight.length > 0 && (
              <div className="mt-3">
                <h3 className="text-[10px] font-semibold text-amber-400 uppercase tracking-wider mb-2">
                  Reply attempts settling — not answered, not retryable
                </h3>
                <div className="border border-amber-900/60 rounded-xl bg-neutral-900 overflow-hidden divide-y divide-neutral-800">
                  {inFlight.map(({ m, state }) => {
                    const p = m.matchedProspectId ? prospectById.get(m.matchedProspectId) : null;
                    return (
                      <div key={m.id} className="px-5 py-2.5">
                        <p className="text-xs text-neutral-200 truncate">{m.subject ?? "(no subject)"}</p>
                        <p className="text-[11px] text-neutral-500 mt-0.5 truncate">
                          {m.fromEmail}
                          {p && ` · ${p.agencyName}`}
                        </p>
                        <p className="text-[11px] text-amber-400 mt-0.5">{inFlightLabel[state]}</p>
                        <ReplyWorkspace ledgerMessageId={m.id} />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {responded.length > 0 && (
              <div className="mt-3">
                <h3 className="text-[10px] font-semibold text-neutral-600 uppercase tracking-wider mb-2">Responded</h3>
                <ul className="border border-neutral-800 rounded-xl bg-neutral-900/60 divide-y divide-neutral-800/60 overflow-hidden">
                  {responded.map(({ m, state }) => {
                    const p = m.matchedProspectId ? prospectById.get(m.matchedProspectId) : null;
                    return (
                      <li key={m.id} className="px-4 py-2 flex items-start gap-3">
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] text-neutral-500 truncate">{m.subject ?? "(no subject)"}</p>
                          <p className="text-[10px] text-neutral-600 truncate">
                            {m.fromEmail}
                            {p && ` · ${p.agencyName}`}
                          </p>
                        </div>
                        <span
                          className={`text-[10px] shrink-0 whitespace-nowrap text-right ${state === "mailbox_confirmed" ? "text-emerald-500/80" : "text-emerald-600/80"}`}
                          title={state === "mailbox_confirmed" ? "The reply was seen in Sent Items" : "Graph accepted the submission; the next mailbox sync confirms it from Sent Items"}
                        >
                          {state === "mailbox_confirmed" ? "Sent, mailbox-confirmed" : "Sent, provider accepted; awaiting mailbox confirmation"}
                          {m.respondedAt ? ` · ${fmt(m.respondedAt)}` : ""}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </>
        )}
      </section>

      {/* Unmatched — triage, never silently dropped */}
      <section>
        <h2 className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider mb-3">
          Unmatched messages {unmatchedCount > 0 && <span className="text-amber-400">({unmatchedCount} need triage)</span>}
        </h2>
        {unmatched.length === 0 ? (
          <p className="text-sm text-neutral-600">Nothing awaiting triage.</p>
        ) : (
          <div className="border border-amber-900/60 rounded-xl bg-neutral-900 overflow-hidden divide-y divide-neutral-800">
            {unmatched.map((m) => (
              <div key={m.id} className="px-5 py-2.5 flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-neutral-200 truncate">{m.subject ?? "(no subject)"}</p>
                  <p className="text-[11px] text-neutral-500 truncate">{m.fromEmail}</p>
                </div>
                <span className="text-[10px] text-neutral-600 shrink-0">{fmt(m.receivedAt)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Opt-outs + NDRs side by side */}
      <div className="grid md:grid-cols-2 gap-6">
        <section>
          <h2 className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider mb-3">Opt-outs (permanent)</h2>
          {optOuts.length === 0 ? (
            <p className="text-sm text-neutral-600">None recorded.</p>
          ) : (
            <ul className="border border-neutral-800 rounded-xl bg-neutral-900 divide-y divide-neutral-800 overflow-hidden">
              {optOuts.map((p) => (
                <li key={p.id} className="px-4 py-2 text-xs text-neutral-300 flex justify-between gap-3">
                  <span className="truncate">{p.agencyName}</span>
                  <span className="text-neutral-600 shrink-0">{fmt(p.optedOutAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2 className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider mb-3">Delivery failures (NDRs)</h2>
          {ndrs.length === 0 ? (
            <p className="text-sm text-neutral-600">None recorded.</p>
          ) : (
            <ul className="border border-neutral-800 rounded-xl bg-neutral-900 divide-y divide-neutral-800 overflow-hidden">
              {ndrs.map((m) => (
                <li key={m.id} className="px-4 py-2 text-xs text-neutral-300 flex justify-between gap-3">
                  <span className="truncate">{m.subject ?? m.fromEmail}</span>
                  <span className="text-neutral-600 shrink-0">{fmt(m.receivedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Sent (mailbox-confirmed) */}
      <section>
        <h2 className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider mb-3">
          Sent — mailbox-confirmed <span className="text-neutral-600 normal-case">(presence in Sent Items; NOT recipient delivery)</span>
        </h2>
        {recentSent.length === 0 ? (
          <p className="text-sm text-neutral-600">No outreach has been sent.</p>
        ) : (
          <ul className="border border-neutral-800 rounded-xl bg-neutral-900 divide-y divide-neutral-800 overflow-hidden">
            {recentSent.map((m) => (
              <li key={m.id} className="px-4 py-2 text-xs text-neutral-300 flex justify-between gap-3">
                <span className="truncate">{m.subject ?? "(no subject)"} → {m.toEmail}</span>
                <span className="text-neutral-600 shrink-0">{fmt(m.receivedAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
