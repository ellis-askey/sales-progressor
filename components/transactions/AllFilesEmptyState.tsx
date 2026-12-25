"use client";

import Link from "next/link";
import { Plus, ShieldWarning, ListChecks, CalendarCheck } from "@phosphor-icons/react";
import { useDemoExplore } from "@/components/transactions-v2/useDemoExplore";
import { EmptyStateLayout, EmptyStateHero, EmptyStateCard } from "@/components/agent/empty-state/EmptyState";

// `audience` picks the copy + primary CTA. A progression-business owner starts
// with a CLIENT (their sales hang off clients they add), so their hero points
// at /agent/clients; an agency starts with a sale. Everything else is shared.
export function AllFilesEmptyState({ audience = "agency", hasClients = false, previewDemo }: { previewDemo?: () => void; audience?: "agency" | "progressor"; hasClients?: boolean }) {
  const { launch, node } = useDemoExplore({ glass: true });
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
            cta={<>
              <Link href={ctaHref} className="agent-btn agent-btn-primary agent-btn-md" style={{ textDecoration: "none" }}>
                <Plus size={16} weight="bold" />
                {ctaLabel}
              </Link>
              {!isProg && (
                <button type="button" className="agent-btn agent-btn-secondary agent-btn-md" onClick={previewDemo ?? (() => launch(true))}>
                  Explore demo sale
                </button>
              )}
            </>}
          />
        }
        aside={
          <>
            <EmptyStateCard tint="coral" icon={<ShieldWarning weight="regular" />} title="Spot at-risk sales early" desc="See which sales are starting to drift, with live risk indicators that help you act before problems escalate." />
            <EmptyStateCard tint="blue" icon={<ListChecks weight="regular" />} title="See each sale's next step" desc="Know what needs to happen next, directly from your Files list, without opening every sale." />
            <EmptyStateCard tint="green" icon={<CalendarCheck weight="regular" />} title="Know what's exchanging when" desc="See target exchange dates and filter sales expected this week or month." />
          </>
        }
      />
      {node}
    </>
  );
}
