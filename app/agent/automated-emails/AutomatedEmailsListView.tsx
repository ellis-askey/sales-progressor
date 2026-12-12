"use client";

// Client view for the automated emails page (upgrade phase 2) — four sections:
//   Outbox   — the landing schedule: sent today, still to go, next 14 days
//              (queued + predicted, with true-to-send previews for predictions).
//   History  — everything sent in the last 30 days, grouped by day.
//   Problems — the ONE unified problems list (same number as the banner),
//              led by missing-email setup gaps.
//   Insights — per-file coverage, chase performance and email health.
//
// Toolbar: search + filters (type, recipient, delivery state, from-date), all
// URL-driven and applied server-side (permission-safe). Director "All agency /
// Mine only" pill + file-filter pill. Rows open the EmailDetailDrawer. All
// state lives in the URL so deep-links and the back button work.

import { CollectionFilterGroup, CollectionFilterMenu } from "@/components/ui/CollectionMenus";
import { Checkbox as FilterCheckbox } from "@/components/ui/Checkbox";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { EmailRow } from "@/lib/services/automated-emails-list";
import { EmailDetailDrawer } from "@/components/automated-emails/EmailDetailDrawer";
import { ErrorState } from "@/app/dev/components/align/hub/states";
import { OutboxView, predictedToRows, EmailDateCollection } from "@/components/automated-emails/OutboxView";
import { FilesView } from "@/components/automated-emails/FilesView";
import { ChasePerformanceView } from "@/components/automated-emails/ChasePerformanceView";
import { EmailHealthView } from "@/components/automated-emails/EmailHealthView";
import { CompactRow, groupByDay } from "@/components/automated-emails/EmailFeedRow";
import type { UpcomingForecast } from "@/lib/services/automated-emails-upcoming";
import type { FileAutomationRow } from "@/lib/services/automated-emails-coverage";
import type { ChasePerformance, EmailHealth } from "@/lib/services/automated-emails-analytics";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { pendingEmailTiming } from "@/lib/agent/automated-email-presentation";
import { SearchField } from "@/components/ui/SearchField";
import { DateField } from "@/components/ui/DateField";
import { Tray, ChartLineUp, EnvelopeSimple, FolderOpen, DownloadSimple } from "@phosphor-icons/react";
import { Pill } from "@/components/ui/Pill";
import { GlassTabs } from "@/components/ui/GlassTabs";
import { FeedRowShell } from "@/components/ui/FeedRowShell";
import { MultiSelectDropdown } from "@/components/ui/MultiSelectDropdown";
import { asRole, roleLabel } from "@/components/ui/RoleIcon";
import { AutomationIssues } from "@/components/automated-emails/NeedsAttentionPanel";
import { FutureGlassSales } from "@/components/automated-emails/FutureGlassSales";
import type { NeedsAttention } from "@/lib/services/automated-emails-overview";
import { BySaleView } from "@/components/automated-emails/BySaleView";
import type { Cockpit } from "@/lib/services/automated-emails-cockpit";

export type FeedTab = "sale" | "outbox" | "history" | "problems" | "insights";

type Props = {
  futureGlass?: boolean;
  snapshotAt?: Date;
  clientChasingPaused?: boolean;
  rows: EmailRow[];            // the active feed: outbox → queued, history → sent, problems → problem emails
  sentTodayRows: EmailRow[];   // outbox only — what actually went today
  counts: { pending: number; sentLast7d: number; sentLast30d: number; errored: number };
  tab: FeedTab;
  // The "By sale" cockpit (internal-only). showBySale gates the tab; cockpit is
  // the assembled data, present only on the sale tab.
  cockpit?: Cockpit | null;
  showBySale?: boolean;
  mineOnly: boolean;
  fileId?: string;
  fileLabel: string | null;
  showMineToggle: boolean;
  hasMore: boolean;
  // ONE problems number (truth pass): the Problems tab wears the same figure
  // as the banner and the Needs-attention panel.
  needsTotal: number;
  needs?: NeedsAttention | null;
  // Missing-email setup gaps — not email rows, so the Problems tab renders
  // them as their own strip above the problem emails.
  missingItems: { id: string; name: string; role: string; transactionId: string; address: string }[];
  forecast?: UpcomingForecast | null;
  forecastPhotos?: Record<string, string | null>;
  fileRows?: FileAutomationRow[] | null;
  chasePerformance?: ChasePerformance | null;
  emailHealth?: EmailHealth | null;
};

// "By sale" is prepended only for internal staff (showBySale).
const BASE_TABS: { value: FeedTab; label: string }[] = [
  { value: "outbox", label: "Schedule" },
  { value: "history", label: "History (30d)" },
  { value: "problems", label: "Problems" },
  { value: "insights", label: "Insights" },
];

// The CSV export route keeps the original view vocabulary.
const EXPORT_TAB: Record<FeedTab, string> = {
  sale: "pending",
  outbox: "pending",
  history: "sent",
  problems: "errored",
  insights: "files",
};

const ROLE_OPTIONS = [
  { value: "", label: "All recipients" },
  { value: "vendor", label: "Seller" },
  { value: "purchaser", label: "Buyer" },
  { value: "solicitor", label: "Solicitor" },
  { value: "broker", label: "Broker" },
];
const STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "delivered", label: "Delivered" },
  { value: "sent", label: "Sent" },
  { value: "pending", label: "Pending" },
  { value: "deferred", label: "Deferred" },
  { value: "bounced", label: "Bounced" },
  { value: "blocked", label: "Blocked" },
  { value: "errored", label: "Errored" },
];
const CATEGORY_OPTIONS = [
  { value: "", label: "All types" },
  { value: "chase", label: "Chase" },
  { value: "notification", label: "Notification" },
];
// Multi-select option sets (drop the "All" sentinel — the empty selection IS
// "all", shown as the placeholder on the dropdown trigger).
const CATEGORY_MULTI = CATEGORY_OPTIONS.filter((o) => o.value);
const ROLE_MULTI = ROLE_OPTIONS.filter((o) => o.value);
const STATUS_MULTI = STATUS_OPTIONS.filter((o) => o.value);
const FILTER_KEYS = ["q", "category", "role", "status", "from"];
// A uniform control height so the search, the three filter dropdowns, the date
// field and Export all sit level in the toolbar.
const TOOLBAR_H = 40;

export function AutomationChecklistFilters({ futureGlass, cats, roles, statuses, onCategory, onRole, onStatus }: {
  futureGlass?: boolean; cats: string[]; roles: string[]; statuses: string[];
  onCategory: (value: string[]) => void; onRole: (value: string[]) => void; onStatus: (value: string[]) => void;
}) {
  if (futureGlass) {
    const groups = [
      { title: "Email type", label: "All types", options: CATEGORY_MULTI, value: cats, change: onCategory },
      { title: "Recipient role", label: "All recipients", options: ROLE_MULTI, value: roles, change: onRole },
      { title: "Delivery status", label: "All statuses", options: STATUS_MULTI, value: statuses, change: onStatus },
    ];
    return <>{groups.map(({ title, label, options, value, change }) => <CollectionFilterMenu key={title}
      title={title} label={label} count={value.length} onClear={() => change([])}>
      <CollectionFilterGroup>{options.map(option => <FilterCheckbox key={option.value} label={option.label} checked={value.includes(option.value)}
        onChange={checked => change(checked ? [...value, option.value] : value.filter(item => item !== option.value))} />)}</CollectionFilterGroup>
    </CollectionFilterMenu>)}</>;
  }
  return <>
      <span style={{ flex: "0 1 auto", minWidth: 150 }}>
        <MultiSelectDropdown futureGlass={futureGlass} placeholder="All types" ariaLabel="Email type" options={CATEGORY_MULTI} value={cats} onChange={onCategory} height={TOOLBAR_H} minWidth={150} menuWidth={210} />
      </span>
      <span style={{ flex: "0 1 auto", minWidth: 160 }}>
        <MultiSelectDropdown futureGlass={futureGlass} placeholder="All recipients" ariaLabel="Recipient role" options={ROLE_MULTI} value={roles} onChange={onRole} height={TOOLBAR_H} minWidth={160} menuWidth={210} />
      </span>
      <span style={{ flex: "0 1 auto", minWidth: 150 }}>
        <MultiSelectDropdown futureGlass={futureGlass} placeholder="All statuses" ariaLabel="Delivery status" options={STATUS_MULTI} value={statuses} onChange={onStatus} height={TOOLBAR_H} minWidth={150} menuWidth={210} />
      </span>
  </>;
}

export function AutomationToolbar({
  futureGlass, searchDraft, onSubmit, onSearch, cats, roles, statuses, from, anyFilter,
  onCategory, onRole, onStatus, onDate, onClear, exportUrl,
}: {
  futureGlass?: boolean; searchDraft: string; onSubmit: () => void; onSearch: (value: string) => void;
  cats: string[]; roles: string[]; statuses: string[]; from: string; anyFilter: boolean;
  onCategory: (value: string[]) => void; onRole: (value: string[]) => void; onStatus: (value: string[]) => void;
  onDate: (value: string) => void; onClear: () => void; exportUrl: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2" data-fg-form={futureGlass ? "" : undefined}>
      <form
        onSubmit={(e) => { e.preventDefault(); onSubmit(); }}
        style={{ flex: "1 1 220px", minWidth: 0, display: "flex", gap: 6 }}
      >
        {futureGlass ? <SearchField futureGlass value={searchDraft} onChange={onSearch}
          ariaLabel="Search emails" placeholder="Search address, recipient or subject" /> : <input
          type="search"
          className="agent-input"
          placeholder="Search address, recipient, email, subject"
          value={searchDraft}
          onChange={(e) => onSearch(e.target.value)}
          aria-label="Search emails"
          style={{ flex: 1, minWidth: 0, height: TOOLBAR_H, fontSize: 13.5 }}
        />}
      </form>
      {/* Canonical multi-select filters — each a checklist dropdown; an empty
          selection means "all". The whole bar sits at one height (TOOLBAR_H). */}
      <AutomationChecklistFilters futureGlass={futureGlass} cats={cats} roles={roles} statuses={statuses}
        onCategory={onCategory} onRole={onRole} onStatus={onStatus} />
      <DateField className="agent-input" aria-label="From date" value={from} onChange={(e) => onDate(e.target.value)} style={{ width: 160, flex: "0 1 auto", height: TOOLBAR_H }} />
      {anyFilter && (
        <button type="button" className={futureGlass ? "hw-quiet" : "agent-link agent-link-muted"} data-t={futureGlass ? "coral" : undefined} style={{ fontSize: 12 }} onClick={onClear}>
          Clear filters
        </button>
      )}
      <AutomationExportAction href={exportUrl} futureGlass={futureGlass} alignEnd />
    </div>
  );
}

export function AutomationExportAction({ href, futureGlass, alignEnd = false }: {
  href: string; futureGlass?: boolean; alignEnd?: boolean;
}) {
  return <a
    href={href}
    download
    className={futureGlass ? "hw-quiet" : "agent-btn agent-btn-ghost-bordered autoemails-export"}
    data-t={futureGlass ? "coral" : undefined}
    style={{ marginLeft: alignEnd ? "auto" : undefined, gap: 6, textDecoration: "none", height: TOOLBAR_H, display: "inline-flex", alignItems: "center" }}
    aria-label="Export current view as CSV"
  >
    <DownloadSimple size={14} weight="bold" aria-hidden />
    Export
  </a>;
}

export function AutomationInsightPanel({ title, futureGlass, children }: {
  title: string; futureGlass?: boolean; children: React.ReactNode;
}) {
  return <section className={futureGlass ? "fg-surface fgae-panel" : undefined}>
    {futureGlass ? <h2>{title}</h2> : <p className="agent-eyebrow" style={{ marginBottom: 8 }}>{title}</p>}
    {children}
  </section>;
}

// Every countable tab shows its number on every load.
function countForTab(t: FeedTab, counts: Props["counts"], needsTotal: number, forecast?: UpcomingForecast | null): number | null {
  if (t === "outbox") return counts.pending + (forecast?.predictedTotal ?? 0);
  if (t === "history") return counts.sentLast30d;
  if (t === "problems") return needsTotal;
  return null; // insights
}

export function AutomatedEmailsListView(props: Props) {
  const { futureGlass, rows, sentTodayRows, counts, tab, cockpit, showBySale, mineOnly, fileId, fileLabel, showMineToggle, hasMore, needsTotal, missingItems, forecast, fileRows, chasePerformance, emailHealth } = props;
  const TABS = showBySale ? [{ value: "sale" as FeedTab, label: "By sale" }, ...BASE_TABS] : BASE_TABS;
  const router = useRouter();
  const searchParams = useSearchParams();
  const [selected, setSelected] = useState<EmailRow | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    if (!futureGlass || !root.current) return;
    const observer = new ResizeObserver(([entry]) => setWide(entry.contentRect.width >= 1120));
    observer.observe(root.current);
    return () => observer.disconnect();
  }, [futureGlass]);
  useEffect(() => { if (futureGlass) setSelected(null); }, [tab, futureGlass]);
  const [searchDraft, setSearchDraft] = useState(searchParams.get("q") ?? "");

  const current = {
    q: searchParams.get("q") ?? "",
    from: searchParams.get("from") ?? "",
    limit: searchParams.get("limit") ?? "",
  };
  // Multi-select values are comma-joined in the URL.
  const toArr = (k: string) => searchParams.get(k)?.split(",").filter(Boolean) ?? [];
  const cats = toArr("category");
  const roles = toArr("role");
  const statuses = toArr("status");
  const anyFilter = FILTER_KEYS.some((k) => searchParams.get(k));

  // Build an href from the current params with overrides applied. Changing a
  // tab or filter resets the "load more" page size.
  function hrefWith(overrides: Record<string, string | null>, resetLimit = true): string {
    const p = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(overrides)) {
      if (v === null || v === "") p.delete(k); else p.set(k, v);
    }
    if (resetLimit && !("limit" in overrides)) p.delete("limit");
    return `/agent/automated-emails?${p.toString()}`;
  }
  const go = (overrides: Record<string, string | null>) => router.push(hrefWith(overrides));

  // Export the current view (tab + filters) as CSV via the scope-safe route.
  function exportHref(): string {
    const p = new URLSearchParams(searchParams.toString());
    p.set("tab", EXPORT_TAB[tab]);
    p.delete("limit");
    return `/api/agent/automated-emails/export?${p.toString()}`;
  }

  const grouped = useMemo(() => (tab === "history" || tab === "problems" ? groupByDay(rows) : null), [rows, tab]);

  const inspectionSnapshot = props.snapshotAt?.getTime() ?? Date.now();
  const previewRows = futureGlass && selected ? (
    tab === "outbox" ? [...rows, ...(!anyFilter ? predictedToRows(forecast ?? null, true) : []), ...sentTodayRows]
      .filter(row => row.status === selected.status && (row.status !== "pending" || pendingEmailTiming(row.scheduledFor, inspectionSnapshot) === pendingEmailTiming(selected.scheduledFor, inspectionSnapshot)))
      .sort((a, b) => Number(a.scheduledFor ?? a.sentAt) - Number(b.scheduledFor ?? b.sentAt))
      : tab === "sale" ? predictedToRows(forecast ?? null, true) : rows
  ) : [];
  const previewIndex = previewRows.findIndex(row => row.id === selected?.id && row.source === selected?.source);
  const previewNavigation = previewIndex < 0 || previewRows.length < 2 ? undefined : {
    position: previewIndex + 1,
    total: previewRows.length,
    previous: previewIndex > 0 ? () => setSelected(previewRows[previewIndex - 1]) : undefined,
    next: previewIndex < previewRows.length - 1 ? () => setSelected(previewRows[previewIndex + 1]) : undefined,
  };

  return (
    <div className={futureGlass ? "fgae-feed" : "space-y-3"} ref={root}>
      <div className={futureGlass && wide && selected ? "fgae-inspecting" : undefined}>
      <div className={futureGlass ? "fgae-feed-content" : "space-y-3"}>
      {/* Tabs — canonical GlassTabs: a glass segmented track whose selected chip
          sits on an elevated surface, each count riding as a CountBadge. */}
      {!futureGlass && <GlassTabs
        tabs={TABS.map((t) => ({ value: t.value, label: t.label, count: countForTab(t.value, counts, needsTotal, forecast) }))}
        current={tab}
        hrefFor={(v) => hrefWith({ tab: v })}
        ariaLabel="Email views"
      />}

      {/* Toolbar: search + filters — hidden on Insights and the By-sale cockpit
          (neither filters the per-email feed). */}
      {tab !== "insights" && tab !== "sale" && (
      <AutomationToolbar futureGlass={futureGlass} searchDraft={searchDraft}
        onSubmit={() => go({ q: searchDraft.trim() || null })}
        onSearch={value => { setSearchDraft(value); if (futureGlass && !value) go({ q: null }); }}
        cats={cats} roles={roles} statuses={statuses} from={current.from} anyFilter={anyFilter}
        onCategory={v => go({ category: v.length ? v.join(",") : null })}
        onRole={v => go({ role: v.length ? v.join(",") : null })}
        onStatus={v => go({ status: v.length ? v.join(",") : null })}
        onDate={date => go({ from: date || null })}
        onClear={() => { setSearchDraft(""); go({ q: null, category: null, role: null, status: null, from: null }); }}
        exportUrl={exportHref()} />
      )}

      {/* Director toggle + file filter pill */}
      {(showMineToggle || fileId) && (
        <div className="flex flex-wrap items-center gap-2">
          {showMineToggle && (
            <div style={{ display: "flex", gap: 4 }}>
              <Link href={hrefWith({ mine: null })} className={`agent-segment-pill agent-segment-pill-sm${!mineOnly ? " on" : ""}`}>All agency</Link>
              <Link href={hrefWith({ mine: "1" })} className={`agent-segment-pill agent-segment-pill-sm${mineOnly ? " on" : ""}`}>Mine only</Link>
            </div>
          )}
          {fileId && fileLabel && (
            <Pill tone="muted" size="sm" outline style={{ gap: 6 }}>
              Filtered to: {fileLabel}
              <Link href={hrefWith({ fileId: null })} className="agent-link agent-link-muted" style={{ fontSize: 11 }}>Clear</Link>
            </Pill>
          )}
        </div>
      )}

      {/* Feed */}
      {tab === "sale" ? (
        cockpit ? futureGlass ? <FutureGlassSales cockpit={cockpit} estimates={predictedToRows(forecast ?? null, true)} paused={props.clientChasingPaused} selected={selected} onOpen={setSelected} /> : <BySaleView cockpit={cockpit} /> : futureGlass ? <ErrorState onRetry={() => router.refresh()} /> : <EmptyState icon={<FolderOpen size={24} weight="regular" />} title="Nothing to show yet" description="When files start chasing, they appear here." />
      ) : tab === "outbox" ? (
        <>
        <OutboxView
          futureGlass={futureGlass}
          snapshotAt={props.snapshotAt}
          clientChasingPaused={props.clientChasingPaused}
          selected={selected}
          sentToday={sentTodayRows}
          pending={rows}
          forecast={forecast ?? null}
          forecastPhotos={props.forecastPhotos}
          filtersActive={anyFilter || (!futureGlass && !!fileId)}
          onOpen={setSelected}
        />
        {futureGlass && hasMore && <button type="button" className="hw-quiet" data-t="coral"
          onClick={() => go({ limit: String((Number(current.limit) || 200) + 200) })}>Load more queued emails</button>}
        </>
      ) : tab === "insights" ? (
        <div className="space-y-6">
          <AutomationInsightPanel title="Files" futureGlass={futureGlass}>
            {futureGlass && fileRows == null ? <ErrorState onRetry={() => router.refresh()} /> : <FilesView futureGlass={futureGlass} snapshotAt={props.snapshotAt} rows={fileRows ?? []} />}
          </AutomationInsightPanel>
          <AutomationInsightPanel title="Chase performance" futureGlass={futureGlass}>
            {chasePerformance ? <ChasePerformanceView futureGlass={futureGlass} data={chasePerformance} /> : futureGlass ? <ErrorState onRetry={() => router.refresh()} /> : <EmptyState icon={<ChartLineUp size={24} weight="regular" />} title="No chase performance yet" description="It'll build up as chases send." />}
          </AutomationInsightPanel>
          <AutomationInsightPanel title="Email health" futureGlass={futureGlass}>
            {emailHealth ? <EmailHealthView futureGlass={futureGlass} data={emailHealth} /> : futureGlass ? <ErrorState onRetry={() => router.refresh()} /> : <EmptyState icon={<EnvelopeSimple size={24} weight="regular" />} title="No automated email activity in this period" description="It'll build up as emails send." />}
          </AutomationInsightPanel>
        </div>
      ) : futureGlass ? <>
        {tab === "problems" && <AutomationIssues data={props.needs ?? null} />}
        <EmailDateCollection rows={rows} onOpen={setSelected} selected={selected} newestFirst
          heading={tab === "history" ? "Sent emails" : "Email delivery problems"}
          empty={tab === "history" ? "No sent emails match this view" : "No problem emails match this view"} />
        {hasMore && <button type="button" className="hw-quiet" data-t="coral"
          onClick={() => go({ limit: String((Number(current.limit) || 200) + 200) })}>Load more emails</button>}
      </> : rows.length === 0 && !(tab === "problems" && missingItems.length > 0) ? (
        <EmptyState
          icon={<Tray size={24} weight="regular" />}
          title={emptyTitle(tab, anyFilter || !!fileId)}
          description={futureGlass && tab === "problems" ? "No problem emails match this view." : emptyDescription(tab, anyFilter || !!fileId) ?? "Nothing to show here right now."}
        />
      ) : (
        <div className="space-y-4">
          {/* Missing-email setup gaps lead the Problems tab: they're problems
              with no email row (nothing was ever queued), so they'd otherwise
              be invisible here while still counting in the tab's number. */}
          {tab === "problems" && missingItems.length > 0 && (
            <div>
              <p className="agent-eyebrow" style={{ marginBottom: 6 }}>
                Missing email addresses · {missingItems.length} {missingItems.length === 1 ? "person" : "people"}
              </p>
              <div className="space-y-2">
                {missingItems.map((m) => (
                  <FeedRowShell
                    key={m.id}
                    padding="9px 12px"
                    style={{ display: "flex", alignItems: "center", gap: 10 }}
                  >
                    <Pill tone="warning" size="sm" outline>Missing</Pill>
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--agent-text-primary)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {m.name}{asRole(m.role) ? ` · ${roleLabel(asRole(m.role)!)}` : ""}
                    </span>
                    <span style={{ fontSize: 12, color: "var(--agent-text-muted)", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
                      {m.address}
                    </span>
                    <Link href={`/agent/transactions/${m.transactionId}`} className="agent-link" style={{ fontSize: 12, fontWeight: 600, flexShrink: 0 }}>
                      Add email
                    </Link>
                  </FeedRowShell>
                ))}
              </div>
            </div>
          )}

          {grouped ? (
            grouped.map((g) => (
              <div key={g.key}>
                <p className="agent-eyebrow" style={{ marginBottom: 6 }}>{g.label} · {g.rows.length} {g.rows.length === 1 ? "email" : "emails"}</p>
                <div className="space-y-2">
                  {g.rows.map((r) => <CompactRow key={`${r.source}-${r.id}`} row={r} onOpen={setSelected} />)}
                </div>
              </div>
            ))
          ) : (
            <div className="space-y-2">
              {rows.map((r) => <CompactRow key={`${r.source}-${r.id}`} row={r} onOpen={setSelected} />)}
            </div>
          )}

          {hasMore && (
            <div style={{ display: "flex", justifyContent: "center", paddingTop: 4 }}>
              <button
                type="button"
                className="agent-btn agent-btn-sm agent-btn-ghost-bordered"
                onClick={() => go({ limit: String((Number(current.limit) || 200) + 200) })}
              >
                Load more
              </button>
            </div>
          )}
        </div>
      )}

      </div>
      <EmailDetailDrawer inlineInspection={futureGlass && wide} glass={futureGlass} workspacePreview={futureGlass} navigation={previewNavigation} row={selected} onClose={() => setSelected(null)} onChanged={() => router.refresh()} />
      </div>
    </div>
  );
}

function emptyTitle(tab: FeedTab, filtered: boolean): string {
  if (filtered) return "No matching emails";
  switch (tab) {
    case "sale": return "Nothing to show yet";
    case "outbox": return "Nothing sent today and nothing scheduled";
    case "history": return "No automated email activity in this period";
    case "problems": return "No problems";
    case "insights": return "No insights yet";
  }
}
function emptyDescription(tab: FeedTab, filtered: boolean): string | undefined {
  if (filtered) return "Try clearing the search or filters.";
  if (tab === "problems") return "Everything sent is delivered or still in transit, and every contact we need has an email address.";
  return undefined;
}
