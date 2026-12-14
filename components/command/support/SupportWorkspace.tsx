"use client";

// Support workspace (Business OS Batch 4C M1; M4 additions) — CC dark
// utilitarian. Desktop: 3-pane (inbox · conversation · context) per doc 07 §5.
// Mobile (<md): single-pane stack inbox → conversation with a back button,
// sticky composer with safe-area padding and 44px touch targets. Polls every
// 12s. Still ONE messenger, never a ticket platform: M4 adds a kind chip +
// admin reclassification, an inbox kind FILTER (not a new nav section),
// attachments on replies, and a context panel with the org's feedback,
// linked incidents (ids only — Monitoring keeps ownership) and recent
// conversations.

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  listSupportInboxAction,
  getSupportConversationAdminAction,
  sendSupportReplyAction,
  resolveSupportConversationAction,
  reopenSupportConversationAction,
  regenerateSupportDraftAction,
  setSupportKindAction,
  linkSupportFeedbackAction,
  unlinkSupportFeedbackAction,
  linkSupportExceptionAction,
  unlinkSupportExceptionAction,
  getSupportLinkableExceptionsAction,
  type AdminSupportInboxRow,
  type AdminSupportDraftView,
  type AdminSupportFeedbackRow,
  type AdminSupportHistoryRow,
} from "@/app/actions/support-admin";
import { PushSettings } from "@/components/command/support/PushSettings";
import { DraftSuggestion } from "@/components/command/support/DraftSuggestion";
import { uploadSupportAttachment } from "@/lib/upload/support-attachment-client";
import {
  isImageAttachment,
  MAX_SUPPORT_ATTACHMENTS,
  type SupportAttachmentInput,
} from "@/lib/services/support/attachment-rules";

const POLL_MS = 12_000;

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
  pending?: boolean;
  failed?: boolean;
  localAttachments?: SupportAttachmentInput[];
}

interface PendingAttachment {
  key: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: "uploading" | "ready" | "failed";
  error?: string;
  attachment?: SupportAttachmentInput;
}

interface LinkableException {
  id: string;
  title: string;
  severity: string;
  source: string;
}

const STATUS_META: Record<string, { label: string; cls: string }> = {
  open: { label: "Open", cls: "text-neutral-300 border-neutral-700" },
  waiting_tsp: { label: "Waiting on us", cls: "text-amber-400 border-amber-900/60" },
  waiting_customer: { label: "Waiting on customer", cls: "text-sky-400 border-sky-900/60" },
  resolved: { label: "Resolved", cls: "text-emerald-400 border-emerald-900/60" },
};

const KIND_META: Record<string, { label: string; cls: string }> = {
  question: { label: "Question", cls: "text-neutral-400 border-neutral-700" },
  bug: { label: "Bug", cls: "text-rose-400 border-rose-900/60" },
  suggestion: { label: "Suggestion", cls: "text-violet-400 border-violet-900/60" },
};

type KindFilter = "all" | "question" | "bug" | "suggestion";

const KIND_FILTERS: Array<{ value: KindFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "question", label: "Questions" },
  { value: "bug", label: "Bugs" },
  { value: "suggestion", label: "Suggestions" },
];

function fmt(iso: string): string {
  const d = new Date(iso);
  const sameDay = new Date().toDateString() === d.toDateString();
  return sameDay
    ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function StatusPill({ status }: { status: string }) {
  const meta = STATUS_META[status] ?? { label: status, cls: "text-neutral-400 border-neutral-700" };
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.cls}`}>
      {meta.label}
    </span>
  );
}

function KindPill({ kind }: { kind: string }) {
  const meta = KIND_META[kind];
  if (!meta) return null;
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.cls}`}>
      {meta.label}
    </span>
  );
}

/** Reply-composer attachment chips (uploading / ready / failed + remove). */
function AttachmentChips({
  items,
  onRemove,
}: {
  items: PendingAttachment[];
  onRemove: (key: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="px-3 pb-2 space-y-1.5 bg-neutral-900">
      {items.map((a) => (
        <div
          key={a.key}
          className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
            a.status === "failed" ? "border-red-900/60" : "border-neutral-800"
          }`}
        >
          <span className="flex-1 min-w-0 truncate text-neutral-300">
            {a.fileName} <span className="text-neutral-600">· {fmtSize(a.sizeBytes)}</span>
          </span>
          {a.status === "uploading" && <span className="text-neutral-500 flex-shrink-0">Uploading…</span>}
          {a.status === "failed" && (
            <span role="alert" className="text-red-400 flex-shrink-0 max-w-[260px] text-right">
              {a.error ?? "We couldn't upload that file. Please try again."}
            </span>
          )}
          <button
            type="button"
            onClick={() => onRemove(a.key)}
            aria-label={`Remove ${a.fileName}`}
            className="flex-shrink-0 text-neutral-400 underline hover:text-neutral-200"
          >
            Remove
          </button>
        </div>
      ))}
    </div>
  );
}

function MessageAttachments({ attachments }: { attachments: MessageAttachment[] }) {
  if (attachments.length === 0) return null;
  return (
    <div className="mt-1.5 space-y-1.5">
      {attachments.map((a) =>
        a.id.startsWith("local-") ? (
          <span key={a.id} className="block text-[11px] opacity-80">
            {a.fileName} · {fmtSize(a.sizeBytes)}
          </span>
        ) : isImageAttachment(a.mimeType) ? (
          <a key={a.id} href={`/api/support/attachments/${a.id}`} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/support/attachments/${a.id}`}
              alt={a.fileName}
              className="block max-w-full max-h-60 rounded-lg"
            />
          </a>
        ) : (
          <a
            key={a.id}
            href={`/api/support/attachments/${a.id}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium underline"
          >
            {a.fileName} · {fmtSize(a.sizeBytes)}
          </a>
        ),
      )}
    </div>
  );
}

export function SupportWorkspace({ initialInbox }: { initialInbox: AdminSupportInboxRow[] }) {
  const [inbox, setInbox] = useState<AdminSupportInboxRow[]>(initialInbox);
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [threadStatus, setThreadStatus] = useState<string>("open");
  const [threadKind, setThreadKind] = useState<string>("question");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [composer, setComposer] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  // M3: the AI-prepared reply for the open conversation (never auto-sent).
  const [draft, setDraft] = useState<AdminSupportDraftView | null>(null);
  const [draftBusy, setDraftBusy] = useState(false);
  // M4: reply attachments + context-panel data.
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);
  const [orgFeedback, setOrgFeedback] = useState<AdminSupportFeedbackRow[]>([]);
  const [orgHistory, setOrgHistory] = useState<AdminSupportHistoryRow[]>([]);
  const [linkedFeedbackIds, setLinkedFeedbackIds] = useState<string[]>([]);
  const [linkedExceptionIds, setLinkedExceptionIds] = useState<string[]>([]);
  const [linkableExceptions, setLinkableExceptions] = useState<LinkableException[] | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selectedId;

  const selected = inbox.find((r) => r.id === selectedId) ?? null;
  const visibleInbox = kindFilter === "all" ? inbox : inbox.filter((r) => r.kind === kindFilter);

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
    setThreadKind(res.data.kind);
    // M3: each fetch/poll carries the prepared-draft state — the server
    // prepares when due, so by the time a thread opens the draft is usually
    // already waiting.
    setDraft(res.data.draft ?? null);
    // M4 context: the org's feedback, history and link state ride the fetch.
    setOrgFeedback(res.data.orgFeedback ?? []);
    setOrgHistory(res.data.orgHistory ?? []);
    setLinkedFeedbackIds(res.data.linkedFeedbackIds ?? []);
    setLinkedExceptionIds(res.data.linkedExceptionIds ?? []);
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
    setDraft(null);
    setPendingAttachments([]);
    setOrgFeedback([]);
    setOrgHistory([]);
    setLinkedFeedbackIds([]);
    setLinkedExceptionIds([]);
    setLoading(true);
    await refreshThread(id);
    setLoading(false);
    refreshInbox(); // opening marks read server-side; clear the unread badge
    // M4: current open exceptions for the link picker — once per open, never
    // on the poll (it reads live sources). Degrades to the linked-ids view.
    getSupportLinkableExceptionsAction()
      .then((res) => setLinkableExceptions(res.ok ? res.data : []))
      .catch(() => setLinkableExceptions([]));
  }

  // M3: manual regeneration — explicitly rebuilds even a fresh ready draft.
  async function regenerateDraft() {
    const id = selectedRef.current;
    if (!id || draftBusy) return;
    setDraftBusy(true);
    setDraft((d) =>
      d
        ? { ...d, status: "preparing" }
        : { status: "preparing", body: "", basedOnMessageId: null, preparedAt: null, error: null },
    );
    const res = await regenerateSupportDraftAction(id);
    setDraftBusy(false);
    if (res.ok) setDraft(res.data);
    else setDraft({ status: "failed", body: "", basedOnMessageId: null, preparedAt: null, error: res.error });
  }

  // ── Attachments (M4) ────────────────────────────────────────────────────────

  function handleFilesChosen(files: FileList | null) {
    if (!files) return;
    for (const file of Array.from(files)) {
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

  const uploadsInFlight = pendingAttachments.some((p) => p.status === "uploading");
  const uploadsFailed = pendingAttachments.some((p) => p.status === "failed");
  const readyAttachments = pendingAttachments
    .filter((p) => p.status === "ready" && p.attachment)
    .map((p) => p.attachment!) as SupportAttachmentInput[];
  const canSendNow =
    (composer.trim().length > 0 || readyAttachments.length > 0) && !uploadsInFlight && !uploadsFailed;

  async function deliver(clientMsgId: string, body: string, attachments: SupportAttachmentInput[]) {
    const id = selectedRef.current;
    if (!id) return;
    const res = await sendSupportReplyAction({ conversationId: id, body, clientMsgId, attachments });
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
    if (!selectedId || !canSendNow) return;
    const attachments = readyAttachments;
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

  // ── M4: classification + linking ────────────────────────────────────────────

  async function changeKind(kind: string) {
    const id = selectedRef.current;
    if (!id || kind === threadKind) return;
    const previous = threadKind;
    setThreadKind(kind);
    const res = await setSupportKindAction(id, kind);
    if (!res.ok) {
      setThreadKind(previous);
      setError(res.error);
    } else {
      refreshInbox();
    }
  }

  async function toggleFeedbackLink(feedbackId: string, linked: boolean) {
    const id = selectedRef.current;
    if (!id || linkBusy) return;
    setLinkBusy(true);
    const res = linked
      ? await unlinkSupportFeedbackAction(id, feedbackId)
      : await linkSupportFeedbackAction(id, feedbackId);
    setLinkBusy(false);
    if (!res.ok) setError(res.error);
    await refreshThread(id);
  }

  async function toggleExceptionLink(exceptionId: string, linked: boolean) {
    const id = selectedRef.current;
    if (!id || linkBusy) return;
    setLinkBusy(true);
    const res = linked
      ? await unlinkSupportExceptionAction(id, exceptionId)
      : await linkSupportExceptionAction(id, exceptionId);
    setLinkBusy(false);
    if (!res.ok) setError(res.error);
    await refreshThread(id);
  }

  // ── Panes ───────────────────────────────────────────────────────────────────

  const inboxPane = (
    <div className="flex flex-col border border-neutral-800 rounded-xl bg-neutral-900 overflow-hidden md:w-80 md:flex-shrink-0 min-h-0">
      <div className="px-4 py-3 border-b border-neutral-800">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-neutral-400">Inbox</span>
          <span className="text-[10px] text-neutral-600 tabular-nums">auto-refresh 12s</span>
        </div>
        {/* M4: a lightweight kind filter — a view over the one inbox, never a
            new workspace or nav section. */}
        <div className="mt-2 flex gap-1.5 flex-wrap" role="group" aria-label="Filter by kind">
          {KIND_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setKindFilter(f.value)}
              aria-pressed={kindFilter === f.value}
              className={`px-2 py-1 rounded-full border text-[11px] min-h-[28px] transition-colors ${
                kindFilter === f.value
                  ? "border-neutral-500 text-neutral-100 bg-neutral-800"
                  : "border-neutral-800 text-neutral-500 hover:text-neutral-300"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      {visibleInbox.length === 0 ? (
        <div className="p-5">
          {inbox.length === 0 ? (
            <>
              <p className="text-sm text-neutral-400">No conversations yet.</p>
              <p className="text-xs text-neutral-600 mt-1">
                When a customer messages from the agent app&rsquo;s &ldquo;Message us&rdquo;, it lands here.
              </p>
            </>
          ) : (
            <p className="text-sm text-neutral-400">Nothing with this kind.</p>
          )}
        </div>
      ) : (
        <ul className="overflow-y-auto divide-y divide-neutral-800/70">
          {visibleInbox.map((row) => (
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
                <div className="mt-1.5 flex items-center gap-1.5">
                  <StatusPill status={row.status} />
                  <KindPill kind={row.kind} />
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
        <KindPill kind={threadKind} />
        {/* M4: admin reclassification — a select, not a workflow. */}
        <select
          value={threadKind}
          onChange={(e) => changeKind(e.target.value)}
          aria-label="Change kind"
          className="bg-neutral-950 border border-neutral-800 rounded-lg text-xs text-neutral-300 px-2 py-1.5 min-h-[32px] focus:outline-none focus:border-neutral-600"
        >
          <option value="question">Question</option>
          <option value="bug">Bug</option>
          <option value="suggestion">Suggestion</option>
        </select>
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
          // M4: incident link/unlink bookkeeping — a centred system note
          // (TSP-side only; the service filters these from customer reads).
          if (m.senderKind === "system") {
            return (
              <div key={m.id} className="flex justify-center">
                <span className="text-[11px] text-neutral-600 border border-neutral-800 rounded-full px-2.5 py-0.5">
                  {m.body} · {fmt(m.createdAt)}
                </span>
              </div>
            );
          }
          const mine = m.senderKind === "tsp";
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] rounded-xl px-3 py-2 text-sm whitespace-pre-wrap break-words ${
                  mine ? "bg-sky-900/50 text-sky-100" : "bg-neutral-800 text-neutral-200"
                } ${m.pending ? "opacity-60" : ""}`}
              >
                {m.body}
                <MessageAttachments attachments={m.attachments} />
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
                          void deliver(m.clientMsgId, m.body, m.localAttachments ?? []);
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

      {/* M3: suggested reply — review/edit only, sending stays manual. Only
          relevant while the ball is in our court; hidden once resolved or
          waiting on the customer. */}
      {draft && (threadStatus === "open" || threadStatus === "waiting_tsp") && (
        <DraftSuggestion
          draft={draft}
          busy={draftBusy}
          onUseDraft={(body) => setComposer(body)}
          onRegenerate={regenerateDraft}
        />
      )}

      <AttachmentChips
        items={pendingAttachments}
        onRemove={(key) => setPendingAttachments((prev) => prev.filter((p) => p.key !== key))}
      />
      <div
        className="border-t border-neutral-800 p-3 flex gap-2 items-end sticky bottom-0 bg-neutral-900"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      >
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
          onClick={() => fileInputRef.current?.click()}
          disabled={pendingAttachments.length >= MAX_SUPPORT_ATTACHMENTS}
          aria-label="Attach a file"
          className="min-h-[44px] px-3 py-2 rounded-lg border border-neutral-700 text-neutral-300 text-sm hover:bg-neutral-800 disabled:opacity-40"
        >
          Attach
        </button>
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
          disabled={!canSendNow}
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

      {/* M4: the org's existing feedback — read-only rows from the ONE
          feedback stream, with link/unlink into linkedFeedbackIds. */}
      <div className="border-t border-neutral-800 pt-3">
        <div className="text-[10px] uppercase tracking-wider text-neutral-600 mb-1.5">Feedback</div>
        {orgFeedback.length === 0 ? (
          <p className="text-xs text-neutral-600">No feedback from this account yet.</p>
        ) : (
          <ul className="space-y-2">
            {orgFeedback.map((f) => (
              <li key={f.id} className="text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-neutral-400 min-w-0">
                    <span className="text-neutral-500">{f.category}</span> · {f.summary || "No detail"}
                  </span>
                  <button
                    type="button"
                    disabled={linkBusy}
                    onClick={() => toggleFeedbackLink(f.id, f.linked)}
                    className={`flex-shrink-0 underline disabled:opacity-50 ${
                      f.linked ? "text-emerald-400 hover:text-emerald-300" : "text-sky-400 hover:text-sky-300"
                    }`}
                  >
                    {f.linked ? "Unlink" : "Link"}
                  </button>
                </div>
                <div className="text-[10px] text-neutral-600 mt-0.5">
                  {fmt(f.createdAt)}
                  {f.linked ? " · linked" : ""}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* M4: incident links — ids only; Monitoring keeps ownership, and
          resolving this conversation never touches an incident. */}
      <div className="border-t border-neutral-800 pt-3">
        <div className="text-[10px] uppercase tracking-wider text-neutral-600 mb-1.5">Linked incidents</div>
        {linkedExceptionIds.length === 0 ? (
          <p className="text-xs text-neutral-600">None linked.</p>
        ) : (
          <ul className="space-y-1.5">
            {linkedExceptionIds.map((id) => (
              <li key={id} className="flex items-center justify-between gap-2 text-xs">
                <span className="text-neutral-400 truncate font-mono text-[11px]">{id}</span>
                <button
                  type="button"
                  disabled={linkBusy}
                  onClick={() => toggleExceptionLink(id, true)}
                  className="flex-shrink-0 text-neutral-400 hover:text-neutral-200 underline disabled:opacity-50"
                >
                  Unlink
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="text-[10px] uppercase tracking-wider text-neutral-600 mt-3 mb-1.5">Current exceptions</div>
        {linkableExceptions === null ? (
          <p className="text-xs text-neutral-600">Loading…</p>
        ) : linkableExceptions.filter((e) => !linkedExceptionIds.includes(e.id)).length === 0 ? (
          <p className="text-xs text-neutral-600">No open exceptions right now.</p>
        ) : (
          <ul className="space-y-1.5">
            {linkableExceptions
              .filter((e) => !linkedExceptionIds.includes(e.id))
              .map((e) => (
                <li key={e.id} className="flex items-start justify-between gap-2 text-xs">
                  <span className="text-neutral-400 min-w-0">
                    <span className={e.severity === "critical" ? "text-red-400" : "text-amber-400"}>
                      {e.severity}
                    </span>{" "}
                    · {e.title}
                  </span>
                  <button
                    type="button"
                    disabled={linkBusy}
                    onClick={() => toggleExceptionLink(e.id, false)}
                    className="flex-shrink-0 text-sky-400 hover:text-sky-300 underline disabled:opacity-50"
                  >
                    Link
                  </button>
                </li>
              ))}
          </ul>
        )}
        <p className="text-[10px] text-neutral-600 mt-2 leading-relaxed">
          Resolving this conversation never resolves an incident — Monitoring owns those.
        </p>
      </div>

      {/* M4: the org's other recent conversations (support history). */}
      <div className="border-t border-neutral-800 pt-3">
        <div className="text-[10px] uppercase tracking-wider text-neutral-600 mb-1.5">Recent conversations</div>
        {orgHistory.length === 0 ? (
          <p className="text-xs text-neutral-600">No other conversations from this account.</p>
        ) : (
          <ul className="space-y-2">
            {orgHistory.map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  onClick={() => open(h.id)}
                  className="w-full text-left group"
                >
                  <span className="block text-xs text-neutral-400 truncate group-hover:text-neutral-200">
                    {h.subject || h.lastPreview || "Conversation"}
                  </span>
                  <span className="mt-1 flex items-center gap-1.5">
                    <StatusPill status={h.status} />
                    <KindPill kind={h.kind} />
                    <span className="text-[10px] text-neutral-600 tabular-nums">{fmt(h.lastMessageAt)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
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
