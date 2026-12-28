"use client";

// Overlays — every triggered surface (drawers, modals, notifications, menus,
// portal) folded into the canonical review page as a launcher list. It reuses
// the EXACT same machinery as /dev/sheets: the real REGISTRY, the real
// InspectHost (which portals the real production component over the live app
// background), and the shared localStorage verification marks. Nothing is
// duplicated — this is the /sheets catalogue presented natively inside the
// canonical shell so overlays live alongside the components and cards they
// belong with. The dense /dev/sheets page remains for focused QA sweeps.

import { useEffect, useMemo, useState } from "react";
import { MagnifyingGlass, X, Check } from "@phosphor-icons/react";
import { SaleOverlays, saleOverlays, filterSaleOverlays } from "./SaleGallery";
import { REGISTRY } from "../sheets/_registry";
import type { SheetEntry, SheetType } from "../sheets/_registry/types";
import { useVerification } from "../sheets/_lib/useVerification";
import { loadDesign, saveDesign, DEFAULT_BY_MODE, type DesignByMode } from "../sheets/_registry/design";
import { InspectHost } from "../sheets/_components/InspectHost";

const oldAddSale = new Set([
  "modal-duplicate-address",
  "modal-relist-catch",
  "modal-nav-away",
  "modal-change-file",
  "modal-submission-overlay",
  "notice-outsourced-banner",
  "menu-solicitor-picker",
  "menu-broker-picker",
  "menu-agent-picker",
  "modal-demo-explore",
]);

type TypeFilter = "all" | SheetType;

const TYPE_FILTERS: { id: TypeFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "drawer", label: "Drawers" },
  { id: "modal", label: "Modals" },
  { id: "notification", label: "Notifications" },
  { id: "menu", label: "Menus & popovers" },
  { id: "portal", label: "Portal" },
];

const TYPE_SECTION_TITLE: Record<SheetType, string> = {
  drawer: "Drawers",
  modal: "Modals & dialogs",
  notification: "Notifications & in-page states",
  menu: "Menus & popovers",
  portal: "Client portal",
};

const TYPE_ORDER: SheetType[] = ["drawer", "modal", "notification", "menu", "portal"];

export function OverlaysView() {
  const verification = useVerification();
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [stateId, setStateId] = useState<string>("");

  const [designByMode, setDesignByMode] = useState<DesignByMode>(DEFAULT_BY_MODE);
  useEffect(() => setDesignByMode(loadDesign()), []);
  function updateDesign(next: DesignByMode) {
    setDesignByMode(next);
    saveDesign(next);
  }

  const openEntry = openId ? (REGISTRY.find((e) => e.id === openId) ?? null) : null;
  function inspect(entry: SheetEntry) {
    setOpenId(entry.id);
    setStateId(entry.states[0]?.id ?? "default");
  }

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = REGISTRY.filter((e) => {
      if (typeFilter !== "all" && e.type !== typeFilter) return false;
      if (q) {
        const hay =
          `${oldAddSale.has(e.id) ? "Old Add Sale " : ""}${e.name} ${e.usedIn} ${e.area} ${e.type} ${e.note ?? ""} ${e.file}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const out: { type: SheetType; entries: SheetEntry[] }[] = [];
    for (const type of TYPE_ORDER) {
      const ofType = filtered.filter((e) => e.type === type);
      if (ofType.length > 0) out.push({ type, entries: ofType });
    }
    return out;
  }, [query, typeFilter]);

  const total = REGISTRY.length + saleOverlays.length;
  const verified = verification.count([...REGISTRY.map((e) => e.id), ...saleOverlays.map((e) => "sale-" + e.id)]);
  const visible = grouped.reduce((n, g) => n + g.entries.length, filterSaleOverlays(query, typeFilter).length);

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold text-[var(--agent-text-primary)]">Overlays</h1>
        <p className="text-sm text-[var(--agent-text-secondary)]">
          Every triggered surface — drawers, modals, notifications, menus and the portal — opened as the real production
          component over the live app background. Verified marks are shared with the /dev/sheets QA page.
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <MagnifyingGlass
            size={15}
            weight="bold"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--agent-text-muted)]"
          />
          <input
            placeholder="Search overlays by name, area or file…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-lg border py-1.5 pl-9 pr-8 text-sm"
            style={{
              borderColor: "var(--fgsh-border)",
              background: "var(--agent-surface-elevated)",
              color: "var(--agent-text-primary)",
            }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--agent-text-muted)]"
            >
              <X size={13} weight="bold" />
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1">
          {TYPE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTypeFilter(f.id)}
              aria-pressed={typeFilter === f.id}
              className="rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors"
              style={
                typeFilter === f.id
                  ? { background: "var(--agent-text-primary)", color: "var(--fgsh-solid)" }
                  : { color: "var(--agent-text-secondary)", background: "var(--agent-surface-elevated)" }
              }
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3 text-[12px] text-[var(--agent-text-muted)]">
        <span className="font-mono">
          {verified}/{total} verified
        </span>
        <span className="h-1 w-1 rounded-full bg-[var(--agent-text-muted)]" aria-hidden />
        <span>{visible} shown</span>
      </div>

      <SaleOverlays query={query} typeFilter={typeFilter} verification={verification} />
      {visible === 0 && (
        <div
          className="rounded-2xl border p-10 text-center text-sm text-[var(--agent-text-muted)]"
          style={{ borderColor: "var(--fgsh-border)" }}
        >
          No overlays match your search.
        </div>
      )}

      {grouped.map((group) => (
        <section key={group.type} className="space-y-3">
          <div className="flex items-baseline gap-2 border-b pb-2" style={{ borderColor: "var(--fgsh-border)" }}>
            <h2 className="text-[15px] font-semibold text-[var(--agent-text-primary)]">
              {TYPE_SECTION_TITLE[group.type]}
            </h2>
            <span className="text-[12px] text-[var(--agent-text-muted)]">{group.entries.length}</span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {group.entries.map((entry) => {
              const isVerified = verification.isVerified(entry.id);
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => inspect(entry)}
                  className="group flex items-start justify-between gap-3 rounded-xl border p-3 text-left transition-colors hover:border-[var(--agent-text-tertiary)]"
                  style={{ borderColor: "var(--fgsh-border)", background: "var(--fgsh-solid)" }}
                >
                  <span className="min-w-0">
                    {oldAddSale.has(entry.id) && (
                      <span
                        className="mb-1 inline-block rounded-full px-2 py-1 text-[11px] font-medium"
                        style={{ background: "var(--agent-surface-elevated)", color: "var(--agent-text-secondary)" }}
                      >
                        Old · no longer used in Add Sale
                      </span>
                    )}
                    <span className="block truncate text-[13px] font-medium text-[var(--agent-text-primary)]">
                      {entry.name}
                    </span>
                    <span className="block truncate text-[11px] text-[var(--agent-text-muted)]">
                      {oldAddSale.has(entry.id)
                        ? entry.usedIn
                            .replace("New sale + file", "File")
                            .replace("New sale hero + all-files", "All-files")
                            .replace("New sale", "Previous form")
                        : entry.usedIn}
                    </span>
                  </span>
                  <span
                    aria-label={isVerified ? "Verified" : "Needs review"}
                    className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border"
                    style={
                      isVerified
                        ? { background: "var(--agent-success)", borderColor: "var(--agent-success)", color: "#fff" }
                        : { borderColor: "var(--fgsh-border)" }
                    }
                  >
                    {isVerified && <Check size={10} weight="bold" />}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}

      {openEntry && (
        <InspectHost
          entry={openEntry}
          stateId={stateId}
          onStateChange={setStateId}
          onClose={() => setOpenId(null)}
          verified={verification.isVerified(openEntry.id)}
          onToggleVerified={() => verification.toggle(openEntry.id)}
          designByMode={designByMode}
          onDesignChange={updateDesign}
        />
      )}
    </div>
  );
}
