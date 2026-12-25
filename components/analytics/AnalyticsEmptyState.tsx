"use client";

// Analytics onboarding empty state. Shares the /agent/* empty-state scaffold
// (components/agent/empty-state/EmptyState.tsx): a stone-curve hero with the
// "Add your first sale" CTA, three info cards, and a bespoke chart ghost.
//
// The demo-analytics card is BUILT BUT HIDDEN behind SHOW_DEMO_ANALYTICS: the
// demo files populate the pipeline, but "View demo analytics" should stand up the
// demo and land on Analytics-with-data (not a file), which is separate work. The
// seam (useDemoExplore) is kept live. See docs/active/TODO.md.

import Link from "next/link";
import { Plus, Timer, TrendUp, Funnel, Eye } from "@phosphor-icons/react";
import { EmptyStateLayout, EmptyStateHero, EmptyStateCard } from "@/components/agent/empty-state/EmptyState";
import { useDemoExplore } from "@/components/transactions-v2/useDemoExplore";

const SHOW_DEMO_ANALYTICS = false;

// `audience` picks the copy + primary CTA (see AllFilesEmptyState). A progression
// business measures across its clients' sales and starts by adding a client.
export function AnalyticsEmptyState({ audience = "agency", hasClients = false, previewDemo }: { previewDemo?: () => void; audience?: "agency" | "progressor"; hasClients?: boolean }) {
  const { launch, node } = useDemoExplore();
  const isProg = audience === "progressor";
  // Client already added -> the next step is a sale, not a client (critique #188).
  const progNeedsSale = isProg && hasClients;
  const ctaHref = !isProg || progNeedsSale ? "/agent/transactions/new" : "/agent/clients";
  const ctaLabel = !isProg ? "Add your first sale" : progNeedsSale ? "Add a sale" : "Add your first client";
  const title = isProg ? "See what's really happening across your sales" : "See what's really happening in your agency";
  const subtext = !isProg
    ? "Add your sales and TSP will turn exchanges, delays and fees into insights you can act on."
    : progNeedsSale
      ? "Start progressing your clients' sales and TSP will turn exchanges, delays and fees into insights you can act on."
      : "Add your first client and start progressing their sales to build a clearer picture of exchanges, delays and fees.";

  return (
    <>
      <EmptyStateLayout
        ghost="analytics"
        hero={
          <EmptyStateHero
            title={title}
            subtext={subtext}
            cta={
              <Link href={ctaHref} className="agent-btn agent-btn-primary agent-btn-md" style={{ textDecoration: "none" }}>
                <Plus size={16} weight="bold" />
                {ctaLabel}
              </Link>
            }
          />
        }
        aside={
          <>
            <EmptyStateCard tint="coral" icon={<Timer weight="regular" />} title="See which solicitors move fastest" desc="Compare firms by how long their sales take to reach exchange." />
            <EmptyStateCard tint="green" icon={<TrendUp weight="regular" />} title="Forecast your commission" desc="See expected fees alongside commission already secured at exchange." />
            <EmptyStateCard tint="blue" icon={<Funnel weight="regular" />} title="Measure your conversion" desc="Track how many agreed sales reach exchange and how long they take to get there." />
          </>
        }
      />

      {/* View demo analytics — built, hidden until it lands on Analytics-with-data. */}
      {SHOW_DEMO_ANALYTICS && (
        <div className="agent-glass" style={{ marginTop: 20, padding: "16px 20px", borderRadius: "var(--agent-radius-lg)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
            <span style={{ width: 40, height: 40, borderRadius: "50%", background: "rgba(var(--agent-coral-rgb),0.12)", color: "var(--agent-coral-deep)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <Eye size={20} weight="regular" />
            </span>
            <div style={{ minWidth: 0 }}>
              <p style={{ margin: "0 0 2px", fontSize: 14, fontWeight: 600, color: "var(--agent-text-primary)" }}>Want to see Analytics with data?</p>
              <p style={{ margin: 0, fontSize: 12.5, color: "var(--agent-text-secondary)", lineHeight: 1.5 }}>Explore the demo to see what this page looks like once your pipeline gets moving.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={previewDemo ?? (() => launch(true))}
            style={{
              display: "inline-flex", alignItems: "center", gap: 8, flexShrink: 0,
              padding: "9px 16px", borderRadius: "var(--agent-radius-md, 10px)",
              fontSize: 13, fontWeight: 700, cursor: "pointer",
              color: "var(--agent-coral-deep)",
              background: "rgba(var(--agent-coral-rgb),0.12)",
              border: "1px solid rgba(var(--agent-coral-rgb),0.28)",
            }}
          >
            <Eye size={15} weight="bold" />
            View demo analytics
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <line x1="4" y1="12" x2="19" y2="12" />
              <polyline points="13 6 19 12 13 18" />
            </svg>
          </button>
        </div>
      )}

      {node}
    </>
  );
}
