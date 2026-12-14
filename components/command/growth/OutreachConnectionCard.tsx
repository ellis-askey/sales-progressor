// Outreach connection card (Business OS Batch 8E) — the self-serve connection
// workflow at the top of Growth → Inbox. Server-rendered, CC dark utilitarian.
// Shows the HONEST connection status with the exact next action, the two
// identities kept distinct (the MEMBER account that signed in vs the shared
// mailbox everything sends as), and restates the two activation switches so a
// healthy connection is never mistaken for sending being on. All affordances
// are superadmin-only by virtue of the /command surface.

import type { OutreachConnectionStatus } from "@/lib/outreach/connection-status";
import { OutreachConnectionControls } from "@/components/command/growth/OutreachConnectionControls";

const STATUS_LABEL: Record<OutreachConnectionStatus["status"], string> = {
  not_configured_env: "not configured",
  not_connected: "not connected",
  missing_scopes: "missing permissions",
  needs_reconnect: "sign-in expired",
  unhealthy: "unhealthy",
  never_synced: "awaiting first sync",
  healthy: "connected",
};

function statusChipClass(status: OutreachConnectionStatus["status"]): string {
  switch (status) {
    case "healthy":
      return "bg-emerald-950 text-emerald-400 border-emerald-900";
    case "never_synced":
    case "unhealthy":
      return "bg-amber-950 text-amber-400 border-amber-900";
    case "missing_scopes":
    case "needs_reconnect":
      return "bg-red-950 text-red-400 border-red-900";
    default:
      return "bg-neutral-900 text-neutral-500 border-neutral-700 border-dashed";
  }
}

export function OutreachConnectionCard({
  status,
  member,
  mailbox,
  dispatchOn,
  repliesOn,
}: {
  status: OutreachConnectionStatus;
  member: { email: string; displayName: string | null } | null;
  mailbox: string | null;
  dispatchOn: boolean;
  repliesOn: boolean;
}) {
  const oauthHref = "/api/integrations/outlook/connect-outreach";
  return (
    <section data-testid="outreach-connection-card" className="border border-neutral-800 rounded-xl bg-neutral-900 px-5 py-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
          Outreach mailbox connection
        </h2>
        <span
          data-testid="occ-status"
          className={`px-2 py-0.5 rounded-md border text-[10px] ${statusChipClass(status.status)}`}
        >
          {STATUS_LABEL[status.status]}
        </span>
      </div>

      <p className="text-xs text-neutral-400">{status.detail}</p>

      {/* The two identities, kept distinct: the member credential signs in; the
          shared mailbox (which has no sign-in) is what everything sends as. */}
      {member && (
        <p data-testid="occ-identity" className="text-xs text-neutral-300">
          Signed in as <span className="text-neutral-100">{member.displayName ? `${member.displayName} (${member.email})` : member.email}</span>
          <span className="mx-1.5 text-neutral-600">·</span>
          sending as <span className="text-neutral-100">{mailbox ?? "no target mailbox set"}</span>
        </p>
      )}

      {/* The exact next action: a button where one exists, the verbatim
          instruction otherwise. */}
      <div data-testid="occ-next-action" className="space-y-2">
        {status.showConnect && (
          <a
            href={oauthHref}
            className="inline-block text-[11px] px-2.5 py-1 rounded-md bg-neutral-100 text-neutral-900 font-medium"
          >
            Connect outreach mailbox
          </a>
        )}
        {status.showReconnect && (
          <a
            href={oauthHref}
            className="inline-block text-[11px] px-2.5 py-1 rounded-md bg-neutral-100 text-neutral-900 font-medium"
          >
            {status.status === "needs_reconnect" ? "Sign in again" : "Reconnect"}
          </a>
        )}
        {!status.showConnect && !status.showReconnect && status.status !== "healthy" && !status.showRunFirstSync && (
          <p className="text-[11px] text-amber-400">Next: {status.nextAction}</p>
        )}
        {/* missing_scopes: the Entra consent instruction verbatim; unhealthy
            with a recorded lastError (the reconnect-offering variant): that
            error verbatim — honest, never summarised. The stale variant's next
            action is already the run-sync button itself. */}
        {(status.status === "missing_scopes" || (status.status === "unhealthy" && status.showReconnect)) && (
          <p className="text-[11px] text-amber-400">{status.nextAction}</p>
        )}
        <OutreachConnectionControls
          showDisconnect={status.showDisconnect}
          showRunFirstSync={status.showRunFirstSync}
          runSyncLabel={status.status === "never_synced" ? "Run first sync now" : "Run sync now"}
        />
      </div>

      {/* Connection ≠ activation: restate the two switches explicitly. */}
      <p className="text-[11px] text-neutral-500 border-t border-neutral-800 pt-2.5">
        Connecting enables nothing by itself. Campaign dispatch switch:{" "}
        <span className={dispatchOn ? "text-amber-400" : "text-neutral-300"}>{dispatchOn ? "ON" : "OFF"}</span>
        <span className="mx-1 text-neutral-700">·</span>
        reply switch:{" "}
        <span className={repliesOn ? "text-amber-400" : "text-neutral-300"}>{repliesOn ? "ON" : "OFF"}</span>
        . Each is turned on separately, and connection state never changes them.
      </p>
    </section>
  );
}
