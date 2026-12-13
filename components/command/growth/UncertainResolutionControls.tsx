"use client";

// Explicit controlled resolution of a parked uncertain send (Batch 6 §3.2).
// Deliberately heavy-handed for a destructive-adjacent decision: a note
// describing the mailbox evidence is REQUIRED, and the retry-enabling option
// spells out its consequence. CC dark utilitarian styling.

import { useState, useTransition } from "react";
import { resolveUncertainSendAction } from "@/app/actions/outreach-admin";

export function UncertainResolutionControls({ prospectEmailId }: { prospectEmailId: string }) {
  const [open, setOpen] = useState<"confirmed_sent" | "confirmed_not_sent" | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    if (!open) return;
    setError(null);
    startTransition(async () => {
      const res = await resolveUncertainSendAction(prospectEmailId, open, note);
      if (!res.ok) setError(res.error);
      else {
        setOpen(null);
        setNote("");
      }
    });
  }

  if (!open) {
    return (
      <div className="flex gap-2 mt-1.5">
        <button
          type="button"
          onClick={() => setOpen("confirmed_sent")}
          className="text-[11px] px-2 py-1 rounded-md border border-neutral-700 text-neutral-300 hover:border-neutral-500 hover:text-neutral-100"
        >
          I found it in Sent Items
        </button>
        <button
          type="button"
          onClick={() => setOpen("confirmed_not_sent")}
          className="text-[11px] px-2 py-1 rounded-md border border-neutral-700 text-neutral-300 hover:border-neutral-500 hover:text-neutral-100"
        >
          Confirmed never sent
        </button>
      </div>
    );
  }

  return (
    <div className="mt-2 border border-neutral-700 rounded-lg p-3 bg-neutral-950 space-y-2">
      <p className="text-[11px] text-neutral-400">
        {open === "confirmed_sent"
          ? "Marks this as sent: it will count as contacted once the mailbox sync confirms it, and the sequence moves to its next step. Only do this after seeing the message in Sent Items."
          : "Marks this as never sent: the step becomes eligible to send again on a later cycle (re-checked against every gate and the daily allowance). Only do this after checking Sent Items AND Deleted Items — if it did send, this causes a duplicate email."}
      </p>
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="What did the mailbox show? (required)"
        className="w-full bg-neutral-900 border border-neutral-700 rounded-md px-2.5 py-1.5 text-xs text-neutral-200 placeholder:text-neutral-600 focus:outline-none focus:border-neutral-500"
      />
      {error && <p className="text-[11px] text-red-400">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending || note.trim().length === 0}
          onClick={submit}
          className="text-[11px] px-2.5 py-1 rounded-md bg-neutral-100 text-neutral-900 font-medium disabled:opacity-40"
        >
          {pending ? "Recording…" : open === "confirmed_sent" ? "Record as sent" : "Record as never sent"}
        </button>
        <button
          type="button"
          onClick={() => { setOpen(null); setError(null); }}
          className="text-[11px] px-2.5 py-1 rounded-md border border-neutral-700 text-neutral-400 hover:text-neutral-200"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
