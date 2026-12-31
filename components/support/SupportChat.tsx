"use client";

// Customer-side support messenger (Business OS Batch 4C M1; M4 additions).
// Conversation list + thread + composer in the agent app's plain styling.
// Polls every 12s while mounted (house AutoRefresh cadence); sends are
// optimistic with a stable clientMsgId so a retry can never double-send.
// States: first-use ("How can we help?"), loading, empty thread, send error
// with retry, resolved banner.
//
// M4: a kind picker on the new-conversation form (question / problem /
// suggestion — a chip, never a separate queue), file attachments via the
// direct-upload pipeline (honest failure states; images render inline, other
// files as download rows through the membership-checked attachment route),
// an honest out-of-hours line (no SLA promises), and resolved threads grouped
// under "Previous conversations".

import {handoffKey} from "@/lib/help/topics";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  listSupportConversationsAction,
  getSupportConversationAction,
  startSupportConversationAction,
  sendSupportMessageAction,
  markSupportReadAction,
} from "@/app/actions/support";
import { uploadSupportAttachment } from "@/lib/upload/support-attachment-client";
import {
  isImageAttachment,
  MAX_SUPPORT_ATTACHMENTS,
  type SupportAttachmentInput,
} from "@/lib/services/support/attachment-rules";
import {
  isWithinSupportHours,
  OUT_OF_HOURS_MESSAGE,
} from "@/lib/services/support/office-hours";

const POLL_MS = 12_000;

interface ConversationRow {
  id: string;
  subject: string | null;
  kind: string;
  status: string;
  lastMessageAt: string;
  lastPreview: string | null;
  unreadCount: number;
}

interface MessageAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

interface ThreadMessage {
  id: string;
  senderKind: string;
  body: string;
  createdAt: string;
  clientMsgId: string | null;
  attachments: MessageAttachment[];
  // Local-only lifecycle for optimistic sends.
  pending?: boolean;
  failed?: boolean;
  /** The storage rows to send with a retry (local optimistic sends only). */
  localAttachments?: SupportAttachmentInput[];
}

/** One file in the composer: uploading → ready, or failed with an honest
 *  reason. Failed items block the send until removed — nothing is ever
 *  silently dropped. */
interface PendingAttachment {
  key: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: "uploading" | "ready" | "failed";
  error?: string;
  attachment?: SupportAttachmentInput;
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

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const STATUS_LABEL: Record<string, string> = {
  open: "Open",
  waiting_tsp: "With our team",
  waiting_customer: "Replied",
  resolved: "Resolved",
};

// Customer-facing kind labels — plain words, no technical enums (voice rules).
const KIND_LABEL: Record<string, string> = {
  question: "Question",
  bug: "Problem",
  suggestion: "Suggestion",
};

const KIND_OPTIONS: Array<{ value: "question" | "bug" | "suggestion"; label: string; hint: string }> = [
  { value: "question", label: "Question", hint: "Ask us anything" },
  { value: "bug", label: "Something's broken", hint: "Tell us what went wrong" },
  { value: "suggestion", label: "Suggest an improvement", hint: "Share your idea" },
];

const KIND_PLACEHOLDER: Record<string, string> = {
  question: "Your message…",
  bug: "What were you trying to do, what happened, and what did you expect instead?",
  suggestion: "What's the idea, and what would it make easier?",
};

const card: React.CSSProperties = {
  background: "var(--agent-surface-elevated, #fff)",
  border: "1px solid var(--agent-border-subtle, rgba(45,24,16,0.08))",
  borderRadius: 16,
  boxShadow: "0 1px 2px rgba(45,24,16,0.04)",
};

function KindChip({ kind }: { kind: string }) {
  const label = KIND_LABEL[kind];
  if (!label) return null;
  return (
    <span
      style={{
        display: "inline-flex", alignItems: "center", padding: "1px 8px", borderRadius: 999,
        fontSize: 11, fontWeight: 650, letterSpacing: "0.01em",
        border: "1px solid var(--agent-border-subtle, rgba(45,24,16,0.14))",
        color: "var(--agent-text-muted)",
      }}
    >
      {label}
    </span>
  );
}

/** The composer's attachment chips: uploading / ready / failed-with-reason. */
function AttachmentChips({
  items,
  onRemove,
}: {
  items: PendingAttachment[];
  onRemove: (key: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
      {items.map((a) => (
        <div
          key={a.key}
          style={{
            display: "flex", alignItems: "center", gap: 8, padding: "6px 10px", borderRadius: 10,
            border: `1px solid ${a.status === "failed" ? "rgba(180,35,31,0.45)" : "var(--agent-border-subtle, rgba(45,24,16,0.12))"}`,
            fontSize: 12.5, color: "var(--agent-text-primary)",
          }}
        >
          <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {a.fileName} <span style={{ color: "var(--agent-text-muted)" }}>· {fmtSize(a.sizeBytes)}</span>
          </span>
          {a.status === "uploading" && (
            <span style={{ color: "var(--agent-text-muted)", flexShrink: 0 }}>Uploading…</span>
          )}
          {a.status === "failed" && (
            <span role="alert" style={{ color: "#b4231f", flexShrink: 0, maxWidth: 260, textAlign: "right" }}>
              {a.error ?? "We couldn't upload that file. Please try again."}
            </span>
          )}
          <button
            type="button"
            onClick={() => onRemove(a.key)}
            aria-label={`Remove ${a.fileName}`}
            style={{
              flexShrink: 0, border: "none", background: "none", cursor: "pointer", padding: "2px 4px",
              color: "var(--agent-text-muted)", fontSize: 12.5, fontWeight: 650, textDecoration: "underline",
            }}
          >
            Remove
          </button>
        </div>
      ))}
    </div>
  );
}

/** A sent message's attachments: images inline (constrained), other files as
 *  download rows. Both go through the membership-checked attachment route —
 *  never a public or stored URL. */
function MessageAttachments({ attachments, mine }: { attachments: MessageAttachment[]; mine: boolean }) {
  if (attachments.length === 0) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
      {attachments.map((a) =>
        a.id.startsWith("local-") ? (
          <span key={a.id} style={{ fontSize: 12, opacity: 0.8 }}>
            {a.fileName} · {fmtSize(a.sizeBytes)}
          </span>
        ) : isImageAttachment(a.mimeType) ? (
          <a key={a.id} href={`/api/support/attachments/${a.id}`} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/support/attachments/${a.id}`}
              alt={a.fileName}
              style={{ display: "block", maxWidth: "100%", maxHeight: 240, borderRadius: 10 }}
            />
          </a>
        ) : (
          <a
            key={a.id}
            href={`/api/support/attachments/${a.id}`}
            target="_blank"
            rel="noreferrer"
            style={{
              display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, fontWeight: 650,
              color: mine ? "#fff" : "var(--agent-text-primary)", textDecoration: "underline",
            }}
          >
            {a.fileName} · {fmtSize(a.sizeBytes)}
          </a>
        ),
      )}
    </div>
  );
}

export function SupportChat({
  initialConversations,
  currentUserId,
}: {
  initialConversations: ConversationRow[];
  currentUserId: string;
}) {
  const fromHelp=useRef<string|null>(null);
  useEffect(()=>{
    try{
      const token=sessionStorage.getItem(handoffKey);
      sessionStorage.removeItem(handoffKey);
      if(token)fromHelp.current=token;
    }catch{ /* Storage is optional. */ }
  },[]);
  void currentUserId; // sender identity is server-derived; kept for parity/debug
  const [conversations, setConversations] = useState<ConversationRow[]>(initialConversations);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [threadStatus, setThreadStatus] = useState<string>("open");
  const [threadSubject, setThreadSubject] = useState<string | null>(null);
  const [threadKind, setThreadKind] = useState<string>("question");
  const [loadingThread, setLoadingThread] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [composer, setComposer] = useState("");
  const [starting, setStarting] = useState(initialConversations.length === 0);
  const [newSubject, setNewSubject] = useState("");
  const [newKind, setNewKind] = useState<"question" | "bug" | "suggestion">("question");
  const [startBusy, setStartBusy] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  // M4: files picked into the composer (new form OR reply box — the composer
  // is shared, so the pending set is too; it clears on context switches).
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  // M4: honest out-of-hours line. Computed after mount (client clock) so SSR
  // and hydration can never disagree across the 09:00/17:30 boundary.
  const [awayNow, setAwayNow] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selectedId;

  useEffect(() => {
    setAwayNow(!isWithinSupportHours());
  }, []);

  const refreshList = useCallback(async () => {
    const res = await listSupportConversationsAction();
    if (res.ok) {
      setConversations(
        res.data.map((c) => ({
          id: c.id,
          subject: c.subject,
          kind: c.kind,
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
    if (selectedRef.current !== id) return;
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
    setThreadKind(res.data.kind);
    setMessages((prev) => {
      const server: ThreadMessage[] = res.data!.messages.map((m) => ({
        id: m.id,
        senderKind: m.senderKind,
        body: m.body,
        createdAt: new Date(m.createdAt).toISOString(),
        clientMsgId: m.clientMsgId,
        attachments: m.attachments.map((a) => ({
          id: a.id,
          fileName: a.fileName,
          mimeType: a.mimeType,
          sizeBytes: a.sizeBytes,
        })),
      }));
      // Keep local pending/failed sends that the server hasn't confirmed yet.
      const confirmed = new Set(server.map((m) => m.clientMsgId).filter(Boolean));
      const local = prev.filter((m) => (m.pending || m.failed) && m.clientMsgId && !confirmed.has(m.clientMsgId));
      return [...server, ...local];
    });
    const latest = res.data.messages.at(-1);
    if (markAsRead && latest) {
      markSupportReadAction(id, latest.id).then(() => refreshList()).catch(() => {});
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
    selectedRef.current = id;
    setSelectedId(id);
    setStarting(false);
    setMessages([]);
    setPendingAttachments([]);
    setLoadingThread(true);
    await refreshThread(id, true);
    setLoadingThread(false);
  }

  // ── Attachments (M4) ────────────────────────────────────────────────────────

  function pickFiles() {
    fileInputRef.current?.click();
  }

  function handleFilesChosen(files: FileList | null) {
    if (!files) return;
    const chosen = Array.from(files);
    for (const file of chosen) {
      if (pendingAttachments.length >= MAX_SUPPORT_ATTACHMENTS) break;
      const key = crypto.randomUUID();
      const mimeType = file.type || "application/octet-stream";
      setPendingAttachments((prev) =>
        prev.length >= MAX_SUPPORT_ATTACHMENTS
          ? prev
          : [...prev, { key, fileName: file.name, mimeType, sizeBytes: file.size, status: "uploading" }],
      );
      void uploadSupportAttachment(file).then((result) => {
        setPendingAttachments((prev) =>
          prev.map((p) =>
            p.key === key
              ? result.ok
                ? { ...p, status: "ready", attachment: result.attachment }
                : { ...p, status: "failed", error: result.error }
              : p,
          ),
        );
      });
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function removeAttachment(key: string) {
    setPendingAttachments((prev) => prev.filter((p) => p.key !== key));
  }

  const uploadsInFlight = pendingAttachments.some((p) => p.status === "uploading");
  const uploadsFailed = pendingAttachments.some((p) => p.status === "failed");
  const readyAttachments = pendingAttachments
    .filter((p) => p.status === "ready" && p.attachment)
    .map((p) => p.attachment!) as SupportAttachmentInput[];
  const composerBlocked = uploadsInFlight || uploadsFailed;
  const canSendNow = (composer.trim().length > 0 || readyAttachments.length > 0) && !composerBlocked;

  const attachControl = (
    <>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="application/pdf,image/jpeg,image/png,.doc,.docx"
        className="sr-only"
        onChange={(e) => handleFilesChosen(e.target.files)}
      />
      <button
        type="button"
        onClick={pickFiles}
        disabled={pendingAttachments.length >= MAX_SUPPORT_ATTACHMENTS}
        className="agent-btn agent-btn-sm"
        aria-label="Attach a file"
      >
        Attach
      </button>
    </>
  );

  // ── Start / send ────────────────────────────────────────────────────────────

  async function startNew() {
    const body = composer.trim();
    if ((!body && readyAttachments.length === 0) || startBusy || composerBlocked) return;
    setStartBusy(true);
    setStartError(null);
    const res = await startSupportConversationAction({
      helpReferral:fromHelp.current,
      subject: newSubject.trim() || undefined,
      body,
      clientMsgId: crypto.randomUUID(),
      kind: newKind,
      attachments: readyAttachments,
    });
    setStartBusy(false);
    if (!res.ok) {
      setStartError(res.error);
      return;
    }
    setComposer("");
    fromHelp.current=null;
    setNewSubject("");
    setNewKind("question");
    setPendingAttachments([]);
    setStarting(false);
    await refreshList();
    await openConversation(res.data.id);
  }

  async function deliver(clientMsgId: string, body: string, attachments: SupportAttachmentInput[]) {
    const id = selectedRef.current;
    if (!id) return;
    const res = await sendSupportMessageAction({ conversationId: id, body, clientMsgId, attachments });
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
                attachments: res.data.attachments.map((a) => ({
                  id: a.id,
                  fileName: a.fileName,
                  mimeType: a.mimeType,
                  sizeBytes: a.sizeBytes,
                })),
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
    if (!selectedId || !canSendNow) return;
    const attachments = readyAttachments;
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
        attachments: attachments.map((a, i) => ({
          id: `local-att-${clientMsgId}-${i}`,
          fileName: a.fileName,
          mimeType: a.mimeType,
          sizeBytes: a.sizeBytes,
        })),
        localAttachments: attachments,
      },
    ]);
    setComposer("");
    setPendingAttachments([]);
    void deliver(clientMsgId, body, attachments);
  }

  function retry(message: ThreadMessage) {
    if (!message.clientMsgId) return;
    setMessages((prev) =>
      prev.map((m) => (m.clientMsgId === message.clientMsgId ? { ...m, pending: true, failed: false } : m)),
    );
    void deliver(message.clientMsgId, message.body, message.localAttachments ?? []);
  }

  const showList = conversations.length > 0;
  const selected = conversations.find((c) => c.id === selectedId) ?? null;
  // M4 history: live threads first, resolved ones under their own label.
  const activeConversations = conversations.filter((c) => c.status !== "resolved");
  const previousConversations = conversations.filter((c) => c.status === "resolved");

  const awayLine = awayNow ? (
    <p style={{ margin: "10px 0 0", fontSize: 12.5, color: "var(--agent-text-muted)" }}>
      {OUT_OF_HOURS_MESSAGE}
    </p>
  ) : null;

  function conversationButton(c: ConversationRow) {
    return (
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
          <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <span style={{ flex: "0 1 auto", minWidth: 0, fontSize: 14, fontWeight: c.unreadCount > 0 ? 720 : 600, color: "var(--agent-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {c.subject || c.lastPreview || "Conversation"}
            </span>
            <KindChip kind={c.kind} />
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
    );
  }

  // ── New conversation (also the first-use state) ────────────────────────────
  const newConversationForm = (
    <div style={{ ...card, padding: "22px 24px" }}>
      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 740, color: "var(--agent-text-primary)" }}>
        How can we help?
      </h2>
      <p style={{ margin: "6px 0 16px", fontSize: 13.5, color: "var(--agent-text-muted)" }}>
        Tell us what you need and we&apos;ll come back to you here.
      </p>
      {/* M4: kind picker — classification, not a channel choice. */}
      <div role="group" aria-label="What is this about?" style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
        {KIND_OPTIONS.map((opt) => {
          const active = newKind === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => setNewKind(opt.value)}
              aria-pressed={active}
              style={{
                display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2,
                padding: "8px 12px", borderRadius: 10, cursor: "pointer", textAlign: "left",
                border: active
                  ? "1px solid var(--agent-coral-deep, #C2410C)"
                  : "1px solid var(--agent-border-subtle, rgba(45,24,16,0.14))",
                background: "transparent",
              }}
            >
              <span style={{ fontSize: 13, fontWeight: 680, color: "var(--agent-text-primary)" }}>{opt.label}</span>
              <span style={{ fontSize: 11.5, color: "var(--agent-text-muted)" }}>{opt.hint}</span>
            </button>
          );
        })}
      </div>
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
        placeholder={KIND_PLACEHOLDER[newKind]}
        rows={4}
        style={{
          width: "100%", boxSizing: "border-box", padding: "10px 12px", fontSize: 14, lineHeight: 1.5,
          borderRadius: 10, border: "1px solid var(--agent-border-subtle, rgba(45,24,16,0.12))",
          background: "transparent", color: "var(--agent-text-primary)", resize: "vertical",
        }}
      />
      <AttachmentChips items={pendingAttachments} onRemove={removeAttachment} />
      {startError && (
        <p role="alert" style={{ margin: "10px 0 0", fontSize: 13, color: "#b4231f" }}>{startError}</p>
      )}
      {awayLine}
      <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
        <button
          type="button"
          onClick={startNew}
          disabled={!canSendNow || startBusy}
          className="agent-btn agent-btn-sm agent-btn-primary"
        >
          {startBusy ? "Sending…" : "Send message"}
        </button>
        {attachControl}
        {showList && (
          <button type="button" className="agent-btn agent-btn-sm" onClick={() => { setStarting(false); setStartError(null); setPendingAttachments([]); }}>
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
              onClick={() => { setStarting(true); setSelectedId(null); setStartError(null); setPendingAttachments([]); }}
            >
              New conversation
            </button>
          </div>
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {activeConversations.map((c) => (
              <li key={c.id}>{conversationButton(c)}</li>
            ))}
          </ul>
          {previousConversations.length > 0 && (
            <>
              <div style={{ padding: "10px 12px 4px", fontSize: 12, fontWeight: 700, letterSpacing: "0.02em", color: "var(--agent-text-muted)" }}>
                Previous conversations
              </div>
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {previousConversations.map((c) => (
                  <li key={c.id}>{conversationButton(c)}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {starting && newConversationForm}

      {!starting && selectedId && (
        <div style={{ ...card, display: "flex", flexDirection: "column", minHeight: 320 }}>
          <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--agent-border-subtle, rgba(45,24,16,0.08))" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 15, fontWeight: 720, color: "var(--agent-text-primary)" }}>
                {threadSubject || selected?.subject || "Conversation"}
              </span>
              <KindChip kind={threadKind} />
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
                    <MessageAttachments attachments={m.attachments} mine={mine} />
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

          <div style={{ padding: "12px 18px", borderTop: "1px solid var(--agent-border-subtle, rgba(45,24,16,0.08))" }}>
            {awayNow && (
              <p style={{ margin: "0 0 8px", fontSize: 12.5, color: "var(--agent-text-muted)" }}>
                {OUT_OF_HOURS_MESSAGE}
              </p>
            )}
            <div style={{ display: "flex", gap: 10 }}>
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
              <div style={{ display: "flex", flexDirection: "column", gap: 6, alignSelf: "flex-end" }}>
                {attachControl}
                <button
                  type="button"
                  onClick={send}
                  disabled={!canSendNow}
                  className="agent-btn agent-btn-sm agent-btn-primary"
                >
                  Send
                </button>
              </div>
            </div>
            <AttachmentChips items={pendingAttachments} onRemove={removeAttachment} />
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
