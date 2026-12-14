"use client";

// Support messenger (Business OS Batch 6B, M3) — the AI-prepared reply card
// rendered above the reply composer in the Support workspace. Quiet CC dark
// utilitarian styling to match SupportWorkspace. The draft NEVER auto-sends:
// "Use draft" only copies the text into the composer for editing; sending
// stays the existing manual path. Dismiss is a local hide for THIS draft —
// a newer draft (new basedOnMessageId / preparedAt) shows again.

import { useState } from "react";
import type { AdminSupportDraftView } from "@/app/actions/support-admin";

function draftKey(draft: AdminSupportDraftView): string {
  return `${draft.basedOnMessageId ?? ""}:${draft.preparedAt ?? ""}`;
}

export function DraftSuggestion({
  draft,
  busy,
  onUseDraft,
  onRegenerate,
}: {
  draft: AdminSupportDraftView;
  busy: boolean;
  onUseDraft: (body: string) => void;
  onRegenerate: () => void;
}) {
  // Local dismiss, keyed to the draft's identity so a newer draft reappears.
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);

  if (draft.status === "none") return null;

  const smallBtn =
    "px-2.5 py-1 text-[11px] rounded-md border border-neutral-700 text-neutral-300 hover:bg-neutral-800 disabled:opacity-50";

  if (draft.status === "preparing") {
    return (
      <div className="px-4 py-2 border-t border-neutral-800 bg-neutral-900">
        <p className="text-[11px] text-neutral-500">Preparing a suggested reply…</p>
      </div>
    );
  }

  if (draft.status === "failed") {
    return (
      <div className="px-4 py-2 border-t border-neutral-800 bg-neutral-900 flex items-center gap-3">
        <p className="text-[11px] text-neutral-500 flex-1 min-w-0 truncate">
          Couldn&rsquo;t prepare a suggested reply{draft.error ? ` · ${draft.error}` : ""}
        </p>
        <button type="button" onClick={onRegenerate} disabled={busy} className={smallBtn}>
          Try again
        </button>
      </div>
    );
  }

  if (draft.status === "stale") {
    return (
      <div className="px-4 py-2 border-t border-neutral-800 bg-neutral-900 flex items-center gap-3">
        <p className="text-[11px] text-neutral-500 flex-1 min-w-0">A newer message arrived.</p>
        <button type="button" onClick={onRegenerate} disabled={busy} className={smallBtn}>
          Prepare updated draft
        </button>
      </div>
    );
  }

  // ready
  if (dismissedKey === draftKey(draft)) return null;
  return (
    <div className="border-t border-neutral-800 bg-neutral-900 px-4 py-3">
      <div className="rounded-lg border border-neutral-800 bg-neutral-950/70 p-3">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="text-[10px] uppercase tracking-wider text-neutral-500">
            Prepared reply · review before sending
          </span>
          <button
            type="button"
            onClick={() => setDismissedKey(draftKey(draft))}
            className="text-[11px] text-neutral-600 hover:text-neutral-400 min-h-[24px]"
            aria-label="Dismiss the prepared reply"
          >
            Dismiss
          </button>
        </div>
        <p className="text-sm text-neutral-300 whitespace-pre-wrap break-words max-h-40 overflow-y-auto">
          {draft.body}
        </p>
        <div className="flex items-center gap-2 mt-2.5">
          <button
            type="button"
            onClick={() => onUseDraft(draft.body)}
            disabled={busy}
            className="px-3 py-1.5 text-xs rounded-lg border border-sky-900/60 text-sky-400 hover:bg-sky-950/40 disabled:opacity-50"
          >
            Use draft
          </button>
          <button type="button" onClick={onRegenerate} disabled={busy} className={smallBtn}>
            Regenerate
          </button>
        </div>
      </div>
    </div>
  );
}
