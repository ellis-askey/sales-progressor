"use client";

// Hub onboarding empty state for a progression-business OWNER with no files yet
// (docs/active/progression-businesses/10-signup-team-billing-spec.md, S7). A
// progressor's pipeline starts with a CLIENT, not a sale, so this points at
// adding the first client rather than "add your first sale". Shares the /agent/*
// empty-state scaffold (components/agent/empty-state/EmptyState.tsx); the copy and
// CTA target are what differ from the agency Hub empty state.

import Link from "next/link";
import { Handshake, ListChecks, UsersThree, Plus } from "@phosphor-icons/react";
import type { BusinessClientStage } from "@/lib/services/progression-clients";
import { EmptyStateLayout, EmptyStateHero, EmptyStateCard } from "@/components/agent/empty-state/EmptyState";

export function ProgressionOwnerEmptyState({ stage }: { stage: BusinessClientStage }) {
  // Three onboarding stages (critique #188):
  //  - no clients yet            -> add your first client
  //  - client(s) added, no sales -> add their first sale (you can start before
  //                                 their agent accepts the invite)
  const hasClients = stage.total > 0;
  const who = stage.sampleName ?? "your client";

  const heroTitle = hasClients ? "Now add their first sale" : "Your pipeline starts with your first client";
  // The invited-but-not-yet-accepted sub gets a shorter line on mobile.
  const invitedPending = hasClients && stage.pending > 0;
  const deskSub = `You've added ${who}. You can start progressing their sales straight away, even before they accept their invitation. We'll keep track of progress, outstanding work and what needs your attention.`;
  const mobSub = `${who} is ready. You can start progressing their sales without waiting for them to accept their invitation.`;
  const heroSub = !hasClients
    ? "Add an estate agent you work with, then create their first sale. We'll help you track progress, outstanding work and what needs your attention."
    : `Add a sale for ${who} and start progressing it. We'll track what's happening, what's outstanding and what needs your attention.`;
  const ctaHref = hasClients ? "/agent/transactions/new" : "/agent/clients";
  const ctaLabel = hasClients ? "Add a sale" : "Add your first client";

  const subtext = invitedPending ? (
    <>
      <span className="poes-desk">{deskSub}</span>
      <span className="poes-mob">{mobSub}</span>
    </>
  ) : heroSub;

  return (
    <>
      <EmptyStateLayout
        ghost="owner"
        hero={
          <EmptyStateHero
            title={heroTitle}
            subtext={subtext}
            cta={
              <Link href={ctaHref} className="agent-btn agent-btn-primary agent-btn-md" style={{ textDecoration: "none" }}>
                {hasClients ? <Plus size={16} weight="bold" /> : <Handshake size={16} weight="bold" />}
                {ctaLabel}
              </Link>
            }
          />
        }
        aside={
          <>
            <EmptyStateCard tint="coral" icon={<Handshake weight="regular" />} title="Add the agents you work with" desc="Give each agent their own login and access to their sales, while you manage your entire client portfolio." />
            <EmptyStateCard tint="blue" icon={<ListChecks weight="regular" />} title="Create and progress their sales" desc="Manage every sale from offer accepted to completion, with milestones, chasing and documents in one place." />
            <EmptyStateCard tint="green" icon={<UsersThree weight="regular" />} title="Keep everyone in the picture" desc="Buyers and sellers see you as their point of contact and can follow their sale's progress." />
          </>
        }
      />
      <style>{`
        .poes-mob { display: none; }
        @media (max-width: 600px) {
          .poes-desk { display: none; }
          .poes-mob { display: inline; }
        }
      `}</style>
    </>
  );
}
