"use client";

// Customer-side support messenger (Business OS Batch 4C, M1).
// Conversation list + thread + composer in the agent app's plain styling.
// Polls every 12s while mounted (house AutoRefresh cadence); sends are
// optimistic with a stable clientMsgId so a retry can never double-send.
// States: first-use ("How can we help?"), loading, empty thread, send error
// with retry, resolved banner. No push/PWA in M1 (lands M2).

import { useCallback, useEffect, useRef, useState } from "react";
import {
  listSupportConversationsAction,
  getSupportConversationAction,
  startSupportConversationAction,
  sendSupportMessageAction,
  markSupportReadAction,
} from "@/app/actions/support";

const POLL_MS = 12_000;

interface ConversationRow {
  id: string;
  subject: string | null;
  status: string;
  lastMessageAt: string;
  lastPreview: string | null;
  unreadCount: number;
}

interface ThreadMessage {
  id: string;
  senderKind: string;
  body: string;
  createdAt: string;
  clientMsgId: string | null;
  // Local-only lifecycle for optimistic sends.
  pending?: boolean;
  failed?: boolean;
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  const sameDay = new Date().toDateString() === d.toDateString();
  return sameDay
    ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) +
        " " +
        d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

const STATUS_LABEL: Record<string, string> = {
  open: "Open",
  waiting_tsp: "With our team",
  waiting_customer: "Replied",
  resolved: "Resolved",
};

const card: React.CSSProperties = {
  background: "var(--agent-surface-elevated, #fff)",
  border: "1px solid var(--agent-border-subtle, rgba(45,24,16,0.08))",
  borderRadius: 16,
  boxShadow: "0 1px 2px rgba(45,24,16,0.04)",
};

export function SupportChat({
  initialConversations,
  currentUserId,
}: {
  initialConversations: ConversationRow[];
  currentUserId: string;
}) {
  void currentUserId; // sender identity is server-derived; kept for parity/debug
  const [conversations, setConversations] = useState<ConversationRow[]>(initialConversations);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [threadStatus, setThreadStatus] = useState<string>("open");
  const [threadSubject, setThreadSubject] = useState<string | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [composer, setComposer] = useState("");
  const [starting, setStarting] = useState(initialConversations.length === 0);
  const [newSubject, setNewSubject] = useState("");
  const [startBusy, setStartBusy] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selectedId;

  const refreshList = useCallback(async () => {
    const res = await listSupportConversationsAction();
    if (res.ok) {
      setConversations(
        res.data.map((c) => ({
          id: c.id,
          subject: c.subject,
          status: c.status,
          lastMessageAt: new Date(c.lastMessageAt).toISOString(),
          lastPreview: c.lastPreview,
          unreadCount: c.unreadCount,
        })),
      );
    }
  }, []);

  const refreshThread = useCallback(async (id: string, markAsRead: boolean) => {
    const res = await getSupportConversationAction(id);
    if (!res.ok) {
      setLoadError(res.error);
      return;
    }
    if (!res.data) {
      setLoadError("That conversation isn't available.");
      return;
    }
    setLoadError(null);
    setThreadStatus(res.data.status);
    setThreadSubject(res.data.subject);
    setMessages((prev) => {
      const server: ThreadMessage[] = res.data!.messages.map((m) => ({
        id: m.id,
        senderKind: m.senderKind,
        body: m.body,
        createdAt: new Date(m.createdAt).toISOString(),
        clientMsgId: m.clientMsgId,
      }));
      // Keep local pending/failed sends that the server hasn't confirmed yet.
      const confirmed = new Set(server.map((m) => m.clientMsgId).filter(Boolean));
      const local = prev.filter((m) => (m.pending || m.failed) && m.clientMsgId && !confirmed.has(m.clientMsgId));
      return [...server, ...local];
    });
    if (markAsRead) {
      markSupportReadAction(id).then(() => refreshList()).catch(() => {});
    }
  }, [refreshList]);

  // Poll while mounted: the list always; the open thread too.
  useEffect(() => {
    const t = setInterval(() => {
      refreshList();
      const id = selectedRef.current;
      if (id) refreshThread(id, true);
    }, POLL_MS);
    return () => clearInterval(t);
  }, [refreshList, refreshThread]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  async function openConversation(id: string) {
    setSelectedId(id);
    setStarting(false);
    setMessages([]);
    setLoadingThread(true);
    await refreshThread(id, true);
    setLoadingThread(false);
  }

  async function startNew() {
    const body = composer.trim();
    if (!body || startBusy) return;
    setStartBusy(true);
    setStartError(null);
    const res = await startSupportConversationAction({
      subject: newSubject.trim() || undefined,
      body,
      clientMsgId: crypto.randomUUID(),
    });
    setStartBusy(false);
    if (!res.ok) {
      setStartError(res.error);
      return;
    }
    setComposer("");
    setNewSubject("");
    setStarting(false);
    await refreshList();
    await openConversation(res.data.id);
  }

  async function deliver(clientMsgId: string, body: string) {
    const id = selectedRef.current;
    if (!id) return;
    const res = await sendSupportMessageAction({ conversationId: id, body, clientMsgId });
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
      setThreadStatus("waiting_tsp");
      refreshList();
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
    // Optimistic append; the same clientMsgId makes any retry idempotent.
    setMessages((prev) => [
      ...prev,
      {
        id: `local-${clientMsgId}`,
        senderKind: "customer",
        body,
        createdAt: new Date().toISOString(),
        clientMsgId,
        pending: true,
      },
    ]);
    setComposer("");
    void deliver(clientMsgId, body);
  }

  function retry(message: ThreadMessage) {
    if (!message.clientMsgId) return;
    setMessages((prev) =>
      prev.map((m) => (m.clientMsgId === message.clientMsgId ? { ...m, pending: true, failed: false } : m)),
    );
    void deliver(message.clientMsgId, message.body);
  }

  const showList = conversations.length > 0;
  const selected = conversations.find((c) => c.id === selectedId) ?? null;

  // ── New conversation (also the first-use state) ────────────────────────────
  const newConversationForm = (
    <div style={{ ...card, padding: "22px 24px" }}>
      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 740, color: "var(--agent-text-primary)" }}>
        How can we help?
      </h2>
      <p style={{ margin: "6px 0 16px", fontSize: 13.5, color: "var(--agent-text-muted)" }}>
        Tell us what you need and we&apos;ll come back to you here.
      </p>
      <input
        value={newSubject}
        onChange={(e) => setNewSubject(e.target.value)}
        placeholder="Subject (optional)"
        style={{
          width: "100%", boxSizing: "border-box", marginBottom: 10, padding: "10px 12px",
          fontSize: 14, borderRadius: 10, border: "1px solid var(--agent-border-subtle, rgba(45,24,16,0.12))",
          background: "transparent", color: "var(--agent-text-primary)",
        }}
      />
      <textarea
        value={composer}
        onChange={(e) => setComposer(e.target.value)}
        placeholder="Your message…"
        rows={4}
        style={{
          width: "100%", boxSizing: "border-box", padding: "10px 12px", fontSize: 14, lineHeight: 1.5,
          borderRadius: 10, border: "1px solid var(--agent-border-subtle, rgba(45,24,16,0.12))",
          background: "transparent", color: "var(--agent-text-primary)", resize: "vertical",
        }}
      />
      {startError && (
        <p role="alert" style={{ margin: "10px 0 0", fontSize: 13, color: "#b4231f" }}>{startError}</p>
      )}
      <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
        <button
          type="button"
          onClick={startNew}
          disabled={!composer.trim() || startBusy}
          className="agent-btn agent-btn-sm agent-btn-primary"
        >
          {startBusy ? "Sending…" : "Send message"}
        </button>
        {showList && (
          <button type="button" className="agent-btn agent-btn-sm" onClick={() => { setStarting(false); setStartError(null); }}>
            Cancel
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {showList && (
        <div style={{ ...card, padding: 8 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 12px 6px" }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: "0.02em", color: "var(--agent-text-muted)" }}>
              Your conversations
            </span>
            <button
              type="button"
              className="agent-btn agent-btn-sm"
              onClick={() => { setStarting(true); setSelectedId(null); setStartError(null); }}
            >
              New conversation
            </button>
          </div>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {conversations.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => openConversation(c.id)}
                  style={{
                    display: "flex", width: "100%", alignItems: "center", gap: 10, textAlign: "left",
                    padding: "10px 12px", borderRadius: 10, border: "none", cursor: "pointer",
                    background: c.id === selectedId ? "rgba(45,24,16,0.06)" : "transparent",
                  }}
                >
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: "block", fontSize: 14, fontWeight: c.unreadCount > 0 ? 720 : 600, color: "var(--agent-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {c.subject || c.lastPreview || "Conversation"}
                    </span>
                    <span style={{ display: "block", fontSize: 12.5, color: "var(--agent-text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {STATUS_LABEL[c.status] ?? c.status} · {fmtTime(c.lastMessageAt)}
                      {c.lastPreview ? ` · ${c.lastPreview}` : ""}
                    </span>
                  </span>
                  {c.unreadCount > 0 && (
                    <span
                      aria-label={`${c.unreadCount} unread`}
                      style={{
                        flexShrink: 0, minWidth: 20, height: 20, borderRadius: 999, padding: "0 6px",
                        display: "inline-flex", alignItems: "center", justifyContent: "center",
                        fontSize: 11.5, fontWeight: 700, color: "#fff", background: "var(--agent-coral-deep, #C2410C)",
                      }}
                    >
                      {c.unreadCount}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {starting && newConversationForm}

      {!starting && selectedId && (
        <div style={{ ...card, display: "flex", flexDirection: "column", minHeight: 320 }}>
          <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--agent-border-subtle, rgba(45,24,16,0.08))" }}>
            <div style={{ fontSize: 15, fontWeight: 720, color: "var(--agent-text-primary)" }}>
              {threadSubject || selected?.subject || "Conversation"}
            </div>
            <div style={{ fontSize: 12.5, color: "var(--agent-text-muted)" }}>
              {STATUS_LABEL[threadStatus] ?? threadStatus}
            </div>
          </div>

          <div style={{ flex: 1, overflowY: "auto", maxHeight: 420, padding: "16px 18px", display: "flex", flexDirection: "column", gap: 10 }}>
            {loadingThread && (
              <p style={{ fontSize: 13.5, color: "var(--agent-text-muted)" }}>Loading conversation…</p>
            )}
            {loadError && !loadingThread && (
              <p role="alert" style={{ fontSize: 13.5, color: "#b4231f" }}>{loadError}</p>
            )}
            {!loadingThread && !loadError && messages.length === 0 && (
              <p style={{ fontSize: 13.5, color: "var(--agent-text-muted)" }}>No messages yet.</p>
            )}
            {messages.map((m) => {
              const mine = m.senderKind === "customer";
              return (
                <div key={m.id} style={{ display: "flex", justifyContent: mine ? "flex-end" : "flex-start" }}>
                  <div
                    style={{
                      maxWidth: "78%", padding: "9px 13px", borderRadius: 14, fontSize: 14, lineHeight: 1.5,
                      whiteSpace: "pre-wrap", overflowWrap: "anywhere",
                      background: mine ? "var(--agent-coral-deep, #C2410C)" : "rgba(45,24,16,0.05)",
                      color: mine ? "#fff" : "var(--agent-text-primary)",
                      opacity: m.pending ? 0.65 : 1,
                    }}
                  >
                    {m.body}
                    <div style={{ marginTop: 4, fontSize: 11, opacity: 0.75 }}>
                      {m.pending ? "Sending…" : m.failed ? "" : fmtTime(m.createdAt)}
                    </div>
                    {m.failed && (
                      <div style={{ marginTop: 4, fontSize: 12 }}>
                        Didn&apos;t send.{" "}
                        <button
                          type="button"
                          onClick={() => retry(m)}
                          style={{ background: "none", border: "none", padding: 0, cursor: "pointer", textDecoration: "underline", color: "inherit", fontSize: 12, fontWeight: 700 }}
                        >
                          Retry
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          {threadStatus === "resolved" && (
            <p style={{ margin: 0, padding: "8px 18px", fontSize: 12.5, color: "var(--agent-text-muted)", borderTop: "1px solid var(--agent-border-subtle, rgba(45,24,16,0.08))" }}>
              This conversation is resolved — replying will reopen it.
            </p>
          )}

          <div style={{ display: "flex", gap: 10, padding: "12px 18px", borderTop: "1px solid var(--agent-border-subtle, rgba(45,24,16,0.08))" }}>
            <textarea
              value={composer}
              onChange={(e) => setComposer(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              placeholder="Write a reply…"
              rows={2}
              style={{
                flex: 1, padding: "9px 12px", fontSize: 14, lineHeight: 1.5, borderRadius: 10,
                border: "1px solid var(--agent-border-subtle, rgba(45,24,16,0.12))",
                background: "transparent", color: "var(--agent-text-primary)", resize: "vertical",
              }}
            />
            <button
              type="button"
              onClick={send}
              disabled={!composer.trim()}
              className="agent-btn agent-btn-sm agent-btn-primary"
              style={{ alignSelf: "flex-end" }}
            >
              Send
            </button>
          </div>
        </div>
      )}

      {!starting && !selectedId && showList && (
        <p style={{ fontSize: 13.5, color: "var(--agent-text-muted)", padding: "4px 2px" }}>
          Pick a conversation above, or start a new one.
        </p>
      )}
    </div>
  );
}
