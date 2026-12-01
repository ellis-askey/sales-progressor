"use client";

// All Files onboarding empty state (agency users, no files yet). Shares the
// /agent/* empty-state scaffold (components/agent/empty-state/EmptyState.tsx): a
// stone-curve hero with the primary CTA, three info cards, a bespoke files ghost,
// and a real "Explore demo sale" card (agency only).

import Link from "next/link";
import { Plus, ShieldWarning, ListChecks, CalendarCheck, Eye } from "@phosphor-icons/react";
import { PromoCard, PromoArrow } from "@/components/agent/PromoCard";
import { useDemoExplore } from "@/components/transactions-v2/useDemoExplore";
import { EmptyStateLayout, EmptyStateHero, EmptyStateCard } from "@/components/agent/empty-state/EmptyState";

// `audience` picks the copy + primary CTA. A progression-business owner starts
// with a CLIENT (their sales hang off clients they add), so their hero points
// at /agent/clients; an agency starts with a sale. Everything else is shared.
export function AllFilesEmptyState({ audience = "agency", hasClients = false }: { audience?: "agency" | "progressor"; hasClients?: boolean }) {
  const { launch, node } = useDemoExplore();
  const isProg = audience === "progressor";
  // A progressor who's already added a client now needs a SALE, not a client
  // (critique #188), so the hero flips to "Add a sale".
  const progNeedsSale = isProg && hasClients;
  const ctaHref = !isProg || progNeedsSale ? "/agent/transactions/new" : "/agent/clients";
  const ctaLabel = !isProg ? "Add your first sale" : progNeedsSale ? "Add a sale" : "Add your first client";
  const subtext = !isProg
    ? "Add your first sale and keep everything together, from offer accepted through to completion."
    : progNeedsSale
      ? "Create a sale for one of your clients and keep everything together, from offer accepted through to completion."
      : "Add your first client, then create a sale to track everything from offer accepted through to completion.";

  return (
    <>
      <EmptyStateLayout
        ghost="files"
        hero={
          <EmptyStateHero
            title="Your pipeline starts here"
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
            <EmptyStateCard tint="coral" icon={<ShieldWarning weight="regular" />} title="Spot at-risk sales early" desc="See which sales are starting to drift, with live risk indicators that help you act before problems escalate." />
            <EmptyStateCard tint="blue" icon={<ListChecks weight="regular" />} title="See each sale's next step" desc="Know what needs to happen next, directly from your Files list, without opening every sale." />
            <EmptyStateCard tint="green" icon={<CalendarCheck weight="regular" />} title="Know what's exchanging when" desc="See target exchange dates and filter sales expected this week or month." />
          </>
        }
        /* Explore demo sale — agency only: the demo action needs an agencyId, which
           a progression-business owner/member (agencyId null) doesn't have. See the
           product note in git history. */
        footer={
          !isProg && (
            <PromoCard
              glassId="empty-allfiles-demo"
              label="All Files empty · Demo card"
              icon={<Eye size={20} weight="fill" />}
              title="See what a sale looks like"
              body="Explore an example property file with milestones, contacts and activity already in place."
              cta={
                <button type="button" onClick={() => launch(true)} className="agent-btn agent-btn-primary agent-btn-sm" style={{ gap: 8 }}>
                  Explore demo sale
                  <PromoArrow />
                </button>
              }
            />
          )
        }
      />
      {node}
    </>
  );
}
