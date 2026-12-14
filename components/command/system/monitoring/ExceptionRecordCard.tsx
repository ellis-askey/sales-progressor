"use client";

// Persistent operational exception record (Business OS Batch 8D) — one row of
// the Monitoring feed, rendered FROM the reconciled OperationalExceptionRecord
// rather than the per-render live collection. Carries the lifecycle controls
// (acknowledge / investigate / note / resolve / reopen) wired to the
// superadmin server actions, a required-note resolve dialog (operator
// resolution is never one click), the recent event history, and a
// copy-diagnostics button that serialises the record + events so an
// investigation can start without copy-pasting fragments.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  acknowledgeExceptionAction,
  startInvestigatingExceptionAction,
  addExceptionNoteAction,
  resolveExceptionAction,
  reopenExceptionAction,
} from "@/app/actions/exceptions";

export type ExceptionEventView = {
  kind: string;
  note: string | null;
  at: string; // preformatted Europe/London timestamp
  actor: string | null;
};

export type ExceptionRecordView = {
  id: string;
  exceptionKey: string;
  status: "open" | "acknowledged" | "investigating" | "recovered" | "resolved";
  severity: string; // critical | error | warning
  source: string;
  title: string;
  detail: string | null;
  affected: string | null;
  occurrenceCount: number;
  reopenCount: number;
  firstSeen: string;
  lastSeen: string;
  acknowledgedBy: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  resolutionNote: string | null;
  refs: Array<{ label: string; href?: string; hint?: string }>;
  events: ExceptionEventView[];
  /** Pre-serialised JSON (record + recent events) for the copy button. */
  diagnosticsJson: string;
};

const STATUS_CHIP: Record<ExceptionRecordView["status"], { label: string; cls: string }> = {
  open:          { label: "open",          cls: "bg-red-950 text-red-400 border border-red-900" },
  acknowledged:  { label: "acknowledged",  cls: "bg-amber-950 text-amber-400 border border-amber-900" },
  investigating: { label: "investigating", cls: "bg-sky-950 text-sky-400 border border-sky-900" },
  recovered:     { label: "recovered",     cls: "bg-neutral-800 text-neutral-400 border border-neutral-700" },
  resolved:      { label: "resolved",      cls: "bg-emerald-950 text-emerald-400 border border-emerald-900" },
};

const SEVERITY_DOT: Record<string, string> = {
  critical: "bg-red-500",
  error: "bg-red-400",
  warning: "bg-amber-400",
};

const EVENT_LABEL: Record<string, string> = {
  seen: "seen by the source",
  acknowledged: "acknowledged",
  investigating_started: "investigation started",
  note_added: "note",
  source_recovered: "source recovered",
  resolved: "resolved",
  reopened: "reopened",
};

const BTN =
  "text-[11px] px-2 py-1 rounded border border-neutral-700 text-neutral-300 hover:bg-neutral-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors";

export default function ExceptionRecordCard({ record }: { record: ExceptionRecordView }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolveNote, setResolveNote] = useState("");
  const [copied, setCopied] = useState(false);

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setError(null);
    startTransition(async () => {
      const res = await action();
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setNoteOpen(false);
      setNoteText("");
      setResolveOpen(false);
      setResolveNote("");
      router.refresh();
    });
  }

  async function copyDiagnostics() {
    try {
      await navigator.clipboard.writeText(record.diagnosticsJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Couldn't copy to the clipboard in this browser.");
    }
  }

  const chip = STATUS_CHIP[record.status];
  const active = record.status === "open" || record.status === "acknowledged" || record.status === "investigating";

  return (
    <div className="px-5 py-3" data-exception-key={record.exceptionKey}>
      <div className="flex items-start gap-3">
        <span className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${SEVERITY_DOT[record.severity] ?? "bg-neutral-500"}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-xs text-neutral-200">{record.title}</p>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${chip.cls}`}>{chip.label}</span>
            {record.reopenCount > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-neutral-800 text-amber-400/90 border border-neutral-700">
                reopened ×{record.reopenCount}
              </span>
            )}
          </div>
          {record.detail && <p className="text-[11px] text-neutral-500 mt-0.5 break-words">{record.detail}</p>}
          <p className="text-[10px] text-neutral-600 mt-1">
            <span className="font-mono">{record.exceptionKey}</span>
            {record.affected ? ` · ${record.affected}` : ""}
            {` · ${record.occurrenceCount}×`}
            {` · first ${record.firstSeen}`}
            {` · last ${record.lastSeen}`}
            {record.acknowledgedBy ? ` · acknowledged by ${record.acknowledgedBy}` : ""}
          </p>
          {record.status === "resolved" && record.resolutionNote && (
            <p className="text-[10px] text-emerald-500/80 mt-1">
              Resolved{record.resolvedBy ? ` by ${record.resolvedBy}` : ""}
              {record.resolvedAt ? ` ${record.resolvedAt}` : ""}: {record.resolutionNote}
            </p>
          )}
          {record.refs.length > 0 && (
            <p className="text-[10px] mt-1">
              {record.refs.map((r, i) =>
                r.href ? (
                  <a
                    key={i}
                    href={r.href}
                    target={r.href.startsWith("http") ? "_blank" : undefined}
                    rel="noreferrer"
                    className="text-sky-400 hover:text-sky-300 underline decoration-sky-800 mr-3"
                  >
                    {r.label} ↗
                  </a>
                ) : (
                  <span key={i} className="text-neutral-500 font-mono mr-3" title={r.hint}>
                    {r.label}
                  </span>
                ),
              )}
            </p>
          )}

          {/* Controls — which ones show depends on where the record is in the lifecycle. */}
          <div className="flex items-center gap-2 flex-wrap mt-2">
            {record.status === "open" && (
              <button type="button" className={BTN} disabled={pending} onClick={() => run(() => acknowledgeExceptionAction(record.id))}>
                Acknowledge
              </button>
            )}
            {(record.status === "open" || record.status === "acknowledged") && (
              <button type="button" className={BTN} disabled={pending} onClick={() => run(() => startInvestigatingExceptionAction(record.id))}>
                Investigate
              </button>
            )}
            {active || record.status === "recovered" ? (
              <button type="button" className={BTN} disabled={pending} onClick={() => { setResolveOpen(true); setError(null); }}>
                Resolve…
              </button>
            ) : null}
            {(record.status === "resolved" || record.status === "recovered") && (
              <button type="button" className={BTN} disabled={pending} onClick={() => run(() => reopenExceptionAction(record.id))}>
                Reopen
              </button>
            )}
            <button type="button" className={BTN} disabled={pending} onClick={() => { setNoteOpen((v) => !v); setError(null); }}>
              Add note
            </button>
            <button type="button" className={BTN} onClick={copyDiagnostics}>
              {copied ? "Copied" : "Copy diagnostics"}
            </button>
          </div>

          {noteOpen && (
            <div className="mt-2 max-w-lg">
              <textarea
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                rows={2}
                placeholder="What do we know?"
                className="w-full text-xs bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus:border-neutral-500"
              />
              <div className="flex gap-2 mt-1">
                <button
                  type="button"
                  className={BTN}
                  disabled={pending || !noteText.trim()}
                  onClick={() => run(() => addExceptionNoteAction(record.id, noteText))}
                >
                  Save note
                </button>
                <button type="button" className={BTN} disabled={pending} onClick={() => { setNoteOpen(false); setNoteText(""); }}>
                  Cancel
                </button>
              </div>
            </div>
          )}

          {error && <p className="text-[11px] text-red-400 mt-2">{error}</p>}

          {record.events.length > 0 && (
            <details className="mt-2">
              <summary className="text-[10px] text-neutral-600 cursor-pointer hover:text-neutral-400 select-none">
                History ({record.events.length})
              </summary>
              <ul className="mt-1 space-y-0.5">
                {record.events.map((ev, i) => (
                  <li key={i} className="text-[10px] text-neutral-500">
                    <span className="text-neutral-400">{EVENT_LABEL[ev.kind] ?? ev.kind}</span>
                    {ev.actor ? ` · ${ev.actor}` : ""}
                    {` · ${ev.at}`}
                    {ev.note ? <span className="block text-neutral-500 pl-3">{ev.note}</span> : null}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>

      {/* Resolve dialog — the note is REQUIRED: operator resolution always says
          what was done, and it is distinct from source-derived recovery. */}
      {resolveOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Resolve exception">
          <div className="bg-neutral-900 border border-neutral-700 rounded-xl p-5 w-full max-w-md">
            <p className="text-sm text-neutral-200 font-medium">Resolve this exception</p>
            <p className="text-[11px] text-neutral-500 mt-1">
              Resolving confirms YOU dealt with it. A note is required. If the source reports the
              same problem again, the record reopens — resolving never hides a recurrence.
            </p>
            <textarea
              value={resolveNote}
              onChange={(e) => setResolveNote(e.target.value)}
              rows={3}
              autoFocus
              placeholder="What was done to resolve it?"
              className="mt-3 w-full text-xs bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus:border-neutral-500"
            />
            {error && <p className="text-[11px] text-red-400 mt-2">{error}</p>}
            <div className="flex justify-end gap-2 mt-3">
              <button type="button" className={BTN} disabled={pending} onClick={() => { setResolveOpen(false); setResolveNote(""); }}>
                Cancel
              </button>
              <button
                type="button"
                className="text-[11px] px-3 py-1 rounded bg-emerald-900 border border-emerald-800 text-emerald-300 hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                disabled={pending || !resolveNote.trim()}
                onClick={() => run(() => resolveExceptionAction(record.id, resolveNote))}
              >
                Resolve
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
