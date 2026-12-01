"use client";

// Hub onboarding empty state (agency users, no sales yet). Shares the /agent/*
// empty-state scaffold (components/agent/empty-state/EmptyState.tsx): a stone-curve
// hero with two CTAs (add a sale / explore the demo), three "what happens next"
// info cards, and a "Finish setup" bar that opens the Getting-started checklist.

import Link from "next/link";
import { Plus, FolderOpen, ListChecks, UsersThree, UserCircle, ArrowRight } from "@phosphor-icons/react";
import { GlassCard } from "@/components/glass/GlassCard";
import { useDemoExplore } from "@/components/transactions-v2/useDemoExplore";
import { EmptyStateLayout, EmptyStateHero, EmptyStateCard } from "@/components/agent/empty-state/EmptyState";

export function HubEmptyState({ canCreateSale, progressorName = null }: { userId: string; canCreateSale: boolean; progressorName?: string | null }) {
  const { launch, node } = useDemoExplore();

  return (
    <>
      <EmptyStateLayout
        ghost="hub"
        hero={
          <EmptyStateHero
            title="Your pipeline starts with one sale"
            subtext={
              progressorName
                ? `Add your first sale and we'll track its progress alongside ${progressorName}, highlighting what's outstanding and what needs attention.`
                : "Add your first sale and we'll start tracking its progress, what's outstanding and what needs your attention."
            }
            cta={
              <>
                {canCreateSale && (
                  <Link href="/agent/transactions/new" className="agent-btn agent-btn-primary agent-btn-md" style={{ textDecoration: "none" }}>
                    <Plus size={16} weight="bold" />
                    Add your first sale
                  </Link>
                )}
                <button type="button" onClick={() => launch()} className="agent-btn agent-btn-secondary agent-btn-md" style={{ gap: 8 }}>
                  Explore a demo sale
                  <ArrowRight size={15} weight="bold" className="agent-arrow-i" />
                </button>
              </>
            }
          />
        }
        aside={
          <>
            <EmptyStateCard tint="coral" icon={<FolderOpen weight="regular" />} title="Everything in one place" desc="Keep buyers, sellers, solicitors, milestones and documents together on each sale." />
            <EmptyStateCard tint="blue" icon={<ListChecks weight="regular" />} title="Know what needs attention" desc="See what's outstanding, what needs chasing and which sales are falling behind." />
            <EmptyStateCard tint="green" icon={<UsersThree weight="regular" />} title="Keep everyone in the picture" desc="Give clients live progress updates, with solicitor replies and activity saved to the file." />
          </>
        }
        footer={
          <GlassCard glassId="empty-hub-finish" label="Hub empty · Finish setup" style={{ padding: "16px 20px", borderRadius: "var(--agent-radius-lg)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
              <span style={{ color: "var(--agent-coral-deep)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <UserCircle size={20} weight="regular" />
              </span>
              <div style={{ minWidth: 0 }}>
                <p style={{ margin: "0 0 2px", fontSize: 14, fontWeight: 600, color: "var(--agent-text-primary)" }}>Finish setting up your workspace</p>
                <p style={{ margin: 0, fontSize: 12.5, color: "var(--agent-text-secondary)", lineHeight: 1.5 }}>{progressorName ? "Add your details, personalise your branding and invite your team." : "Add your details, personalise your agency and invite your team."}</p>
              </div>
            </div>
            <button type="button" onClick={() => window.dispatchEvent(new Event("sp_open_checklist"))} className="agent-btn agent-btn-primary agent-btn-sm" style={{ flexShrink: 0, gap: 8 }}>
              Continue setup
              <ArrowRight size={15} weight="bold" className="agent-arrow-i" />
            </button>
          </GlassCard>
        }
      />
      {node}
    </>
  );
}
