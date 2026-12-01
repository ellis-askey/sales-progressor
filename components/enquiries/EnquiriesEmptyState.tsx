import { ListBullets, Clock } from "@phosphor-icons/react/dist/ssr";
import { EmptyStateLayout, EmptyStateHero, EmptyStateCard } from "@/components/agent/empty-state/EmptyState";

// Enquiries empty state — two framings, chosen by whether the user has ever had
// a sale. With sales (none currently at the enquiries stage) it's the "all clear"
// resting state. Before the first sale it's a first-sale framing instead, so a
// brand-new account isn't told it has "cleared" something it never had.
// (Progression-business owners / internal staff reach this before any sale, since
// their nav isn't gated on self-managed files the way agency users' is.) Info-only:
// there's no user action that creates an enquiry, so the hero carries no CTA.
// Shares the /agent/* empty-state scaffold (components/agent/empty-state/EmptyState.tsx).
export function EnquiriesEmptyState({ hasSales = true }: { hasSales?: boolean }) {
  const title = hasSales ? "No enquiries need your attention" : "Enquiries will appear here";
  const subtext = hasSales
    ? "When enquiries need chasing or reviewing, they'll appear here."
    : "Once a sale reaches the enquiries stage, we'll show you anything that needs chasing or reviewing.";

  return (
    <EmptyStateLayout
      ghost="enquiries"
      hero={<EmptyStateHero title={title} subtext={subtext} />}
      aside={
        <>
          <EmptyStateCard tint="coral" icon={<ListBullets weight="regular" />} title="Everything in one place" desc="See which sales have outstanding enquiries, who's responsible and how long they've been waiting." />
          <EmptyStateCard tint="blue" icon={<Clock weight="regular" />} title="Know what needs chasing" desc="See where replies are outstanding and what needs following up." />
        </>
      }
    />
  );
}
