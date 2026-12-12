"use client";

// Outbox — the landing view of the Automated-emails page (upgrade phase 2).
// One chronological schedule answering "what are we sending on my behalf?":
// what went TODAY (with its delivery state), what's still to go today, then
// the next 14 days — queued sends and predicted chases merged day by day.
// Every row opens the detail drawer, INCLUDING predictions: a predicted row
// composes the real email with the same engine the send uses, so the preview
// is true to what will land. The "automation exhausted" strip closes the view:
// files where every automated chase has been sent and the step is still open.

import { useState } from "react";
import Link from "next/link";
import { splitPropertyAddress } from "@/lib/utils";
import { AvatarIdentity } from "@/components/ui/AvatarIdentity";
import { roleLabel, asRole } from "@/components/ui/RoleIcon";
import { CaretRight, EnvelopeSimple } from "@phosphor-icons/react";
import { NeutralEmpty } from "@/app/dev/components/align/hub/states";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { StatusDot } from "@/components/ui/StatusDot";
import { deliveryStatusMeta } from "./deliveryStatus";
import { Pill } from "@/components/ui/Pill";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { Tray } from "@phosphor-icons/react";
import { CompactRow, dayKey, dayLabel, rowTime } from "./EmailFeedRow";
import { pendingEmailTiming } from "@/lib/agent/automated-email-presentation";
import { nextChaseSendDay } from "@/lib/emails/working-hours";
import type { EmailRow } from "@/lib/services/automated-emails-list";
import type { UpcomingForecast } from "@/lib/services/automated-emails-upcoming";

// Predictions → feed rows, carrying the preview identity the drawer needs.
export function predictedToRows(forecast: UpcomingForecast | null, futureGlass = false): EmailRow[] {
  if (!forecast) return [];
  const out: EmailRow[] = [];
  for (const batch of forecast.predicted) {
    for (const item of batch.items) {
      const predictedTarget =
        item.kind === "client" && item.contactId
          ? ({ kind: "client", contactId: item.contactId, milestoneCode: item.milestoneCode } as const)
          : item.kind === "solicitor" && item.side
            ? ({ kind: "solicitor", side: item.side, milestoneCode: item.milestoneCode } as const)
            : undefined;
      out.push({
        id: item.id,
        source: "queue",
        emailType: item.kind === "solicitor" ? "SOLICITOR_CHASE" : "CLIENT_CHASE",
        category: "chase",
        transactionId: item.txId,
        transactionAddress: item.address,
        recipientName: futureGlass ? item.recipientName : item.recipientLabel,
        recipientRole: futureGlass ? item.recipientRole : "",
        subject: futureGlass ? item.milestoneLabel : `${item.milestoneLabel} chase`,
        status: "upcoming",
        deliveryStatus: "pending",
        scheduledFor: item.predictedFor,
        sentAt: null,
        errorAt: null,
        errorMessage: null,
        chaseNumber: item.chaseNumber,
        ...(futureGlass ? { chaseMax: item.chaseMax } : {}),
        predictedTarget,
      });
    }
  }
  return out;
}

export function OutboxView({
  futureGlass,
  sentToday,
  pending,
  forecast,
  forecastPhotos,
  snapshotAt,
  clientChasingPaused,
  selected,
  filtersActive,
  onOpen,
}: {
  futureGlass?: boolean;
  sentToday: EmailRow[];
  pending: EmailRow[];
  forecast: UpcomingForecast | null;
  forecastPhotos?: Record<string, string | null>;
  snapshotAt?: Date;
  clientChasingPaused?: boolean;
  selected?: EmailRow | null;
  filtersActive: boolean;
  onOpen: (row: EmailRow) => void;
}) {
  // Predictions can't honour the row filters (they're synthetic, composed at
  // view time) — rather than quietly showing unfiltered rows beside filtered
  // ones, they step back and say so.
  const predictedRows = filtersActive ? [] : predictedToRows(forecast, futureGlass);

  if (futureGlass) return <AutomationEmailSchedule sentToday={sentToday} queued={pending} snapshotAt={snapshotAt} clientChasingPaused={clientChasingPaused} selected={selected} estimated={predictedRows.map(row => ({ ...row, photoUrl: forecastPhotos?.[row.transactionId] }))}
    forecastAvailable={forecast !== null} filtersActive={filtersActive} truncated={forecast?.truncated} incomplete={forecast?.incomplete} onOpen={onOpen} />;

  const now = new Date();
  const todayK = dayKey(now);
  const all = [...sentToday, ...pending, ...predictedRows];

  // Group by the London day each row will actually go out on. An overdue-but-
  // unsent row belongs to the next run, never the day it originally missed — and
  // its stale time would mislead, so clamped rows show no time (screenshot
  // verification 2026-10-21). Chases run WEEKDAYS only: an overdue-or-weekend
  // chase rolls to the next send day (today if a weekday, else Monday) so it's
  // never mislabelled "Today" on a Sat/Sun (2026-10-25). Queued/other rows keep
  // the simple clamp-to-today.
  const clampedIds = new Set<string>();
  const groups = new Map<string, { label: string; rows: EmailRow[] }>();
  for (const row of all) {
    const t = rowTime(row);
    let k = dayKey(t);
    let label = dayLabel(t);
    if (row.status !== "sent") {
      if (row.category === "chase") {
        const base = t && t.getTime() > now.getTime() ? t : now;
        const send = nextChaseSendDay(base);
        const sendK = dayKey(send);
        if (sendK !== dayKey(t)) clampedIds.add(`${row.source}-${row.id}`);
        k = sendK;
        label = dayLabel(send);
      } else if (k < todayK) {
        k = todayK; label = "Today"; clampedIds.add(`${row.source}-${row.id}`);
      }
    }
    if (!groups.has(k)) groups.set(k, { label, rows: [] });
    groups.get(k)!.rows.push(row);
  }
  const ordered = Array.from(groups.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, g]) => ({
      key,
      label: g.label,
      rows: g.rows.sort((a, b) => {
        // Within a day: what already went (in send order), then what's still to come.
        const aSent = a.status === "sent" ? 0 : 1;
        const bSent = b.status === "sent" ? 0 : 1;
        if (aSent !== bSent) return aSent - bSent;
        return (rowTime(a)?.getTime() ?? 0) - (rowTime(b)?.getTime() ?? 0);
      }),
    }));

  // "Automation exhausted" strip removed (2026-10-26): chased-out steps live in
  // the Reminders work queue, where an agent actions them. Showing them here too
  // was just noise — and it surfaced stale / inactive sales (142d-old chases).
  if (ordered.length === 0) {
    return (
      <EmptyState
        icon={<Tray size={24} weight="regular" />}
        title={filtersActive ? "No matching emails" : "Nothing sent today and nothing scheduled"}
        description={filtersActive ? "Try clearing the search or filters. Predictions are hidden while filters are on." : "When an automated email sends or gets queued, it appears here."}
      />
    );
  }

  return (
    <div className="space-y-4">
      {filtersActive && (
        <p style={{ margin: 0, fontSize: 12, color: "var(--agent-text-muted)" }}>
          Predicted chases are hidden while search or filters are on. They come back when you clear them.
        </p>
      )}
      {!filtersActive && forecast?.truncated && (
        <p style={{ margin: 0, fontSize: 12, color: "var(--agent-text-muted)" }}>
          Predictions cover the first 300 files, so the schedule ahead is a floor, not a total.
        </p>
      )}

      {ordered.map((g) => {
        const sent = g.rows.filter((r) => r.status === "sent").length;
        // "To go" = real queued sends only. Predicted chases are a forecast (they
        // rolled stale overdue ones onto today and over-counted), so they're shown
        // separately as "forecast", never as confirmed today-sends. 2026-10-26.
        const toGo = g.rows.filter((r) => r.status === "pending").length;
        const forecastN = g.rows.filter((r) => r.status === "upcoming").length;
        const summary =
          g.key === todayK
            ? [sent > 0 ? `${sent} sent` : null, toGo > 0 ? `${toGo} to go` : null, forecastN > 0 ? `${forecastN} forecast` : null].filter(Boolean).join(" · ") || `${g.rows.length} emails`
            : `${g.rows.length} ${g.rows.length === 1 ? "email" : "emails"}`;
        return (
          <DayGroup
            key={g.key}
            label={g.label}
            summary={summary}
            rows={g.rows}
            clampedIds={clampedIds}
            onOpen={onOpen}
          />
        );
      })}

    </div>
  );
}

// One day of the schedule. Big days collapse past 12 rows behind a "Show all"
// control so a backlog day can't turn the Outbox into a wall (screenshot
// verification 2026-10-21). Rows clamped into Today from an overdue date show
// "next run" instead of their stale original time.
const DAY_GROUP_PREVIEW = 12;

function DayGroup({
  label, summary, rows, clampedIds, onOpen,
}: {
  label: string;
  summary: string;
  rows: EmailRow[];
  clampedIds: Set<string>;
  onOpen: (row: EmailRow) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? rows : rows.slice(0, DAY_GROUP_PREVIEW);
  return (
    <div>
      <p className="agent-eyebrow" style={{ marginBottom: 6 }}>{label} · {summary}</p>
      <div className="space-y-2">
        {visible.map((r) => (
          <CompactRow
            key={`${r.source}-${r.id}`}
            row={r}
            onOpen={onOpen}
            timeText={clampedIds.has(`${r.source}-${r.id}`) ? "next run" : undefined}
          />
        ))}
      </div>
      {rows.length > DAY_GROUP_PREVIEW && !showAll && (
        <button
          type="button"
          className="agent-btn agent-btn-sm agent-btn-ghost-bordered"
          style={{ marginTop: 6 }}
          onClick={() => setShowAll(true)}
        >
          Show all {rows.length}
        </button>
      )}
    </div>
  );
}


const slottedTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" });
const scheduleDate = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "long", year: "numeric" });

export function EmailRecipient({ name, role, image }: { name: string; role: string; image?: string | null }) {
  const identityRole = role === "purchaser" ? "buyer" : role === "vendor" ? "seller" : role === "solicitor" || role === "broker" ? role : "other";
  const knownRole = asRole(role);
  const label = knownRole ? roleLabel(knownRole) : "Recipient";
  return <div className="fgae-recipient">
    <AvatarIdentity neutral people={[{ name, role: label, image, identityRole }]} size={30} />
    <span>{name || label}</span>
  </div>;
}

export function EmailPropertyHeading({ id, address, photo }: { id: string; address: string; photo?: string | null }) {
  const { line, location } = splitPropertyAddress(address);
  return <div className="fgae-file-heading">
    <PropertyThumb photoUrl={photo} size={38} />
    <div><strong>{line}</strong>{location && <small>{location}</small>}</div>
    <Link className="hw-quiet" data-t="coral" href={`/agent/transactions/\${id}`}>View file</Link>
  </div>;
}

export function ScheduledEmailRow({ row, onOpen, pastDue, conditional, selected }: {
  row: EmailRow; onOpen: (row: EmailRow) => void; pastDue?: boolean; conditional?: boolean; selected?: boolean;
}) {
  const status = deliveryStatusMeta(row.deliveryStatus);
  const time = rowTime(row);
  const subject = row.subject.replace(row.transactionAddress, "").replace(/[\s,:;–—-]+$/, "").trim();
  return <div className="fgae-email-row" data-selected={selected || undefined}>
    <EmailRecipient name={row.recipientName} role={row.recipientRole} />
    <div className="fgae-email-reason"><strong>{subject || (row.category === "chase" ? "Follow-up" : "Property update")}</strong>
      {row.chaseNumber && <small>Chase {row.chaseNumber}{row.chaseMax ? ` of ${row.chaseMax}` : ""}</small>}</div>
    <span className="fgae-email-status">
      {row.status === "upcoming" ? <Pill size="sm" tone="muted" outline>{conditional ? "If chasing resumes" : "Estimated"}</Pill>
        : <StatusDot tone={pastDue ? "warning" : status.tone} label={pastDue ? "Still pending" : status.label} />}
      {row.status !== "upcoming" && time && <small>{slottedTime.format(new Date(time))}</small>}
    </span>
    <button type="button" className="hw-quiet fgae-inspect" data-t="coral" aria-label={`Inspect email: \${row.subject}`} aria-pressed={selected} onClick={() => onOpen(row)}>
      Inspect email <CaretRight size={13} aria-hidden />
    </button>
  </div>;
}

export function EmailDateCollection({ rows, onOpen, heading, empty, detail, pastDue, conditional, newestFirst, selected }: {
  rows: EmailRow[]; onOpen: (row: EmailRow) => void; heading: string; empty: string; detail?: string;
  pastDue?: boolean; conditional?: boolean; newestFirst?: boolean; selected?: EmailRow | null;
}) {
  const dates = new Map<string, { date: Date | null; files: Map<string, EmailRow[]> }>();
  const sorted = [...rows].sort((a, b) => (Number(rowTime(a)) - Number(rowTime(b))) * (newestFirst ? -1 : 1));
  for (const row of sorted) {
    const date = rowTime(row);
    const key = date ? dayKey(date) : "";
    if (!dates.has(key)) dates.set(key, { date, files: new Map() });
    const files = dates.get(key)!.files;
    const items = files.get(row.transactionId) ?? [];
    items.push(row);
    files.set(row.transactionId, items);
  }
  return <section className="fg-surface fgae-panel">
    <header className="fgae-section-head"><h2>{heading}</h2>{rows.length > 0 && <span>{rows.length}</span>}</header>
    {detail && <p>{detail}</p>}
    {!dates.size ? <NeutralEmpty heading={empty} text="" icon={<EnvelopeSimple size={18} />} /> : [...dates].map(([key, group]) =>
      <div key={key} className="fgae-day">
        <h3>{group.date ? scheduleDate.format(group.date) : "Date unavailable"}</h3>
        {[...group.files].map(([id, items]) => <div className="fgae-file" key={id}>
          <EmailPropertyHeading id={id} address={items[0].transactionAddress} photo={items.find(row => row.photoUrl)?.photoUrl} />
          {items.map(row => <ScheduledEmailRow key={`\${row.source}-\${row.id}`} row={row} pastDue={pastDue}
            conditional={conditional && row.emailType === "CLIENT_CHASE"} onOpen={onOpen}
            selected={selected ? selected.id === row.id && selected.source === row.source : undefined} />)}
        </div>)}
      </div>)}
  </section>;
}

export function AutomationEmailSchedule({ sentToday, queued, estimated, forecastAvailable, filtersActive, truncated, incomplete, snapshotAt, clientChasingPaused, onOpen, selected, previewPart }: {
  sentToday: EmailRow[]; queued: EmailRow[]; estimated: EmailRow[]; forecastAvailable: boolean;
  filtersActive?: boolean; truncated?: boolean; incomplete?: boolean; snapshotAt?: Date;
  previewPart?: "estimates";
  clientChasingPaused?: boolean; onOpen: (row: EmailRow) => void; selected?: EmailRow | null;
}) {
  const snapshot = snapshotAt?.getTime() ?? Date.now();
  const groups: Record<ReturnType<typeof pendingEmailTiming>, EmailRow[]> = { past: [], scheduled: [], undated: [] };
  for (const row of queued) groups[pendingEmailTiming(row.scheduledFor, snapshot)].push(row);
  const { past, scheduled: future, undated } = groups;
  const recorded = { onOpen, selected };
  const estimateEmpty = filtersActive ? "Clear filters to see estimates" : !forecastAvailable ? "Chase estimates unavailable" :
    incomplete ? "No estimates found in the files checked" : "No chases currently estimated";
  const estimates = (
    <EmailDateCollection {...recorded} heading="Chase estimates" rows={estimated} empty={estimateEmpty}
      conditional={clientChasingPaused}
      detail={clientChasingPaused ? "Client follow-ups are shown for planning if chasing resumes. All estimates depend on file progress and recipient eligibility." :
        truncated || incomplete ? "Estimates cover the files checked and depend on eligibility at the time." : "Estimates depend on eligibility when automation runs."} />
  );
  if (previewPart === "estimates") return estimates;
  return <div className="fgae-main">
    <EmailDateCollection {...recorded} heading="Scheduled dispatches" rows={future} empty="No upcoming dispatches in this view" />
    {estimates}
    {past.length > 0 && <EmailDateCollection {...recorded} heading="Past scheduled time" rows={past} newestFirst pastDue
      empty="No past-dated pending emails" detail="These emails are still pending after their scheduled time. No failure is recorded for these entries." />}
    {undated.length > 0 && <EmailDateCollection {...recorded} heading="Pending with no scheduled time" rows={undated} empty="" />}
    <EmailDateCollection {...recorded} heading="Sent today" rows={sentToday} newestFirst empty="No sent emails listed for today" />
  </div>;
}
