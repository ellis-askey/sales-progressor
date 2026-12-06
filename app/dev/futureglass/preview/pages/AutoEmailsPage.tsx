"use client";

// Automated emails — the ops console. Faithful to the real /agent/automated-emails:
// the chase + notification stream the platform sends on the agency's behalf,
// split into Schedule / History / Problems / Insights, each row opening a detail
// with a rendered preview. The rows are DERIVED in memory from the reminder
// queue and the activity feed — nothing is ever sent or cancelled; "Send now"
// and "Cancel" only nudge the contextual top bar and close.

import { useMemo, useState } from "react";
import { EnvelopeSimple, ArrowClockwise, Tray } from "@phosphor-icons/react";
import { usePreview } from "../state/preview-context";
import { displayAddress, type PropertyFile, type Reminder, type ActivityItem } from "../data/fixtures";
import { SxSegmented } from "../../studio/primitives";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { PkPageHead, PkSection, PkCard, PkStat, PkPill, PkEmpty, PxBtn, fmtRelative } from "../kit/PageKit";

type EmailStatus = "delivered" | "sent" | "pending" | "deferred" | "bounced" | "errored";
type RecipientRole = "vendor" | "purchaser" | "solicitor";
type EmailCategory = "chase" | "notification";
type EmailRow = {
  id: string;
  fileId: string;
  subject: string;
  recipientRole: RecipientRole;
  recipientName: string;
  category: EmailCategory;
  status: EmailStatus;
  scheduledFor: string | null;
  sentAt: string | null;
  body: string;
};

type TabId = "schedule" | "history" | "problems" | "insights";
const TABS: { value: TabId; label: string }[] = [
  { value: "schedule", label: "Schedule" },
  { value: "history", label: "History" },
  { value: "problems", label: "Problems" },
  { value: "insights", label: "Insights" },
];

const STATUS_LABEL: Record<EmailStatus, string> = {
  delivered: "Delivered", sent: "Sent", pending: "Scheduled", deferred: "Deferred", bounced: "Bounced", errored: "Errored",
};
const STATUS_TONE: Record<EmailStatus, "ok" | "info" | "neutral" | "warn" | "risk"> = {
  delivered: "ok", sent: "info", pending: "neutral", deferred: "warn", bounced: "risk", errored: "risk",
};
// Plain colours used inside the portalled drawer, where the .sx token scope does
// not reach. These read on the drawer's own light/dark surface.
const STATUS_HEX: Record<EmailStatus, string> = {
  delivered: "#0f7a4f", sent: "#2f6cae", pending: "#8a8782", deferred: "#b7791f", bounced: "#c0392b", errored: "#c0392b",
};
const roleLabel = (r: RecipientRole) => (r === "vendor" ? "Seller" : r === "purchaser" ? "Buyer" : "Solicitor");

function recipientName(f: PropertyFile, role: RecipientRole, side: "vendor" | "purchaser"): string {
  if (role === "solicitor") {
    return (side === "vendor" ? f.solicitors.vendorContact ?? f.solicitors.vendorFirm : f.solicitors.purchaserContact ?? f.solicitors.purchaserFirm) ?? "The solicitor";
  }
  return (role === "vendor" ? f.vendors[0]?.name : f.purchasers[0]?.name) ?? "The client";
}

function chaseBody(f: PropertyFile, r: Reminder): string {
  const who = r.responsible === "solicitor" ? "the other side's solicitor" : "you";
  return `We're following up on "${r.name}" for the sale at ${displayAddress(f)}. It's currently with ${who}, and we'll keep chasing until it's confirmed. We'll let you know as soon as it moves.`;
}
function notifBody(f: PropertyFile, title: string): string {
  return `We wanted to update you on your sale at ${displayAddress(f)}. ${title}. You can see the full picture any time on your portal, and we'll be in touch as the next steps complete.`;
}

export function AutoEmailsPage() {
  const p = usePreview();
  const [tab, setTab] = useState<TabId>("schedule");
  const [selected, setSelected] = useState<EmailRow | null>(null);

  const rows = useMemo<EmailRow[]>(() => {
    const out: EmailRow[] = [];
    // Chase emails — one per outstanding reminder on an active file.
    p.reminders.forEach((r) => {
      const f = p.fileById(r.fileId);
      if (!f) return;
      const role: RecipientRole = r.responsible === "solicitor" ? "solicitor" : r.side;
      const status: EmailStatus = r.snoozedUntil ? "deferred" : r.state === "escalated" ? "bounced" : r.state === "overdue" ? "errored" : "pending";
      out.push({
        id: `em-${r.id}`,
        fileId: r.fileId,
        subject: `Chase: ${r.name}`,
        recipientRole: role,
        recipientName: recipientName(f, role, r.side),
        category: "chase",
        status,
        scheduledFor: r.due,
        sentAt: null,
        body: chaseBody(f, r),
      });
    });
    // Notification emails — derived from what's happened in the feed.
    p.activity
      .filter((a: ActivityItem) => a.kind === "milestone" || a.kind === "update")
      .slice(0, 30)
      .forEach((a, i) => {
        const f = p.fileById(a.fileId);
        if (!f) return;
        const side: "vendor" | "purchaser" = a.side === "vendor" ? "vendor" : "purchaser";
        const status: EmailStatus = i % 2 === 0 ? "delivered" : "sent";
        const subject = a.kind === "milestone" ? `Update: ${a.title.replace(/ completed$/, "")}` : "Progress update";
        out.push({
          id: `em-${a.id}`,
          fileId: a.fileId,
          subject,
          recipientRole: side,
          recipientName: recipientName(f, side, side),
          category: "notification",
          status,
          scheduledFor: null,
          sentAt: a.at,
          body: notifBody(f, a.body ?? a.title),
        });
      });
    return out;
  }, [p]);

  const counts = useMemo(() => ({
    pending: rows.filter((r) => r.status === "pending").length,
    sent7: rows.filter((r) => r.status === "delivered" || r.status === "sent").length,
    errored: rows.filter((r) => r.status === "bounced" || r.status === "errored").length,
  }), [rows]);

  const shown = useMemo(() => rows.filter((r) => {
    if (tab === "schedule") return r.status === "pending";
    if (tab === "history") return r.status === "delivered" || r.status === "sent";
    if (tab === "problems") return r.status === "bounced" || r.status === "errored" || r.status === "deferred";
    return false;
  }), [rows, tab]);

  if (p.files.length === 0) {
    return (
      <div className="px-enter">
        <PkPageHead eyebrow="On your behalf" title="Automated emails" sub="Chase and notification emails the platform sends for you, with every delivery tracked." />
        <PkCard soft>
          <PkEmpty
            icon={<EnvelopeSimple size={22} />}
            title="No automated emails yet"
            desc="Once you add a sale, we send chases and client notifications for you, and you'll see every one here with its delivery state."
            action={<PxBtn variant="primary" onClick={() => p.navigate("newsale")}>Add your first sale</PxBtn>}
          />
        </PkCard>
      </div>
    );
  }

  return (
    <div className="px-enter-stagger">
      <PkPageHead
        eyebrow="On your behalf"
        title="Automated emails"
        sub="The chase and notification emails we send for you, with every delivery tracked."
        actions={<PxBtn variant="secondary" icon={<ArrowClockwise size={15} />} onClick={() => p.bar.triggers.background()}>Refresh</PxBtn>}
      />

      <PkSection>
        <div className="pk-grid pk-cols-3">
          <PkCard><PkStat value={counts.pending} label="Scheduled to go" /></PkCard>
          <PkCard><PkStat value={counts.sent7} label="Sent in the last 7 days" /></PkCard>
          <PkCard><PkStat value={counts.errored} label="Need attention" /></PkCard>
        </div>
      </PkSection>

      <PkSection>
        <div style={{ marginBottom: 14 }}>
          <SxSegmented value={tab} onChange={(v) => setTab(v)} options={TABS} />
        </div>

        {tab === "insights" ? (
          <InsightsPanel rows={rows} />
        ) : shown.length === 0 ? (
          <PkCard soft>
            <PkEmpty icon={<Tray size={22} />} title={emptyTitle(tab)} desc={emptyDesc(tab)} />
          </PkCard>
        ) : (
          <PkCard soft>
            <div className="pk-rows">
              {shown.map((r) => <EmailListRow key={r.id} r={r} onOpen={() => setSelected(r)} />)}
            </div>
          </PkCard>
        )}
      </PkSection>

      {selected && <EmailDetail row={selected} onClose={() => setSelected(null)} onSend={() => { p.bar.triggers.send(); setSelected(null); }} />}
    </div>
  );
}

function EmailListRow({ r, onOpen }: { r: EmailRow; onOpen: () => void }) {
  const p = usePreview();
  const f = p.fileById(r.fileId);
  const when = r.scheduledFor ? `Scheduled ${fmtRelative(r.scheduledFor)}` : r.sentAt ? fmtRelative(r.sentAt) : "—";
  return (
    <div className="pk-row" data-interactive="true" style={{ alignItems: "flex-start" }} onClick={onOpen}>
      <span className="pk-dot" style={{ marginTop: 7, background: `var(--sx-${r.category === "chase" ? "warn" : "info"})` }} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="pk-addr" style={{ fontSize: 13.5 }}>{r.subject}</span>
          <PkPill tone="neutral">{r.category === "chase" ? "Chase" : "Notification"}</PkPill>
        </div>
        <div className="pk-metaline" style={{ marginTop: 2 }}>
          <span>{roleLabel(r.recipientRole)}: {r.recipientName}</span>
          <span>{f ? f.line1 : "—"}</span>
          <span>{when}</span>
        </div>
      </div>
      <PkPill tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</PkPill>
    </div>
  );
}

function InsightsPanel({ rows }: { rows: EmailRow[] }) {
  const delivered = rows.filter((r) => r.status === "delivered").length;
  const sentTotal = rows.filter((r) => r.status === "delivered" || r.status === "sent").length;
  const problems = rows.filter((r) => r.status === "bounced" || r.status === "errored" || r.status === "deferred").length;
  const chases = rows.filter((r) => r.category === "chase").length;
  const notifs = rows.filter((r) => r.category === "notification").length;
  const rate = sentTotal ? Math.round((delivered / sentTotal) * 100) : 0;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div className="pk-grid pk-cols-3">
        <PkCard><PkStat value={`${rate}%`} label="Delivery rate" /></PkCard>
        <PkCard><PkStat value={sentTotal} label="Delivered or sent" /></PkCard>
        <PkCard><PkStat value={problems} label="Bounced, deferred or errored" /></PkCard>
      </div>
      <PkCard pad>
        <div className="pk-card-title" style={{ marginBottom: 12 }}>By type</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <InsightBar label="Chases" value={chases} total={rows.length} tone="var(--sx-warn)" />
          <InsightBar label="Notifications" value={notifs} total={rows.length} tone="var(--sx-info)" />
        </div>
      </PkCard>
    </div>
  );
}

function InsightBar({ label, value, total, tone }: { label: string; value: number; total: number; tone: string }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
        <span className="pk-metaline" style={{ color: "var(--sx-text)" }}>{label}</span>
        <span className="pk-stat-label" style={{ fontVariantNumeric: "tabular-nums" }}>{value}</span>
      </div>
      <div style={{ height: 8, borderRadius: 999, background: "var(--sx-sunken)", overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: tone }} />
      </div>
    </div>
  );
}

function emptyTitle(tab: TabId): string {
  return tab === "schedule" ? "Nothing scheduled" : tab === "history" ? "Nothing sent in this period" : "No problems";
}
function emptyDesc(tab: TabId): string {
  return tab === "schedule"
    ? "There are no chases or notifications queued to go right now."
    : tab === "history"
      ? "Delivered and sent emails appear here as they go out."
      : "Everything sent is delivered or still in transit.";
}

function EmailDetail({ row, onClose, onSend }: { row: EmailRow; onClose: () => void; onSend: () => void }) {
  const p = usePreview();
  const f = p.fileById(row.fileId);
  const when = row.scheduledFor ? `Scheduled ${fmtRelative(row.scheduledFor)}` : row.sentAt ? `Sent ${fmtRelative(row.sentAt)}` : "—";
  const canSend = row.status === "pending" || row.status === "deferred";
  return (
    <GlassDrawer
      open
      mode="side"
      title={row.subject}
      subtitle={f ? displayAddress(f) : undefined}
      onClose={onClose}
      footer={
        <div style={{ display: "flex", gap: 8, width: "100%", justifyContent: "flex-end" }}>
          <PxBtn variant="tertiary" onClick={onClose}>Cancel</PxBtn>
          <PxBtn variant="primary" icon={<EnvelopeSimple size={15} />} onClick={onSend} disabled={!canSend}>Send now</PxBtn>
        </div>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 16, fontFamily: "var(--font-geist-sans), system-ui, sans-serif" }}>
        <DetailRow label="Recipient" value={`${roleLabel(row.recipientRole)} · ${row.recipientName}`} />
        <DetailRow label="Type" value={row.category === "chase" ? "Chase" : "Client notification"} />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <span style={{ fontSize: 12, color: "var(--agent-text-muted)" }}>Delivery</span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, fontWeight: 560, color: STATUS_HEX[row.status] }}>
            <span style={{ width: 8, height: 8, borderRadius: 999, background: STATUS_HEX[row.status] }} />
            {STATUS_LABEL[row.status]}
          </span>
        </div>
        <DetailRow label="Timing" value={when} />
        <div>
          <div style={{ fontSize: 12, color: "var(--agent-text-muted)", marginBottom: 8 }}>Preview</div>
          <div style={{ border: "1px solid var(--agent-border-subtle)", borderRadius: 12, padding: 16, lineHeight: 1.55 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--agent-text-primary)", marginBottom: 2 }}>{row.subject}</div>
            <div style={{ fontSize: 12, color: "var(--agent-text-muted)", marginBottom: 12 }}>To {row.recipientName}</div>
            <p style={{ fontSize: 13, color: "var(--agent-text-primary)", margin: 0 }}>Dear {row.recipientName.split(" ")[0]},</p>
            <p style={{ fontSize: 13, color: "var(--agent-text-primary)", margin: "10px 0 0" }}>{row.body}</p>
            <p style={{ fontSize: 13, color: "var(--agent-text-primary)", margin: "14px 0 0" }}>Kind regards,<br />Horizon Residential</p>
          </div>
        </div>
      </div>
    </GlassDrawer>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12 }}>
      <span style={{ fontSize: 12, color: "var(--agent-text-muted)" }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 540, color: "var(--agent-text-primary)", textAlign: "right" }}>{value}</span>
    </div>
  );
}
