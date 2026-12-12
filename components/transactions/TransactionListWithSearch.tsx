"use client";

// All Files → List view. The list owns only what belongs to a list: an address
// search, the status tabs (which slice of the book), and sort (inside
// TransactionTable). Every smart-filter lens — ownership, service, and the
// problem lenses — lives in the one Filter menu on the workspace bar
// (FilesWorkspace + FilterMenu), so there is a single filter system, not two.

import { GlassTabs } from "@/app/dev/futureglass/liquid-glass/glass-tabs";
import { useState, useMemo, useEffect, type ReactNode } from "react";
import { MagnifyingGlass } from "@phosphor-icons/react";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { SearchField } from "@/components/ui/SearchField";
import { SearchTabsBar } from "@/components/ui/SearchTabsBar";
import { TransactionTable } from "./TransactionTable";
import type { TransactionRow } from "./TransactionTable";

// Includes "draft" for type compatibility with TransactionStatus | "all" from
// the server. Draft is never rendered as a tab (omitted from STATUS_TABS below).
type StatusValue = "all" | "draft" | "active" | "on_hold" | "completed" | "withdrawn";

const STATUS_TABS: { value: Exclude<StatusValue, "draft">; label: string }[] = [
    { value: "all", label: "All" },
    { value: "active", label: "Active" },
    { value: "on_hold", label: "On hold" },
    { value: "completed", label: "Completed" },
    { value: "withdrawn", label: "Withdrawn" },
  ];

export function FilesStatusTabs({ status, statusCounts, onStatus }: {
  status: StatusValue; statusCounts: Record<Exclude<StatusValue, "draft">, number>;
  onStatus: (value: Exclude<StatusValue, "draft">) => void;
}) {
  return (
    <GlassTabs futureGlass size="sm" aria-label="File status" className="fg-files-status-tabs"
          value={status} onValueChange={(value) => { if (value !== "draft") onStatus(value); }}
          options={STATUS_TABS.map(({ value, label }) => ({ value, label: <>{label} <span className="tabnum">{statusCounts[value]}</span></> }))} />
  );
}

export function FilesAddressSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <div className="fg-files-search"><SearchField value={value} onChange={onChange} placeholder="Search by address" ariaLabel="Search files by address" futureGlass /></div>;
}

export function TransactionListWithSearch({
  transactions,
  futureGlass = false,
  filterControl,
  hasFilters = false,
  basePath = "/transactions",
  initialStatus,
  showStatusTabs = true,
  showAgencyColumn = false,
  showAssignedToColumn = true,
  onStatusChange,
  specimen = false,
}: {
  transactions: TransactionRow[];
  futureGlass?: boolean;
  filterControl?: ReactNode;
  hasFilters?: boolean;
  basePath?: string;
  initialStatus?: StatusValue;
  showStatusTabs?: boolean;
  showAgencyColumn?: boolean;
  showAssignedToColumn?: boolean;
  // Reports the active status tab up so the workspace Filter menu can count
  // each lens against the slice you're actually looking at.
  onStatusChange?: (status: StatusValue) => void;
  specimen?: boolean;
}) {
  // Status tab is client state — switching filters the already-loaded set
  // instantly, with no server round-trip. The URL is kept in sync via
  // history.replaceState so a refresh / bookmark lands on the same tab.
  const [status, setStatus] = useState<StatusValue>(initialStatus ?? "active");
  const [query, setQuery] = useState("");

  // Keep the workspace in step with the visible tab (for filter-menu counts).
  useEffect(() => { onStatusChange?.(status); }, [status, onStatusChange]);

  // Counts for the tab badges — derived from the full set the client holds, so
  // they're always in sync with what a tab would show.
  const statusCounts = useMemo(() => ({
    all: transactions.length,
    active: transactions.filter((t) => t.status === "active").length,
    on_hold: transactions.filter((t) => t.status === "on_hold").length,
    completed: transactions.filter((t) => t.status === "completed").length,
    withdrawn: transactions.filter((t) => t.status === "withdrawn").length,
  }), [transactions]);

  function selectStatus(value: Exclude<StatusValue, "draft">) {
    setStatus(value);
    if (!specimen && typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (value === "active") url.searchParams.delete("filter");
      else url.searchParams.set("filter", value);
      window.history.replaceState(null, "", url.toString());
    }
  }

  const filtered = useMemo(() => {
    let result = transactions;
    if (showStatusTabs && status !== "all") {
      result = result.filter((t) => t.status === status);
    }
    const q = query.trim().toLowerCase();
    if (q) result = result.filter((t) => t.propertyAddress.toLowerCase().includes(q));
    return result;
  }, [transactions, status, showStatusTabs, query]);

  const toolbar = (sortControl?: ReactNode) => <div className="fg-files-toolbar">
        {showStatusTabs && <FilesStatusTabs status={status} statusCounts={statusCounts} onStatus={selectStatus} />}
        <div className="fg-files-search-tools">
          <FilesAddressSearch value={query} onChange={setQuery} />
          {filterControl}
          {sortControl}
          {(query.trim() || hasFilters || !showStatusTabs) && <span className="fg-files-result" role="status">{filtered.length} {filtered.length === 1 ? "file" : "files"}</span>}
        </div>
      </div>;

  const emptyResults = (
        <div className="agent-glass-strong" style={{ borderRadius: "var(--agent-radius-xl)", padding: "20px 24px" }}>
          <EmptyState
            icon={<MagnifyingGlass size={24} weight="regular" />}
            title={query ? "No matches" : "Nothing here"}
            description={query
              ? `No files match "${query}".`
              : showStatusTabs && status !== "all"
                ? `No ${status.replace("_", "-")} files right now.`
                : "No files match."}
            action={query ? (
              <button onClick={() => setQuery("")} className="agent-link agent-link-muted" style={{ fontSize: 12 }}>
                Clear search
              </button>
            ) : undefined}
          />
        </div>
  );

  return (
    <div className="space-y-3">
      {!futureGlass && <SearchTabsBar
        query={query}
        onQueryChange={setQuery}
        searchPlaceholder="Search by address…"
        glassId="myfiles-search"
        glassLabel="My files · Search & tabs"
        tabs={showStatusTabs ? STATUS_TABS.map((t) => ({ value: t.value, label: t.label, count: statusCounts[t.value] })) : undefined}
        activeTab={status}
        onTabChange={(v) => selectStatus(v as Exclude<StatusValue, "draft">)}
      />}

      {!futureGlass && filtered.length === 0 ? emptyResults : (
        <TransactionTable
          futureGlass={futureGlass}
          renderToolbar={futureGlass ? toolbar : undefined}
          specimen={specimen}
          emptyResults={futureGlass ? emptyResults : undefined}
          transactions={filtered}
          basePath={basePath}
          statusFilter={showStatusTabs ? status : "all"}
          showAgencyColumn={showAgencyColumn}
          showAssignedToColumn={showAssignedToColumn}
        />
      )}
    </div>
  );
}
