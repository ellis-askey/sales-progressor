"use client";

// Support workspace (Business OS Batch 4C, M1) — CC dark utilitarian.
// Desktop: 3-pane (inbox · conversation · context) per doc 07 §5. Mobile
// (<md): single-pane stack inbox → conversation with a back button, sticky
// composer with safe-area padding and 44px touch targets. Polls every 12s.
// Context panel kept deliberately simple for M1: org identity + opener +
// started date; account facts/exceptions/feedback land in M3/M4.

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  listSupportInboxAction,
  getSupportConversationAdminAction,
  sendSupportReplyAction,
  resolveSupportConversationAction,
  reopenSupportConversationAction,
  type AdminSupportInboxRow,
} from "@/app/actions/support-admin";
import { PushSettings } from "@/components/command/support/PushSettings";

const POLL_MS = 12_000;

interface ThreadMessage {
  id: string;
  senderKind: string;
  body: string;
  createdAt: string;
  clientMsgId: string | null;
  pending?: boolean;
  failed?: boolean;
}

const STATUS_META: Record<string, { label: string; cls: string }> = {
  open: { label: "Open", cls: "text-neutral-300 border-neutral-700" },
  waiting_tsp: { label: "Waiting on us", cls: "text-amber-400 border-amber-900/60" },
  waiting_customer: { label: "Waiting on customer", cls: "text-sky-400 border-sky-900/60" },
  resolved: { label: "Resolved", cls: "text-emerald-400 border-emerald-900/60" },
};

function fmt(iso: string): string {
  const d = new Date(iso);
  const sameDay = new Date().toDateString() === d.toDateString();
  return sameDay
    ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function StatusPill({ status }: { status: string }) {
  const meta = STATUS_META[status] ?? { label: status, cls: "text-neutral-400 border-neutral-700" };
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.cls}`}>
      {meta.label}
    </span>
  );
}

export function SupportWorkspace({ initialInbox }: { initialInbox: AdminSupportInboxRow[] }) {
  const [inbox, setInbox] = useState<AdminSupportInboxRow[]>(initialInbox);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [threadStatus, setThreadStatus] = useState<string>("open");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [composer, setComposer] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selectedId;

  const selected = inbox.find((r) => r.id === selectedId) ?? null;

  const refreshInbox = useCallback(async () => {
    const res = await listSupportInboxAction();
    if (res.ok) setInbox(res.data);
  }, []);

  const refreshThread = useCallback(async (id: string) => {
    const res = await getSupportConversationAdminAction(id);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    if (!res.data) {
      setError("Conversation not found.");
      return;
    }
    setError(null);
    setThreadStatus(res.data.status);
    setMessages((prev) => {
      const server: ThreadMessage[] = res.data!.messages.map((m) => ({
        id: m.id,
        senderKind: m.senderKind,
        body: m.body,
        createdAt: new Date(m.createdAt).toISOString(),
        clientMsgId: m.clientMsgId,
      }));
      const confirmed = new Set(server.map((m) => m.clientMsgId).filter(Boolean));
      const local = prev.filter((m) => (m.pending || m.failed) && m.clientMsgId && !confirmed.has(m.clientMsgId));
      return [...server, ...local];
    });
  }, []);

  useEffect(() => {
    const t = setInterval(() => {
      refreshInbox();
      const id = selectedRef.current;
      if (id) refreshThread(id);
    }, POLL_MS);
    return () => clearInterval(t);
  }, [refreshInbox, refreshThread]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  async function open(id: string) {
    setSelectedId(id);
    setMessages([]);
    setLoading(true);
    await refreshThread(id);
    setLoading(false);
    refreshInbox(); // opening marks read server-side; clear the unread badge
  }

  async function deliver(clientMsgId: string, body: string) {
    const id = selectedRef.current;
    if (!id) return;
    const res = await sendSupportReplyAction({ conversationId: id, body, clientMsgId });
    if (res.ok) {
      setMessages((prev) =>
        prev.map((m) =>
          m.clientMsgId === clientMsgId
            ? {
                id: res.data.id,
                senderKind: res.data.senderKind,
                body: res.data.body,
                createdAt: new Date(res.data.createdAt).toISOString(),
                clientMsgId,
              }
            : m,
        ),
      );
      setThreadStatus("waiting_customer");
      refreshInbox();
    } else {
      setMessages((prev) =>
        prev.map((m) => (m.clientMsgId === clientMsgId ? { ...m, pending: false, failed: true } : m)),
      );
    }
  }

  function send() {
    const body = composer.trim();
    if (!body || !selectedId) return;
    const clientMsgId = crypto.randomUUID();
    setMessages((prev) => [
      ...prev,
      {
        id: `local-${clientMsgId}`,
        senderKind: "tsp",
        body,
        createdAt: new Date().toISOString(),
        clientMsgId,
        pending: true,
      },
    ]);
    setComposer("");
    void deliver(clientMsgId, body);
  }

  async function resolve() {
    if (!selectedId || actionBusy) return;
    setActionBusy(true);
    const res = await resolveSupportConversationAction(selectedId);
    setActionBusy(false);
    if (res.ok) {
      setThreadStatus("resolved");
      refreshInbox();
    } else {
      setError(res.error);
    }
  }

  async function reopen() {
    if (!selectedId || actionBusy) return;
    setActionBusy(true);
    const res = await reopenSupportConversationAction(selectedId);
    setActionBusy(false);
    if (res.ok) {
      setThreadStatus("open");
      refreshInbox();
    } else {
      setError(res.error);
    }
  }

  // ── Panes ───────────────────────────────────────────────────────────────────

  const inboxPane = (
    <div className="flex flex-col border border-neutral-800 rounded-xl bg-neutral-900 overflow-hidden md:w-80 md:flex-shrink-0 min-h-0">
      <div className="px-4 py-3 border-b border-neutral-800 flex items-center justify-between">
        <span className="text-xs font-medium text-neutral-400">Inbox</span>
        <span className="text-[10px] text-neutral-600 tabular-nums">auto-refresh 12s</span>
      </div>
      {inbox.length === 0 ? (
        <div className="p-5">
          <p className="text-sm text-neutral-400">No conversations yet.</p>
          <p className="text-xs text-neutral-600 mt-1">
            When a customer messages from the agent app&rsquo;s &ldquo;Message us&rdquo;, it lands here.
          </p>
        </div>
      ) : (
        <ul className="overflow-y-auto divide-y divide-neutral-800/70">
          {inbox.map((row) => (
            <li key={row.id}>
              <button
                type="button"
                onClick={() => open(row.id)}
                className={`w-full text-left px-4 py-3 min-h-[44px] hover:bg-neutral-800/50 transition-colors ${
                  row.id === selectedId ? "bg-neutral-800/70" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-sm truncate ${row.unreadCount > 0 ? "text-neutral-100 font-semibold" : "text-neutral-300"}`}>
                    {row.orgName}
                  </span>
                  <span className="text-[10px] text-neutral-600 tabular-nums flex-shrink-0">{fmt(row.lastMessageAt)}</span>
                </div>
                <div className="flex items-center justify-between gap-2 mt-1">
                  <span className="text-xs text-neutral-500 truncate">{row.subject || row.lastPreview || "Conversation"}</span>
                  {row.unreadCount > 0 && (
                    <span className="flex-shrink-0 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-sky-600 text-white text-[10px] font-semibold tabular-nums">
                      {row.unreadCount}
                    </span>
                  )}
                </div>
                <div className="mt-1.5">
                  <StatusPill status={row.status} />
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  const conversationPane = selected ? (
    <div className="flex flex-col flex-1 min-w-0 min-h-0 border border-neutral-800 rounded-xl bg-neutral-900 overflow-hidden">
      <div className="px-4 py-3 border-b border-neutral-800 flex items-center gap-3 flex-wrap">
        <button
          type="button"
          onClick={() => setSelectedId(null)}
          className="md:hidden min-h-[44px] min-w-[44px] -my-2 -ml-2 flex items-center justify-center text-neutral-400 hover:text-neutral-200"
          aria-label="Back to inbox"
        >
          ←
        </button>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-medium text-neutral-100 truncate">
            {selected.orgName}
            {selected.subject ? <span className="text-neutral-500 font-normal"> · {selected.subject}</span> : null}
          </div>
        </div>
        <StatusPill status={threadStatus} />
        {threadStatus === "resolved" ? (
          <button
            type="button"
            onClick={reopen}
            disabled={actionBusy}
            className="min-h-[44px] md:min-h-0 px-3 py-1.5 text-xs rounded-lg border border-neutral-700 text-neutral-300 hover:bg-neutral-800 disabled:opacity-50"
          >
            Reopen
          </button>
        ) : (
          <button
            type="button"
            onClick={resolve}
            disabled={actionBusy}
            className="min-h-[44px] md:min-h-0 px-3 py-1.5 text-xs rounded-lg border border-emerald-900/60 text-emerald-400 hover:bg-emerald-950/40 disabled:opacity-50"
          >
            Resolve
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-2.5 min-h-[240px] max-h-[60vh] md:max-h-none">
        {loading && <p className="text-xs text-neutral-500">Loading conversation…</p>}
        {error && !loading && <p className="text-xs text-red-400">{error}</p>}
        {!loading && !error && messages.length === 0 && (
          <p className="text-xs text-neutral-500">No messages yet.</p>
        )}
        {messages.map((m) => {
          const mine = m.senderKind === "tsp";
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] rounded-xl px-3 py-2 text-sm whitespace-pre-wrap break-words ${
                  mine ? "bg-sky-900/50 text-sky-100" : "bg-neutral-800 text-neutral-200"
                } ${m.pending ? "opacity-60" : ""}`}
              >
                {m.body}
                <div className="mt-1 text-[10px] text-neutral-500 tabular-nums">
                  {m.pending ? "Sending…" : m.failed ? (
                    <span className="text-red-400">
                      Failed ·{" "}
                      <button
                        type="button"
                        className="underline"
                        onClick={() => {
                          if (!m.clientMsgId) return;
                          setMessages((prev) =>
                            prev.map((x) => (x.clientMsgId === m.clientMsgId ? { ...x, pending: true, failed: false } : x)),
                          );
                          void deliver(m.clientMsgId, m.body);
                        }}
                      >
                        retry
                      </button>
                    </span>
                  ) : (
                    fmt(m.createdAt)
                  )}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div
        className="border-t border-neutral-800 p-3 flex gap-2 items-end sticky bottom-0 bg-neutral-900"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      >
        <textarea
          value={composer}
          onChange={(e) => setComposer(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="Reply as TSP…"
          rows={2}
          className="flex-1 min-h-[44px] rounded-lg bg-neutral-950 border border-neutral-800 px-3 py-2 text-sm text-neutral-200 placeholder:text-neutral-600 resize-y focus:outline-none focus:border-neutral-600"
        />
        <button
          type="button"
          onClick={send}
          disabled={!composer.trim()}
          className="min-h-[44px] px-4 py-2 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-sm font-medium disabled:opacity-40"
        >
          Send
        </button>
      </div>
    </div>
  ) : (
    <div className="hidden md:flex flex-1 items-center justify-center border border-neutral-800 rounded-xl bg-neutral-900 min-h-[320px]">
      <p className="text-sm text-neutral-500">
        {inbox.length === 0 ? "No conversations yet — customer messages land here." : "Select a conversation."}
      </p>
    </div>
  );

  const contextPane = selected ? (
    <div className="hidden lg:block w-72 flex-shrink-0 border border-neutral-800 rounded-xl bg-neutral-900 p-4 space-y-4 self-start">
      <div>
        <div className="text-[10px] uppercase tracking-wider text-neutral-600 mb-1">
          {selected.orgKind === "agency" ? "Agency" : "Progression business"}
        </div>
        <Link
          href={selected.orgKind === "agency" ? `/command/agency/${selected.orgId}` : `/command/businesses/${selected.orgId}`}
          className="text-sm text-sky-400 hover:text-sky-300 hover:underline"
        >
          {selected.orgName}
        </Link>
      </div>
      <div>
        <div className="text-[10px] uppercase tracking-wider text-neutral-600 mb-1">Opened by</div>
        <div className="text-sm text-neutral-300">{selected.openedByName}</div>
      </div>
      <div>
        <div className="text-[10px] uppercase tracking-wider text-neutral-600 mb-1">Started</div>
        <div className="text-sm text-neutral-300">
          {new Date(selected.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
        </div>
      </div>
      <p className="text-[11px] text-neutral-600 leading-relaxed border-t border-neutral-800 pt-3">
        Account facts, open exceptions and linked feedback join this panel in later batches (M3/M4).
      </p>
    </div>
  ) : null;

  return (
    <div className="space-y-3">
      {/* M2: per-device push controls — visible on desktop and in the mobile
          inbox view (hidden while a conversation is open on mobile so the
          thread keeps the full height). */}
      <div className={`${selectedId ? "hidden md:flex" : "flex"} justify-end`}>
        <PushSettings />
      </div>
      <div className="flex gap-4 items-stretch md:min-h-[480px]">
        {/* Mobile: single-pane stack (inbox OR conversation). Desktop: all panes. */}
        <div className={`${selectedId ? "hidden md:flex" : "flex"} flex-col w-full md:w-auto`}>{inboxPane}</div>
        <div className={`${selectedId ? "flex" : "hidden md:flex"} flex-col flex-1 min-w-0`}>{conversationPane}</div>
        {contextPane}
      </div>
    </div>
  );
}
