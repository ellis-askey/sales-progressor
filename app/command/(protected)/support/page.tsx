import type { Metadata } from "next";
import { LifeBuoy } from "lucide-react";
import { listSupportInboxAction } from "@/app/actions/support-admin";
import { SupportWorkspace } from "@/components/command/support/SupportWorkspace";

// M2: route-scoped PWA manifest — linked from THIS page only (never the
// global layout) so only /command/support is installable as "TSP Support".
export const metadata: Metadata = {
  title: "TSP Support",
  manifest: "/command/support/manifest",
};

// Support workspace (Business OS Batch 4C, M1) — the one new CC workspace
// approved in the Business OS IA (doc 07 §4). Inbox-first messaging with
// triage order waiting_tsp → unread → recent. Superadmin-gated by the
// (protected) layout; every read/write goes through the tenancy-first
// support service with the superadmin actor. CC dark utilitarian styling.
export const dynamic = "force-dynamic";

export default async function SupportPage() {
  const inbox = await listSupportInboxAction();

  return (
    <div className="space-y-6">
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <LifeBuoy className="w-5 h-5 text-neutral-400 flex-shrink-0" strokeWidth={1.75} />
          <h1 className="text-2xl font-semibold text-neutral-100">Support</h1>
        </div>
        <p className="text-xs text-neutral-500">Customer conversations · waiting on us first, then unread, then recent</p>
      </div>

      {inbox.ok ? (
        <SupportWorkspace initialInbox={inbox.data} />
      ) : (
        <div className="border border-red-900/50 rounded-xl bg-neutral-900 p-5">
          <p className="text-sm text-red-400">{inbox.error}</p>
        </div>
      )}
    </div>
  );
}
