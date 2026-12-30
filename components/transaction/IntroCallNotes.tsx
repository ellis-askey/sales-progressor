"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { AgentTextarea } from "@/components/ui/AgentTextarea";

// Relative "last edited" stamp for the notes box. Runtime-only (client), so
// Date.now() here is fine.
function relWhen(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return "yesterday";
  return `${days}d ago`;
}

// The progressor's call scratchpad. "Notes" label left, "Last edited" right,
// a drag-to-resize textarea beneath. Debounced autosave onto the intro call
// (per side); flushes any pending edit when the drawer closes so nothing's lost.
export function IntroCallNotes({ transactionId, buyerRoundId, side, initialText, initialUpdatedAt, save }: {
  save: (id: string, side: "vendor" | "purchaser", text: string, round: string | null) => Promise<{ updatedAt: string }>;
  buyerRoundId: string | null;
  transactionId: string; side: "vendor" | "purchaser"; initialText: string; initialUpdatedAt: string | null;
}) {
  const [text, setText] = useState(initialText);
  const [updatedAt, setUpdatedAt] = useState<string | null>(initialUpdatedAt);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [, force] = useState(0);
  const lastRequest = useRef<string | null>(initialText);
  const queue = useRef(Promise.resolve());
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(text); latest.current = text;

  // Keep "Last edited 2m ago" honest between edits.
  useEffect(() => { const id = setInterval(() => force((n) => n + 1), 45000); return () => clearInterval(id); }, []);

  const flush = useCallback((value: string) => {
    if (value === lastRequest.current) return;
    lastRequest.current = value;
    setSaving(true);
    // Serialise edits so a delayed earlier save cannot overwrite the latest text.
    queue.current = queue.current.then(async () => {
      try {
        const result = await save(transactionId, side, value, buyerRoundId);
        setUpdatedAt(result.updatedAt);
        setSaveFailed(false);
      } catch {
        if (lastRequest.current === value) {
          lastRequest.current = null;
          setSaveFailed(true);
        }
      } finally {
        if (lastRequest.current === null || lastRequest.current === value) setSaving(false);
      }
    });
  }, [transactionId, side, buyerRoundId, save]);

  const schedule = useCallback((value: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => flush(value), 650);
  }, [flush]);

  // Flush the last edit on unmount (drawer close / route change).
  useEffect(() => () => { if (timer.current) { clearTimeout(timer.current); } flush(latest.current); }, [flush]);

  return (
    <div style={{ marginTop: 26, paddingTop: 22, borderTop: "1px solid var(--agent-border-subtle)" }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, marginBottom: 7 }}>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--agent-text-primary)" }}>Notes</span>
        <span role="status" style={{ fontSize: 12, color: "var(--agent-text-secondary)" }}>
          {saving ? "Saving…" : saveFailed ? "Unsaved" : updatedAt ? `Last edited ${relWhen(updatedAt)}` : "Autosaves as you go"}
        </span>
      </div>
      {saveFailed && <p role="alert" style={{ color: "var(--agent-text-primary)", fontSize: 13, lineHeight: 1.5 }}>
        Notes could not be saved. Keep a copy and reopen the introduction to check the current client.
      </p>}
      <AgentTextarea resizable aria-label="Introduction notes" aria-invalid={saveFailed}
        value={text}
        placeholder="Jot down anything from the call. Only your team sees this."
        style={{ minHeight: 128, width: "100%" }}
        onChange={(e) => { setText(e.target.value); schedule(e.target.value); }}
        onBlur={() => { if (timer.current) clearTimeout(timer.current); flush(text); }}
      />
    </div>
  );
}
