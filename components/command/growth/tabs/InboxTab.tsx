import Link from "next/link";
import { commandDb } from "@/lib/command/prisma";
import { deriveOutreachMailboxHealth } from "@/lib/outreach/mailbox-ingest";
import { outreachMailboxAddress, isDispatchEnabled, getOutreachFunnel, type OutreachFunnel } from "@/lib/outreach/graph-dispatch";
import { UncertainResolutionControls } from "@/components/command/growth/UncertainResolutionControls";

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
      .then(() => commandDb.outlookConnection.findFirst({ where: { purpose: "outreach" }, select: { email: true, needsReconnect: true, lastError: true, lastInboxSyncAt: true } }))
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

  const chip = (state: string) =>
    state === "healthy" ? "bg-emerald-950 text-emerald-400 border-emerald-900" :
    state === "degraded" || state === "stale" ? "bg-amber-950 text-amber-400 border-amber-900" :
    state === "failed" ? "bg-red-950 text-red-400 border-red-900" :
    "bg-neutral-900 text-neutral-500 border-neutral-700 border-dashed";

  return (
    <div className="space-y-8">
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

      {/* Replies — the point of this surface */}
      <section>
        <h2 className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider mb-3">
          Replies {replies.length > 0 && <span className="text-neutral-600">— newest first</span>}
        </h2>
        {replies.length === 0 ? (
          <div className="border border-neutral-800 rounded-xl bg-neutral-900 px-5 py-4">
            <p className="text-sm text-neutral-500">No replies yet. When outreach goes live, every reply lands here with its prospect.</p>
          </div>
        ) : (
          <div className="border border-neutral-800 rounded-xl bg-neutral-900 overflow-hidden divide-y divide-neutral-800">
            {replies.map((m) => {
              const p = m.matchedProspectId ? prospectById.get(m.matchedProspectId) : null;
              return (
                <div key={m.id} className="px-5 py-3 flex items-start gap-3">
                  <span className="w-2 h-2 rounded-full shrink-0 mt-1.5 bg-sky-400" />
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
                  </div>
                  <span className="text-[10px] text-neutral-600 shrink-0 whitespace-nowrap">{fmt(m.receivedAt)}</span>
                </div>
              );
            })}
          </div>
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
