"use client";

// Shared feed-row primitives for the Automated-emails page (upgrade phase 2):
// ONE row component and ONE category chip, used by the Outbox, History and
// Problems views alike — previously the chip existed twice (one canonical Pill,
// one hand-coloured copy) and the row lived privately inside the list view.

import { Pill } from "@/components/ui/Pill";
import { GlassCard } from "@/components/glass/GlassCard";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { ContactAvatar } from "@/components/ui/Avatar";
import { StatusDot } from "@/components/ui/StatusDot";
import { asRole, roleLabel } from "@/components/ui/RoleIcon";
import { deliveryStatusMeta } from "./deliveryStatus";
import type { EmailRow } from "@/lib/services/automated-emails-list";

function splitAddress(a: string): { line: string; location: string } {
  const i = a.indexOf(",");
  return i < 0 ? { line: a, location: "" } : { line: a.slice(0, i).trim(), location: a.slice(i + 1).trim() };
}

export const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/London" });

export function dayKey(d: Date | null | undefined): string {
  if (!d) return "no-date";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
export function dayLabel(d: Date | null | undefined): string {
  if (!d) return "No date";
  const k = dayKey(d);
  if (k === dayKey(new Date())) return "Today";
  if (k === dayKey(new Date(Date.now() - 86400000))) return "Yesterday";
  if (k === dayKey(new Date(Date.now() + 86400000))) return "Tomorrow";
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}
export function timeLabel(d: Date | null | undefined): string {
  if (!d) return "";
  return timeFmt.format(d);
}
export function rowTime(row: EmailRow): Date | null {
  return row.status === "pending" || row.status === "upcoming" ? row.scheduledFor : row.status === "errored" ? (row.errorAt ?? row.sentAt) : row.sentAt;
}

export function groupByDay(rows: EmailRow[]): { key: string; label: string; rows: EmailRow[] }[] {
  const groups = new Map<string, { label: string; rows: EmailRow[] }>();
  for (const r of rows) {
    const d = rowTime(r);
    const k = dayKey(d);
    if (!groups.has(k)) groups.set(k, { label: dayLabel(d), rows: [] });
    groups.get(k)!.rows.push(r);
  }
  return Array.from(groups.entries()).map(([key, g]) => ({ key, label: g.label, rows: g.rows }));
}

// The ONE category chip — canonical Pill, sentence-case, de-tinted: a tone dot +
// outline (no soft fill wash), warning for chases, info for notifications.
export function CategoryChip({ category }: { category: "chase" | "notification" }) {
  return (
    <Pill tone={category === "chase" ? "warning" : "info"} size="sm" dot outline style={{ flexShrink: 0 }}>
      {category === "chase" ? "Chase" : "Notification"}
    </Pill>
  );
}

// One email as a glass card, matching the By-sale cockpit rows: property photo +
// address title, the recipient on a role-tinted ContactAvatar, a quiet category
// dot (warning = chase, info = notification), the delivery state and the time.
// The whole card is the control — clicking (or Enter/Space) opens the detail
// drawer, which shows the exact email byte-for-byte. Predicted rows (status
// "upcoming") wear a "Predicted" pill + a soft dashed edge so they never read as
// a real sent record. Responsive: the file identity holds the top line and the
// recipient + status wrap beneath it on narrow screens.
export function CompactRow({ row, onOpen, timeText }: { row: EmailRow; onOpen: (row: EmailRow) => void; timeText?: string }) {
  const meta = deliveryStatusMeta(row.deliveryStatus);
  const role = asRole(row.recipientRole);
  const t = rowTime(row);
  const predicted = row.status === "upcoming";
  const { line, location } = splitAddress(row.transactionAddress);
  const open = () => onOpen(row);
  return (
    <GlassCard
      glassId="auto-feed-row"
      label="Automated emails · feed row"
      className="agent-hover-row"
      style={{ borderRadius: 14, ...(predicted ? { borderStyle: "dashed" as const } : {}) }}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={open}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } }}
        aria-label={`Open email: ${row.subject}`}
        style={{ padding: "10px 14px", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", cursor: "pointer", opacity: predicted ? 0.92 : 1 }}
      >
        {/* File identity — photo + address title + subject line. */}
        <PropertyThumb photoUrl={row.photoUrl ?? null} size={40} />
        <div style={{ minWidth: 0, flex: "1 1 220px" }}>
          <span style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
            <span aria-hidden style={{ width: 7, height: 7, borderRadius: 999, flexShrink: 0, background: row.category === "chase" ? "var(--agent-warning)" : "var(--agent-info)" }} />
            <span style={{ fontSize: 13.5, fontWeight: 500, color: "var(--agent-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{line}</span>
            {location && <span style={{ fontSize: 12, color: "var(--agent-text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0, flexShrink: 2 }}>{location}</span>}
          </span>
          <span style={{ display: "block", fontSize: 12, color: "var(--agent-text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginTop: 2 }}>
            {row.subject}
            {row.bundleCount && row.bundleCount > 1 && (
              <span style={{ color: "var(--agent-text-muted)" }}> · +{row.bundleCount - 1} more update{row.bundleCount - 1 === 1 ? "" : "s"}</span>
            )}
          </span>
        </div>
        {/* Recipient — role-tinted avatar + name, like the cockpit. */}
        <span style={{ display: "inline-flex", alignItems: "center", gap: 9, minWidth: 0, flex: "0 1 auto" }}>
          <ContactAvatar contact={{ name: row.recipientName || "?", roleType: row.recipientRole || undefined }} size={28} />
          <span style={{ display: "flex", flexDirection: "column", minWidth: 0, lineHeight: 1.25 }}>
            <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--agent-text-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.recipientName}</span>
            {role && <span style={{ fontSize: 11, color: "var(--agent-text-muted)" }}>{roleLabel(role)}</span>}
          </span>
        </span>
        {/* Status + time. */}
        <span style={{ display: "inline-flex", alignItems: "center", gap: 10, flexShrink: 0, marginLeft: "auto" }}>
          {predicted ? (
            <>
              {row.chaseNumber ? <span style={{ fontSize: 11, color: "var(--agent-text-muted)" }}>chase {row.chaseNumber}</span> : null}
              <Pill tone="muted" size="sm" outline>Predicted</Pill>
            </>
          ) : (
            <StatusDot tone={meta.tone} label={meta.label} />
          )}
          <span style={{ fontSize: 11, color: "var(--agent-text-muted)", fontVariantNumeric: "tabular-nums", minWidth: 42, textAlign: "right" }}>{timeText ?? timeLabel(t)}</span>
        </span>
      </div>
    </GlassCard>
  );
}
