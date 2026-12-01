"use client";

// Chains onboarding empty state. Shares the /agent/* empty-state scaffold
// (components/agent/empty-state/EmptyState.tsx). Shown when a self-progressing
// agency has no chains yet (critique #298 — surfaced, not hidden from the nav).

import Link from "next/link";
import { Plus, LinkSimple, MagnifyingGlass, ChatCircleDots } from "@phosphor-icons/react";
import { EmptyStateLayout, EmptyStateHero, EmptyStateCard } from "@/components/agent/empty-state/EmptyState";

export function ChainsEmptyState() {
  return (
    <EmptyStateLayout
      ghost="chains"
      hero={
        <EmptyStateHero
          title="See the bigger picture"
          subtext="Follow the whole chain, not just your sale. See how every link is progressing and spot anything that could delay exchange."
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
          <EmptyStateCard tint="coral" icon={<LinkSimple weight="regular" />} title="Every link in view" desc="See the properties above and below your sale, and how each one is progressing." />
          <EmptyStateCard tint="blue" icon={<MagnifyingGlass weight="regular" />} title="Spot what's holding things up" desc="Find delays across the chain, so you know where to focus your attention." />
          <EmptyStateCard tint="green" icon={<ChatCircleDots weight="regular" />} title="Keep everyone in the loop" desc="Share progress with the people involved, so everyone knows where things stand." />
        </>
      }
    />
  );
}
