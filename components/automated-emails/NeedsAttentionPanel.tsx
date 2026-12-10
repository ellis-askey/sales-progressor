"use client";

// "Needs attention" panel — actionable problems as typed cards, prioritised
// (bounced → blocked → missing → failed → errored → deferred). Each card reads
// as a plain-English situation ("We can't reach the seller", "Missing buyer
// email") with one safe, specific action. Actions are link-only and never risk
// a double-send: fix the contact (bad or absent address) or open the file. No
// send/retry here — those live on the pending row (PR 4) behind the atomic guard.

import Link from "next/link";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { StatusDot } from "@/components/ui/StatusDot";
import { AvatarIdentity } from "@/components/ui/AvatarIdentity";
import { PositiveEmpty, ErrorState } from "@/app/dev/components/align/hub/states";
import { splitPropertyAddress } from "@/lib/utils";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { useState, useTransition } from "react";
import { useVerticalEdgeFade } from "@/lib/agent/use-edge-fade";
import { resendQueuedEmailAction } from "@/app/actions/resend-queued-email";
import { GlassCard } from "@/components/glass/GlassCard";
import { CountBadge } from "@/components/ui/CountBadge";
import { PanelHeader } from "@/components/ui/PanelHeader";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Checks } from "@phosphor-icons/react";
import { ContactAvatar } from "@/components/ui/Avatar";
import { asRole, roleLabel } from "@/components/ui/RoleIcon";
import type { NeedsAttention, NeedsAttentionItem } from "@/lib/services/automated-emails-overview";

// Display cap for this compact panel — the Problems tab shows the full list.
// Deliberately a LOCAL constant: importing a runtime value from the overview
// service would pull that server-only module (next/headers via the access
// scope) into the client bundle and break the whole page. Type imports above
// are erased at build time and safe.
const NEEDS_ATTENTION_PANEL_CAP = 25;

const CARD_STYLE = { padding: "18px 20px", borderRadius: "var(--agent-radius-xl)" } as const;

export function NeedsAttentionPanel({ data }: { data: NeedsAttention }) {
  const listFade = useVerticalEdgeFade(); // soft edge on the needs-attention list (#292)
  if (data.total === 0) {
    return (
      <GlassCard glassId="auto-emails-attention" label="Auto emails · Needs attention" defaultVariant="v05" style={CARD_STYLE}>
        <EmptyState
          icon={<Checks size={24} weight="regular" />}
          title="All caught up"
          description="No delivery issues or missing contacts need your attention."
        />
      </GlassCard>
    );
  }

  return (
    <GlassCard glassId="auto-emails-attention" label="Auto emails · Needs attention" defaultVariant="v05" style={CARD_STYLE}>
      <PanelHeader
        title="Needs attention"
        badge={<CountBadge count={data.truncated ? `${data.total}+` : data.total} tone="danger" />}
        right={<span style={{ fontSize: 12, color: "var(--agent-text-muted)" }}>Across {data.affectedFiles} {data.affectedFiles === 1 ? "file" : "files"}</span>}
        style={{ marginBottom: 12 }}
      />

      {/* Highest-priority affected files, as typed cards. The list scrolls
          inside a capped viewport so a bad day can't stretch the whole page
          (founder feedback 2026-10-21); the Problems tab shows everything. */}
      <div ref={listFade.ref} onScroll={listFade.onScroll} style={{ display: "flex", flexDirection: "column", gap: 12, maxHeight: 420, overflowY: "auto", paddingRight: 6, maskImage: listFade.mask, WebkitMaskImage: listFade.mask }}>
        {data.items.slice(0, NEEDS_ATTENTION_PANEL_CAP).map((item) => (
          <IssueCard key={`${item.source}-${item.status}-${item.emailId}`} item={item} />
        ))}
      </div>
      {data.items.length > NEEDS_ATTENTION_PANEL_CAP && (
        <Link href="/agent/automated-emails?tab=problems" className="agent-link" style={{ display: "inline-block", marginTop: 10, fontSize: 12.5, fontWeight: 600 }}>
          View all {data.total} on the Problems tab
        </Link>
      )}
    </GlassCard>
  );
}

function IssueCard({ item }: { item: NeedsAttentionItem }) {
  const fileHref = `/agent/transactions/${item.transactionId}`;
  const cta = ctaFor(item);

  return (
    <div style={{ display: "flex", gap: 12, paddingBottom: 12, borderBottom: "0.5px solid var(--agent-border-subtle)" }}>
      {/* The person this is about — their photo, or the side-tinted contact art
          (seller blue / buyer green / solicitor navy). Same avatar as the file's
          contact card, so the circle matches the name in the headline. */}
      <ContactAvatar contact={{ name: item.recipientName || "?", roleType: item.recipientRole || undefined }} image={item.recipientImage} size={38} />

      <div style={{ minWidth: 0, flex: 1 }}>
        <b style={{ display: "block", fontSize: 13.5, fontWeight: 600, color: "var(--agent-text-primary)" }}>{headline(item)}</b>
        <Link
          href={fileHref}
          className="agent-link"
          style={{ display: "block", fontSize: 12.5, fontWeight: 600, color: "var(--agent-text-secondary)", marginTop: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
        >
          {item.transactionAddress}
        </Link>
        <p style={{ margin: "3px 0 8px", fontSize: 12, color: "var(--agent-text-muted)" }}>{descLine(item)}</p>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {item.status === "errored" && item.source === "queue" ? (
            <ResendButton emailId={item.emailId} />
          ) : cta ? (
            /* Library button sizes, no ad-hoc inline resizing (upgrade phase 4). */
            <Link href={fileHref} className="agent-btn agent-btn-xs agent-btn-color-primary" style={{ textDecoration: "none" }}>
              {cta}
            </Link>
          ) : null}
          <Link href={fileHref} className="agent-link agent-link-muted" style={{ fontSize: 12 }}>View file</Link>
        </div>
      </div>
    </div>
  );
}

// Resend a queued email that errored but never sent. Re-fires it into the next
// working window via the drain. One-shot per card — flips to a confirmation so
// it can't be spammed into a double-queue.
function ResendButton({ emailId, futureGlass }: { emailId: string; futureGlass?: boolean }) {
  const feedback = useShellFeedback();
  const [pending, start] = useTransition();
  const [state, setState] = useState<"idle" | "done" | "error">("idle");

  if (state === "done") {
    return <span className="agent-link-muted" style={{ fontSize: 12, color: "var(--agent-success)" }}>Queued to resend</span>;
  }
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await resendQueuedEmailAction(emailId);
          setState(res.ok ? "done" : "error");
          if (futureGlass && res.ok) feedback.notify("Email queued to resend");
        })
      }
      className={futureGlass ? "hw-quiet" : "agent-btn agent-btn-xs agent-btn-color-primary"}
      data-t={futureGlass ? "coral" : undefined}
    >
      {pending ? "Resending…" : state === "error" ? "Try again" : "Resend"}
    </button>
  );
}

// ── Copy derivations ─────────────────────────────────────────────────────────

function who(item: NeedsAttentionItem): string {
  const r = asRole(item.recipientRole);
  if (r === "vendor") return "seller";
  if (r === "purchaser") return "buyer";
  if (r === "solicitor") return "solicitor";
  return r ? roleLabel(r).toLowerCase() : "recipient";
}

// We know who they are — name them. Falls back to "the seller/buyer" when the
// record has no usable name (placeholder rows).
function personName(item: NeedsAttentionItem): string {
  const n = item.recipientName?.trim();
  if (!n || n === "(unknown)" || n === "(solicitor)") return `the ${who(item)}`;
  return n;
}

function headline(item: NeedsAttentionItem): string {
  switch (item.status) {
    case "bounced":
    case "blocked": return `We can't reach ${personName(item)}`;
    case "missing": return `Missing ${personName(item)}'s email`;
    case "failed": return item.recipientRole === "solicitor" ? "Solicitor chase failed" : "Send failed";
    case "deferred": return "Repeatedly deferred";
    case "errored": return "Send errored";
  }
}

function descLine(item: NeedsAttentionItem): string {
  switch (item.status) {
    case "bounced": return item.count > 1 ? `${item.count} emails bounced. Chasing paused until it's fixed.` : "The last email bounced. Chasing paused until it's fixed.";
    case "blocked": return "Their mail server is blocking us. Chasing paused until it's fixed.";
    case "missing": return "Add an email address so we can start chasing.";
    case "failed": return item.recipientRole === "solicitor" ? "The solicitor's email address is failing." : "The last send failed.";
    case "deferred": return `Their mail server keeps deferring us (${item.deferredCount} attempts).`;
    case "errored": return friendlyReason(item.reason);
  }
}

// Plain-English for the raw internal error codes stored on the queue row, so the
// panel never shows a code like "retry_age_exceeded" to an agent. Unknown codes
// fall back to a generic line rather than leaking the raw string.
const REASON_LABELS: Record<string, string> = {
  retry_age_exceeded: "We couldn't get this sent after a day of trying. Resend to try again.",
  no_recipient_columns_set: "This email had no recipient on file.",
};
function friendlyReason(reason: string | null): string {
  if (!reason) return "The last send didn't go through.";
  return REASON_LABELS[reason] ?? "The last send didn't go through.";
}

function ctaFor(item: NeedsAttentionItem): string | null {
  switch (item.status) {
    case "bounced":
    case "blocked": return "Update email";
    case "missing": return "Add email";
    case "failed": return item.recipientRole === "solicitor" ? "Review contacts" : "Update email";
    case "deferred":
    case "errored": return null;
  }
}


export function AutomationIssues({ data, compact = false }: { data: NeedsAttention | null; compact?: boolean }) {
  return <section className="fg-surface fgae-panel fgae-issues">
    <header className="fgae-section-head"><h2>Needs your attention</h2>
      {data && data.total > 0 && <span><AnimatedNumber value={data.total} />{data.truncated ? "+" : ""}</span>}
      {compact && data && data.total > 0 && <Link className="hw-quiet" data-t="coral" href="/agent/automated-emails?tab=problems">View all issues</Link>}
    </header>
    {!data ? <ErrorState /> : data.total === 0 && !data.truncated
      ? <PositiveEmpty heading="Nothing needs your attention" text="No delivery issues or missing email addresses were found for this reporting period." />
      : <ul className="fgae-issue-list">{data.items.slice(0, compact ? 3 : undefined).map(item => {
        const role = asRole(item.recipientRole);
        const identityRole = item.recipientRole === "vendor" ? "seller" : item.recipientRole === "purchaser" ? "buyer" : role === "solicitor" || role === "broker" ? role : "other";
        const { line, location } = splitPropertyAddress(item.transactionAddress);
        const href = "/agent/transactions/" + item.transactionId;
        return <li key={item.source + item.status + item.emailId}>
          <AvatarIdentity neutral people={[{ name: item.recipientName, role: role ? roleLabel(role) : "Recipient", identityRole, image: item.recipientImage }]} size={34} />
          <div><strong>{item.recipientName || "Recipient"}</strong><small>{line}{location && <>, {location}</>}</small></div>
          <div><StatusDot tone={item.status === "missing" || item.status === "deferred" ? "warning" : "danger"}
            label={item.status === "missing" ? "Missing email address" : item.status === "errored" || item.status === "failed" ? "Send failed" : item.status === "deferred" ? "Delivery deferred" : item.status === "blocked" ? "Delivery blocked" : "Email bounced"} />
            {!compact && <small>{descLine(item)}</small>}</div>
          <div className="fgae-issue-actions">
            {!compact && item.status === "errored" && item.source === "queue" && <ResendButton emailId={item.emailId} futureGlass />}
            <Link className="hw-quiet" data-t="coral" href={href}>{ctaFor(item) ?? "View file"}</Link>
          </div>
        </li>;
      })}</ul>}
  </section>;
}
