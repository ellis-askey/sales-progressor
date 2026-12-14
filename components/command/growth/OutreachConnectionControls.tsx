"use client";

// Client-side affordances for the outreach connection card (Business OS Batch
// 8E): disconnect (two-step confirm — it also removes the sync ledger) and the
// manual first sync (read-only mailbox ingestion; sends nothing). Connect and
// reconnect are plain links to the OAuth route, rendered by the server card.
// CC dark utilitarian styling, matching UncertainResolutionControls.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  disconnectOutreachMailboxAction,
  runOutreachFirstSyncAction,
} from "@/app/actions/outreach-admin";

export function OutreachConnectionControls({
  showDisconnect,
  showRunFirstSync,
  runSyncLabel,
}: {
  showDisconnect: boolean;
  showRunFirstSync: boolean;
  runSyncLabel: string;
}) {
  const router = useRouter();
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!showDisconnect && !showRunFirstSync) return null;

  function runSync() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await runOutreachFirstSyncAction();
      if (!res.ok) setError(res.error);
      else {
        setNotice(`Sync complete — ${res.ingestedInbox} inbox + ${res.ingestedSent} sent item${res.ingestedSent === 1 ? "" : "s"} ingested.`);
        router.refresh();
      }
    });
  }

  function disconnect() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await disconnectOutreachMailboxAction();
      if (!res.ok) setError(res.error);
      else {
        setConfirmingDisconnect(false);
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {showRunFirstSync && (
          <button
            type="button"
            disabled={pending}
            onClick={runSync}
            className="text-[11px] px-2.5 py-1 rounded-md bg-neutral-100 text-neutral-900 font-medium disabled:opacity-40"
          >
            {pending ? "Syncing…" : runSyncLabel}
          </button>
        )}
        {showDisconnect && !confirmingDisconnect && (
          <button
            type="button"
            disabled={pending}
            onClick={() => setConfirmingDisconnect(true)}
            className="text-[11px] px-2.5 py-1 rounded-md border border-neutral-700 text-neutral-400 hover:border-neutral-500 hover:text-neutral-200 disabled:opacity-40"
          >
            Disconnect
          </button>
        )}
      </div>
      {confirmingDisconnect && (
        <div className="border border-red-900/60 rounded-lg p-3 bg-neutral-950 space-y-2">
          <p className="text-[11px] text-neutral-400">
            Removes the stored member sign-in AND this mailbox&apos;s sync ledger (the Sent Items /
            reply reconciliation history). Prospect facts already recorded (contacted, replied,
            opted out) are kept. Dispatch stays off either way.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={disconnect}
              className="text-[11px] px-2.5 py-1 rounded-md bg-red-950 border border-red-900 text-red-300 font-medium disabled:opacity-40"
            >
              {pending ? "Removing…" : "Disconnect outreach mailbox"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmingDisconnect(false)}
              className="text-[11px] px-2.5 py-1 rounded-md border border-neutral-700 text-neutral-400 hover:text-neutral-200"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      {error && <p className="text-[11px] text-red-400">{error}</p>}
      {notice && <p className="text-[11px] text-emerald-500">{notice}</p>}
    </div>
  );
}
