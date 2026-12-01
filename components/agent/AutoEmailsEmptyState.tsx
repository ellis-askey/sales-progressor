"use client";

// Auto emails onboarding empty state. Shares the /agent/* empty-state scaffold
// (components/agent/empty-state/EmptyState.tsx). Shown when a self-progressing
// agency has no automated emails yet (critique #298 — surfaced, not hidden).

import Link from "next/link";
import { Plus, Envelope, PaperPlaneTilt, ChartBar } from "@phosphor-icons/react";
import { EmptyStateLayout, EmptyStateHero, EmptyStateCard } from "@/components/agent/empty-state/EmptyState";

export function AutoEmailsEmptyState() {
  return (
    <EmptyStateLayout
      ghost="autoemails"
      hero={
        <EmptyStateHero
          title="Client updates, taken care of"
          subtext="From milestones to reminders, we'll keep your clients updated automatically, so you can spend less time chasing and more time moving sales forward."
          cta={
            <Link href="/agent/transactions/new" className="agent-btn agent-btn-primary agent-btn-md" style={{ textDecoration: "none" }}>
              <Plus size={16} weight="bold" />
              Add a new sale
            </Link>
          }
        />
      }
      aside={
        <>
          <EmptyStateCard tint="coral" icon={<Envelope weight="regular" />} title="Every milestone, covered" desc="Send branded updates as each sale progresses, keeping clients informed from instruction to completion." />
          <EmptyStateCard tint="blue" icon={<PaperPlaneTilt weight="regular" />} title="Chasing, without the hassle" desc="Automatically follow up on overdue updates, on your schedule and on your behalf." />
          <EmptyStateCard tint="green" icon={<ChartBar weight="regular" />} title="Know who's up to date" desc="See what's been sent, opened and replied to, all in one place." />
        </>
      }
    />
  );
}
