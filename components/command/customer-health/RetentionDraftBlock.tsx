"use client";

import { useState, useTransition } from "react";
import { prepareRetentionDraftAction } from "@/app/actions/customer-health";
import type { OrgRef, RetentionDraftResult } from "@/lib/command/customer-health";

// Founder-review check-in draft (Business OS Batch 8C). The button asks the
// superadmin-gated action to prepare a suggested email from the org's own
// health context; the result renders in a copyable block. NOTHING is ever
// sent from here — the founder copies it into their own mail client.

export function RetentionDraftBlock({ org }: { org: OrgRef }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<RetentionDraftResult | null>(null);
  const [copied, setCopied] = useState(false);

  const prepare = () => {
    setCopied(false);
    startTransition(async () => {
      try {
        setResult(await prepareRetentionDraftAction(org));
      } catch {
        setResult({ ok: false, reason: "not_configured" });
      }
    });
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Clipboard unavailable — the text stays selectable below.
    }
  };

  return (
    <div data-testid="retention-draft-block">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] font-semibold text-neutral-500 uppercase tracking-wider">
          Suggested check-in
        </p>
        <button
          type="button"
          onClick={prepare}
          disabled={pending}
          className="text-xs text-blue-400 hover:text-blue-300 transition-colors disabled:text-neutral-600"
        >
          {pending ? "Preparing…" : result?.ok ? "Prepare again" : "Prepare a draft"}
        </button>
      </div>
      <p className="text-[11px] text-neutral-600 mt-1">
        A draft for your review — nothing is sent from here.
      </p>

      {result && !result.ok && (
        <p className="mt-2 text-xs text-neutral-500">
          {result.reason === "not_configured" && "AI drafting isn't configured in this environment."}
          {result.reason === "cap_reached" && "Today's draft allowance is used up. Try again tomorrow."}
          {result.reason === "not_found" && "Couldn't load this customer's details."}
        </p>
      )}

      {result?.ok && (
        <div className="mt-2">
          <pre className="whitespace-pre-wrap break-words rounded-lg border border-neutral-800 bg-neutral-950/60 px-3.5 py-3 text-xs leading-relaxed text-neutral-300 font-sans">
            {result.draft}
          </pre>
          <div className="flex items-center justify-between mt-1.5">
            <p className="text-[10px] text-neutral-600">Review and edit before sending it yourself.</p>
            <button
              type="button"
              onClick={() => copy(result.draft)}
              className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
            >
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
