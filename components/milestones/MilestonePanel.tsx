"use client";

import { useState, useMemo, useEffect } from "react";
import { CaretDown } from "@/components/icons/ph";
import { MilestoneRow } from "@/components/milestones/MilestoneRow";
import { NotRequiredRow } from "@/components/milestones/NotRequiredRow";
import type { PartyNameContext } from "@/lib/milestones/step-name";
import { AvatarStack } from "@/components/ui/Avatar";
import { ExchangeStageBanner } from "@/components/milestones/ExchangeStageBanner";
import { Card } from "@/components/ui/Card";
import { AccordionBody } from "@/components/ui/AccordionBody";
import { DIRECT_PREREQUISITES } from "@/lib/milestone-prerequisites";
import { buildCompletionLookup, computeSlowness, computeStaleness, MEDIANS_READY } from "@/lib/services/milestone-staleness";
import type { AggregatedClientChase } from "@/lib/services/client-chase-state";
import type { MilestoneDefinition, MilestoneCompletion } from "@prisma/client";
import { VENDOR_SECTIONS, PURCHASER_SECTIONS } from "@/lib/milestone-sections";
import { NR_CASCADE } from "@/lib/milestone-nr-cascade";

const SECTION_COLORS: Record<string, { dot: string; label: string }> = {
  "Onboarding":            { dot: "bg-blue-400",    label: "text-blue-600"    },
  "Finances":              { dot: "bg-violet-400",  label: "text-violet-600"  },
  "Surveys":               { dot: "bg-sky-400",     label: "text-sky-600"     },
  "Conveyancing":          { dot: "bg-amber-400",   label: "text-amber-700"   },
  "Exchange & Completion": { dot: "bg-emerald-500", label: "text-emerald-700" },
};

type EnrichedDef = Omit<MilestoneDefinition, "weight"> & {
  weight: number;
  completion: MilestoneCompletion | null;
  isComplete: boolean;
  isNotRequired: boolean;
  isAvailable: boolean;
};

export type MilestonePanelProps = {
  transactionId: string;
  vendor: EnrichedDef[];
  purchaser: EnrichedDef[];
  exchangeReady: boolean;
  vendorGateReady: boolean;
  purchaserGateReady: boolean;
  // Agreed completion date (set at exchange). Drives the late-stage footer cue.
  // Null until exchange is confirmed with a date.
  completionDate?: string | Date | null;
  // Map of milestone code → graceDays from active ReminderRules (server-fetched
  // once per page load via getGraceDaysByMilestoneCode). Drives the staleness
  // badge — codes absent from this map get no badge. Plain object on the wire
  // since Maps don't serialise across server→client boundaries cleanly.
  graceDaysByCode?: Record<string, number>;
  // Map of milestone code → aggregated client-chase state for the
  // transaction (B6 of the client-chase arc). When present and a row
  // matches the code, MilestoneRow renders the chase-status chip. Codes
  // absent from this map get no chip. Optional — the agent transaction
  // page doesn't pass it yet (collision-blocked; tracked as a follow-up
  // in docs/active/client-chase-discovery.md). The chip renders silently
  // when the wiring lands.
  clientChaseByCode?: Record<string, AggregatedClientChase>;
  // PurchaseType for the transaction — drives conditional N/R eligibility
  // (cash buyers can mark PM8 search milestones as not required).
  purchaseType?: "mortgage" | "cash_buyer" | "cash_from_proceeds" | null;
  // Buyer name(s) for the "re-open mortgage steps" modal's subtitle.
  buyerNames?: string[];
  // Real party names for personalising the step labels (firm + seller/buyer).
  partyNames?: PartyNameContext;
  // Active buyer round's createdAt — floors the "Awaiting X days" staleness /
  // slowness proxy so a relisted file's new buyer doesn't inherit a prior
  // round's prerequisite date (e.g. PM12 anchored on VM9 completed last round).
  // Null on files with no round; the clamp is a no-op for round 1 anyway.
  activeRoundStartedAt?: string | Date | null;
  // Principal clients per side for the tab avatars (critique #287): one avatar
  // per person (two overlap), side-tinted person art, uploaded photo when set.
  vendorPeople?: { name: string; roleType: string; image: string | null }[];
  purchaserPeople?: { name: string; roleType: string; image: string | null }[];
  // The current (confirming) user's display photo, so the optimistic "Confirmed
  // by you" avatar shows the real picture instantly instead of the fallback art.
  currentUserImage?: string | null;
  // Controlled-side mode. When set, the panel renders only this side and hides
  // its own Vendor/Purchaser toggle — an outer control (the Chain-tab rail's
  // Activity/Vendor/Purchaser switch) drives which side is shown. Unset on the
  // Activity tab, where the panel owns its own in-card toggle unchanged.
  forcedSide?: "vendor" | "purchaser";
};

export function MilestonePanel({
  transactionId,
  vendor,
  purchaser,
  exchangeReady,
  vendorGateReady,
  purchaserGateReady,
  completionDate,
  graceDaysByCode,
  clientChaseByCode,
  purchaseType,
  buyerNames,
  partyNames,
  activeRoundStartedAt,
  vendorPeople,
  purchaserPeople,
  currentUserImage,
  forcedSide,
}: MilestonePanelProps) {
  const [activeTab, setActiveTab] = useState<"vendor" | "purchaser">(forcedSide ?? "vendor");
  // Parse once — the floor for the staleness/slowness "became available" proxy.
  const roundFloor = activeRoundStartedAt ? new Date(activeRoundStartedAt) : null;

  const milestones = activeTab === "vendor" ? vendor : purchaser;
  const gateReady = activeTab === "vendor" ? vendorGateReady : purchaserGateReady;

  const allMilestoneLookup = useMemo(() => {
    const lookup = new Map<string, EnrichedDef>();
    for (const m of vendor) lookup.set(m.code, m);
    for (const m of purchaser) lookup.set(m.code, m);
    return lookup;
  }, [vendor, purchaser]);

  // Pool both sides for the slowness lookup — a purchaser milestone can
  // depend on a vendor completion (PM12 ← VM9). Built once per render.
  const completionLookup = useMemo(
    () => buildCompletionLookup([...vendor, ...purchaser]),
    [vendor, purchaser],
  );

  // Late-stage footer cue: one line that advances with the active side's
  // exchange → completion steps. Ready to confirm the readiness step →
  // readiness confirmed, confirm exchange → exchanged, confirm completion →
  // hidden once complete. Per side (each tab tracks its own codes).
  const sideLabel = activeTab === "vendor" ? "Vendor" : "Purchaser";
  const readinessDone = allMilestoneLookup.get(activeTab === "vendor" ? "VM18" : "PM25")?.isComplete ?? false;
  const exchangeDone = allMilestoneLookup.get(activeTab === "vendor" ? "VM19" : "PM26")?.isComplete ?? false;
  const completionDone = allMilestoneLookup.get(activeTab === "vendor" ? "VM20" : "PM27")?.isComplete ?? false;
  const completionDateLabel = completionDate
    ? new Date(completionDate).toLocaleDateString("en-GB", { day: "numeric", month: "long" })
    : null;

  // File-level late-stage flags for the top banner (critique #293): the old
  // exchangeReady-only banner latched "Ready to exchange" forever because the
  // exchange/completion steps don't block exchange and so never re-entered the
  // computation. Bilateral — both sides' steps must be confirmed.
  const stepDone = (c: string) => {
    const m = allMilestoneLookup.get(c);
    return !!m && (m.isComplete || m.isNotRequired);
  };
  const exchangedBothSides = stepDone("VM19") && stepDone("PM26");
  const completedBothSides = stepDone("VM20") && stepDone("PM27");

  let footerNote: string | null = null;
  if (completionDone) {
    footerNote = null; // sale complete on this side, nothing left to confirm
  } else if (exchangeDone && completionDateLabel) {
    footerNote = `✓ Exchanged, completing ${completionDateLabel}. You can now confirm completion.`;
  } else if (exchangeDone) {
    footerNote = "✓ Exchanged. Add the completion date to finish setting up completion.";
  } else if (readinessDone) {
    footerNote = `✓ ${sideLabel} side confirmed ready. You can now confirm exchange.`;
  } else if (gateReady) {
    footerNote = `✓ ${sideLabel} side ready. You can now confirm the final step before exchange.`;
  }

  function getCounterpartNotice(code: string): string | undefined {
    if (code === "VM19") {
      const pm25 = allMilestoneLookup.get("PM25");
      if (pm25 && !pm25.isComplete && !pm25.isNotRequired) {
        return `Both sides must be ready to exchange before exchange can be confirmed. The purchaser side is still at "${pm25.name}".`;
      }
    } else if (code === "PM26") {
      const vm18 = allMilestoneLookup.get("VM18");
      if (vm18 && !vm18.isComplete && !vm18.isNotRequired) {
        return `Both sides must be ready to exchange before exchange can be confirmed. The vendor side is still at "${vm18.name}".`;
      }
    } else if (code === "VM20" || code === "PM27") {
      const vm19 = allMilestoneLookup.get("VM19");
      const pm26 = allMilestoneLookup.get("PM26");
      if ((vm19 && !vm19.isComplete) || (pm26 && !pm26.isComplete)) {
        return "Both sides need to confirm exchange before you can mark completion.";
      }
    }
    return undefined;
  }

  const sectionDefs = activeTab === "vendor" ? VENDOR_SECTIONS : PURCHASER_SECTIONS;
  const nrMilestones = milestones.filter((m) => m.isNotRequired);

  const initialCollapsed = useMemo(() => {
    const state: Record<string, boolean> = {};
    for (const section of sectionDefs) {
      const codeSet = new Set(section.codes);
      const rows = milestones.filter((m) => codeSet.has(m.code) && !m.isNotRequired);
      state[section.label] = rows.length > 0 && rows.every((m) => m.isComplete);
    }
    return state;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const [collapsed, setCollapsed] = useState<Record<string, boolean>>(initialCollapsed);
  const [nrCollapsed, setNrCollapsed] = useState(true);
  const [optimisticallyUnlockedIds, setOptimisticallyUnlockedIds] = useState<Set<string>>(new Set());
  const [optimisticallyRelockedIds, setOptimisticallyRelockedIds] = useState<Set<string>>(new Set());
  // Optimistic-NR-cascade: when the user N/Rs a milestone whose code maps
  // to downstream codes in NR_CASCADE (e.g. PM9 → PM10), the downstream
  // rows should disappear in the same render — not after a server round-
  // trip. MilestoneRow already handles its OWN optimistic NR via
  // useOptimistic; this set propagates to the cascade siblings.
  const [optimisticallyNotRequiredIds, setOptimisticallyNotRequiredIds] = useState<Set<string>>(new Set());
  // Steps flipped to complete on the client the instant a row commits, BEFORE
  // the server refresh lands — so the X/Y count and (for exchange/completion)
  // the paired step on the OTHER side update immediately instead of waiting on
  // the heaviest write in the app (xkn7gn). Spans both sides.
  const [optimisticallyCompletedIds, setOptimisticallyCompletedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    setOptimisticallyUnlockedIds(new Set());
    setOptimisticallyRelockedIds(new Set());
    setOptimisticallyNotRequiredIds(new Set());
    setOptimisticallyCompletedIds(new Set());
  }, [vendor, purchaser]);

  // Controlled-side sync: when an outer toggle changes forcedSide (the Chain-tab
  // rail), switch to it and recompute the per-section collapsed state — exactly
  // what handleTabChange does for an in-card toggle click.
  useEffect(() => {
    if (forcedSide && forcedSide !== activeTab) handleTabChange(forcedSide);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forcedSide]);

  // Exchange + completion confirms write BOTH sides in one atomic action, but a
  // row only flips itself and the count reads raw server data — so mark the
  // paired step + the clicked step optimistically the moment the row commits.
  // Mirror of the server-side completion reflections in lib/services/milestones.ts
  // (BILATERAL_UNDO_PAIRS + the completeMilestone reflection blocks). Whenever
  // one side is confirmed, its counterpart completes server-side too — so we tick
  // it here in the SAME frame, otherwise the paired step visibly lags until the
  // refresh lands (poor UX, Ellis 2026-09-29). Must stay in sync with the server
  // list: exchange, completion, contract-pack, enquiries raised, enquiries satisfied.
  const BILATERAL_COUNTERPART: Record<string, string> = {
    VM19: "PM26", PM26: "VM19",
    VM20: "PM27", PM27: "VM20",
    VM7: "PM7", PM7: "VM7",
    VM10: "PM14", PM14: "VM10",
    PM20: "VM21", VM21: "PM20",
  };
  function handleOptimisticComplete(completedId: string, completedCode: string) {
    const ids = new Set<string>([completedId]);
    const counterpartCode = BILATERAL_COUNTERPART[completedCode];
    if (counterpartCode) {
      const counterpart = [...vendor, ...purchaser].find((m) => m.code === counterpartCode);
      if (counterpart) ids.add(counterpart.id);
    }
    setOptimisticallyCompletedIds((prev) => new Set([...prev, ...ids]));
  }

  function handleTabChange(side: "vendor" | "purchaser") {
    setActiveTab(side);
    const secs = side === "vendor" ? VENDOR_SECTIONS : PURCHASER_SECTIONS;
    const mils = side === "vendor" ? vendor : purchaser;
    const next: Record<string, boolean> = {};
    for (const s of secs) {
      const codeSet = new Set(s.codes);
      const rows = mils.filter((m) => codeSet.has(m.code) && !m.isNotRequired);
      next[s.label] = rows.length > 0 && rows.every((m) => m.isComplete);
    }
    setCollapsed(next);
  }

  function toggleSection(label: string) {
    setCollapsed((prev) => ({ ...prev, [label]: !prev[label] }));
  }

  function unlockDependents(doneId: string, doneCode: string) {
    const codeToId = new Map(milestones.map((m) => [m.code, m.id]));
    const satisfiedIds = new Set(
      milestones.filter((m) => m.isComplete || m.isNotRequired).map((m) => m.id)
    );
    satisfiedIds.add(doneId);

    const toUnlock: string[] = [];
    for (const m of milestones) {
      if (m.isComplete || m.isNotRequired || m.isAvailable) continue;
      const prereqs = DIRECT_PREREQUISITES[m.code] ?? [];
      if (!prereqs.includes(doneCode)) continue;
      const allMet = prereqs.every((p) => {
        const pid = codeToId.get(p);
        return pid ? satisfiedIds.has(pid) : true;
      });
      if (allMet) toUnlock.push(m.id);
    }
    if (toUnlock.length > 0) {
      setOptimisticallyUnlockedIds((prev) => new Set([...prev, ...toUnlock]));
    }
  }

  function handleConfirmStart(confirmedId: string, confirmedCode: string) {
    unlockDependents(confirmedId, confirmedCode);
  }

  // Phase 5 (2026-09-18): when a confirm comes back with the structured
  // prerequisite failure, the row reverts its own tick — this re-locks the
  // dependents handleConfirmStart optimistically opened for it, so the list
  // returns to a state consistent with canonical data instead of implying
  // downstream steps are available. Pure set subtraction against the same
  // client-side DIRECT_PREREQUISITES mirror; the server gate stays the
  // authority either way.
  function handleConfirmFailed(failedId: string, failedCode: string) {
    setOptimisticallyUnlockedIds((prev) => {
      const next = new Set(prev);
      for (const m of milestones) {
        const prereqs = DIRECT_PREREQUISITES[m.code] ?? [];
        if (prereqs.includes(failedCode)) next.delete(m.id);
      }
      return next.size === prev.size ? prev : next;
    });
    // Roll back the optimistic completion (and its bilateral partner) too.
    setOptimisticallyCompletedIds((prev) => {
      if (!prev.has(failedId)) return prev;
      const next = new Set(prev);
      next.delete(failedId);
      const cp = BILATERAL_COUNTERPART[failedCode];
      if (cp) {
        const counterpart = [...vendor, ...purchaser].find((m) => m.code === cp);
        if (counterpart) next.delete(counterpart.id);
      }
      return next;
    });
  }

  function handleNRStart(nrId: string, nrCode: string) {
    unlockDependents(nrId, nrCode);
    // Cascade-NR any downstream milestones flagged in NR_CASCADE (e.g.
    // PM9 → PM10). The server's markNotRequiredWithCascade applies the
    // same mapping; this set just mirrors that decision on the client
    // so the rows hide instantly instead of lingering for the round-trip.
    const cascadeCodes = NR_CASCADE[nrCode] ?? [];
    if (cascadeCodes.length > 0) {
      const codeToId = new Map(milestones.map((m) => [m.code, m.id]));
      const cascadeIds = cascadeCodes
        .map((c) => codeToId.get(c))
        .filter((id): id is string => !!id);
      if (cascadeIds.length > 0) {
        setOptimisticallyNotRequiredIds((prev) => new Set([...prev, ...cascadeIds]));
      }
    }
  }

  function handleUndoStart(undoneId: string, undoneCode: string) {
    const toRelock: string[] = [];
    for (const m of milestones) {
      if (m.isComplete || m.isNotRequired || !m.isAvailable) continue;
      const prereqs = DIRECT_PREREQUISITES[m.code] ?? [];
      if (prereqs.includes(undoneCode)) toRelock.push(m.id);
    }
    if (toRelock.length > 0) {
      setOptimisticallyRelockedIds((prev) => new Set([...prev, ...toRelock]));
    }
    setOptimisticallyUnlockedIds((prev) => {
      const next = new Set(prev);
      next.delete(undoneId);
      return next;
    });
  }

  // A step reads as done when the server says so OR we just optimistically
  // completed it (xkn7gn) — so the count + progress bar move on the click.
  const isDoneNow = (m: { id: string; isComplete: boolean }) => m.isComplete || optimisticallyCompletedIds.has(m.id);
  const applicableMs = milestones.filter((m) => !m.isNotRequired);
  const totalAll = applicableMs.length;
  const doneAll = applicableMs.filter(isDoneNow).length;
  const applicableWeight = applicableMs.reduce((s, m) => s + Number(m.weight), 0);
  const completedWeight = applicableMs.filter(isDoneNow).reduce((s, m) => s + Number(m.weight), 0);
  const progressPct = applicableWeight > 0 ? Math.round((completedWeight / applicableWeight) * 100) : 100;

  // Side toggle (Vendor / Purchaser). Lifted out so it can live inside the
  // Exchange-progress card (stacked, left) in the normal case, while the
  // late-stage banner case still keeps it as a row below the banner.
  const sideToggleButtons = (["vendor", "purchaser"] as const).map((side) => {
    const mils = side === "vendor" ? vendor : purchaser;
    const applicable = mils.filter((m) => !m.isNotRequired);
    const done = applicable.filter((m) => m.isComplete).length;
    const total = applicable.length;
    // Side avatars (critique #287): the real people — one figure for one
    // seller/buyer, two overlapping for two, their photo when uploaded.
    // Falls back to an anonymous side-tinted figure when no client is on
    // the file yet.
    const people = side === "vendor" ? vendorPeople : purchaserPeople;
    const stack = people?.length ? people : [{ name: "", roleType: side, image: null }];
    // Pluralise the label when there's genuinely more than one person on the
    // side (joint sellers / buyers), so "Vendors" / "Purchasers" stays accurate.
    const sideLabel = (people?.length ?? 0) > 1 ? `${side}s` : side;
    return (
      <button
        key={side}
        onClick={() => handleTabChange(side)}
        className={`agent-segment-pill agent-segment-pill-sm ms-side-pill${activeTab === side ? " on" : ""}`}
        style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
      >
        <AvatarStack people={stack} size={20} />
        <span className="capitalize">{sideLabel}</span>
        <span className="agent-segment-pill-note">{done}/{total}</span>
      </button>
    );
  });

  return (
    <section>
      {/* ── Late-stage banner: ready → exchanged → completed (critique #293) ───── */}
      {completedBothSides || exchangedBothSides || exchangeReady ? (
        <>
          <ExchangeStageBanner
            stage={completedBothSides ? "completed" : exchangedBothSides ? "exchanged" : "ready"}
            completionDateLabel={completionDateLabel}
            className="mb-5"
          />
          {/* Progress bar is replaced by the banner at this stage, so the side
              toggle sits on its own row below it. Hidden in controlled-side mode
              (the Chain rail's outer toggle owns the side). */}
          {!forcedSide && (
            <div data-bloom className="flex items-center gap-2 mb-4">
              {sideToggleButtons}
            </div>
          )}
        </>
      ) : (
        /* ── Progress bar card — side toggle stacked on the left, progress read
           on the right (the bar shortens to make room) ───────────────────── */
        <Card glassId="steps-progress" glassLabel="Steps · Exchange progress" glassDefault="v05" padding="none" data-bloom className="mb-4" style={{ padding: "14px 16px", borderRadius: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            {!forcedSide && (
              <div className="flex flex-col gap-2" style={{ flexShrink: 0 }}>
                {sideToggleButtons}
              </div>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, letterSpacing: "-0.01em", color: "var(--agent-text-primary)" }}>Exchange progress</span>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--agent-text-primary)" }}>{progressPct}%</span>
              </div>
              <div className="ms-progress-track" style={{ height: 6, borderRadius: 3, overflow: "hidden" }}>
                {progressPct >= 100 ? (
                  <div style={{ width: "100%", height: "100%", borderRadius: 3, background: "#10b981" }} />
                ) : (
                  <div
                    className="ms-bar-shimmer"
                    style={{ width: `${Math.max(progressPct, 2)}%`, height: "100%", borderRadius: 3, transition: "width 700ms ease-out" }}
                  />
                )}
              </div>
              <p style={{ fontSize: 11.5, color: "var(--agent-text-muted)", marginTop: 5 }}>{doneAll} of {totalAll} steps complete</p>
            </div>
          </div>
        </Card>
      )}

      {/* ── Milestone list ─────────────────────────────────────────────────────── */}
      {milestones.length === 0 ? (
        <Card padding="none" className="px-5 py-8 text-center text-sm text-slate-900/40">
          No milestones found
        </Card>
      ) : (
        <Card glassId="steps-list" glassLabel="Steps · Checklist" glassDefault="v05" padding="none" data-bloom>
          {sectionDefs.map((section) => {
            const sc = SECTION_COLORS[section.label] ?? SECTION_COLORS["Onboarding"];
            const codeSet = new Set(section.codes);
            // Hide rows that are server-NR'd OR optimistically cascade-NR'd
            // (see optimisticallyNotRequiredIds — kicks in the moment the
            // user confirms N/R on a parent milestone like PM9).
            const rows = milestones
              .filter((m) => codeSet.has(m.code) && !m.isNotRequired && !optimisticallyNotRequiredIds.has(m.id))
              .sort((a, b) => section.codes.indexOf(a.code) - section.codes.indexOf(b.code));
            const allInSection = milestones.filter((m) => codeSet.has(m.code));
            if (allInSection.length === 0) return null;
            const sectionDone = allInSection.filter((m) => m.isComplete || m.isNotRequired || optimisticallyNotRequiredIds.has(m.id)).length;
            const allDone = sectionDone === allInSection.length;
            const isCollapsed = collapsed[section.label] ?? false;

            return (
              <div key={section.label} className="ms-check-section" style={{ borderTop: "0.5px solid var(--agent-border-default)" }}>
                <button
                  type="button"
                  onClick={() => toggleSection(section.label)}
                  className="agent-acc-hdr w-full"
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div className={`w-2 h-2 rounded-full flex-shrink-0 ${allDone ? "bg-emerald-400" : sc.dot}`} />
                    <span className="agent-acc-title">{section.label}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="agent-badge">{allDone ? "All done" : `${sectionDone}/${allInSection.length}`}</span>
                    {/* Canonical chevron (2026-08-11 drawer-consistency pass) */}
                    <CaretDown
                      size={12}
                      weight="bold"
                      aria-hidden
                      style={{
                        flexShrink: 0,
                        color: "var(--agent-text-muted)",
                        transition: "transform 200ms cubic-bezier(0.4, 0, 0.2, 1)",
                        transform: isCollapsed ? "rotate(0deg)" : "rotate(180deg)",
                      }}
                    />
                  </div>
                </button>

                <AccordionBody open={!isCollapsed}>
                  {rows.length > 0 ? (
                      rows.map((def) => {
                        // Slowness signal: only for rows that are currently
                        // available + not done. Computed once per render from
                        // the pooled completion lookup.
                        const showSlowness =
                          def.isAvailable && !def.isComplete && !def.isNotRequired;
                        const slownessSignal = (showSlowness && MEDIANS_READY)
                          ? computeSlowness(def.code, completionLookup, roundFloor)
                          : null;
                        // Staleness signal: separate from slowness. Threshold
                        // is the configured ReminderRule.graceDays, not a
                        // learned median, so it's safe to show without
                        // MEDIANS_READY. Same eligibility gate as slowness
                        // (available + not done + not NR).
                        // VM16 (seller's contract issued to them) becomes available
                        // as soon as the contract pack is issued (VM7), but the
                        // seller's solicitor usually only sends the contract once
                        // the buyer's enquiries are satisfied. Don't flag it as
                        // "Awaiting X days" until then, or it reads as overdue when
                        // it legitimately isn't yet (critique #22).
                        const enquiriesSatisfied =
                          completionLookup.has("PM20") || completionLookup.has("VM21");
                        const stalenessSignal =
                          showSlowness && !(def.code === "VM16" && !enquiriesSatisfied)
                            ? computeStaleness(def.code, completionLookup, graceDaysByCode?.[def.code], roundFloor)
                            : null;
                        // Client-chase chip: same eligibility gate (avail-
                        // able + not done + not NR). Renders only when the
                        // map supplies a non-null entry for this code.
                        const clientChase = showSlowness
                          ? clientChaseByCode?.[def.code] ?? null
                          : null;
                        return (
                          <MilestoneRow
                            key={def.id}
                            def={def}
                            transactionId={transactionId}
                            onConfirmStart={() => handleConfirmStart(def.id, def.code)}
                            onConfirmFailed={() => handleConfirmFailed(def.id, def.code)}
                            onOptimisticComplete={handleOptimisticComplete}
                            optimisticallyAvailable={optimisticallyUnlockedIds.has(def.id)}
                            optimisticallyRelocked={optimisticallyRelockedIds.has(def.id)}
                            optimisticallyComplete={optimisticallyCompletedIds.has(def.id)}
                            onNRStart={() => handleNRStart(def.id, def.code)}
                            onUndoStart={() => handleUndoStart(def.id, def.code)}
                            counterpartNotice={getCounterpartNotice(def.code)}
                            slownessSignal={slownessSignal}
                            stalenessSignal={stalenessSignal}
                            clientChase={clientChase}
                            purchaseType={purchaseType}
                            partyNames={partyNames}
                            currentUserImage={currentUserImage}
                          />
                        );
                      })
                    ) : allInSection.length > 0 ? (
                      <div className="px-4 py-3 text-xs text-slate-900/40 italic">
                        All steps in this section are skipped
                      </div>
                    ) : null}
                </AccordionBody>
              </div>
            );
          })}

          {/* ── Skipped / Not-required section ──────────────────────────────── */}
          {nrMilestones.length > 0 && (
            <div className="ms-check-section" style={{ borderTop: "0.5px solid var(--agent-border-default)" }}>
              <button
                type="button"
                onClick={() => setNrCollapsed((p) => !p)}
                className="agent-acc-hdr w-full"
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div className="w-2 h-2 rounded-full bg-slate-900/20 flex-shrink-0" />
                  <span className="agent-acc-title">Skipped</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="agent-badge">{nrMilestones.length}</span>
                  {/* Canonical chevron (2026-08-11 drawer-consistency pass) */}
                  <CaretDown
                    size={12}
                    weight="bold"
                    aria-hidden
                    style={{
                      flexShrink: 0,
                      color: "var(--agent-text-muted)",
                      transition: "transform 200ms cubic-bezier(0.4, 0, 0.2, 1)",
                      transform: nrCollapsed ? "rotate(0deg)" : "rotate(180deg)",
                    }}
                  />
                </div>
              </button>
              <AccordionBody open={!nrCollapsed}>
                {nrMilestones.map((def) => (
                  <NotRequiredRow key={def.id} def={def} transactionId={transactionId} buyerNames={buyerNames} partyNames={partyNames} />
                ))}
              </AccordionBody>
            </div>
          )}
        </Card>
      )}

      {footerNote && (
        <p className="mt-3 text-xs text-emerald-600 text-center">
          {footerNote}
        </p>
      )}
    </section>
  );
}
