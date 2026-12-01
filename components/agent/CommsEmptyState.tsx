import { ChatCircleDots, ChartLineUp, SealCheck } from "@phosphor-icons/react/dist/ssr";
import { EmptyStateLayout, EmptyStateHero, EmptyStateCard } from "@/components/agent/empty-state/EmptyState";

// Updates onboarding empty state (agency users, no updates yet). Shares the
// /agent/* empty-state scaffold (components/agent/empty-state/EmptyState.tsx).
// There's no user action that creates an update, so the hero carries no CTA.
export function CommsEmptyState({ progressorName = null }: { progressorName?: string | null }) {
  const subtext = progressorName
    ? `Updates across your sales, including activity from ${progressorName}, will appear here as they happen.`
    : "Updates from across your sales will appear here as they happen.";

  return (
    <EmptyStateLayout
      ghost="updates"
      hero={<EmptyStateHero title="Nothing to catch up on yet" subtext={subtext} />}
      aside={
        <>
          <EmptyStateCard tint="coral" icon={<ChatCircleDots weight="regular" />} title="Solicitor replies, without the chasing" desc="See replies to automatic chases, including any dates or updates provided by solicitors." />
          <EmptyStateCard tint="blue" icon={<ChartLineUp weight="regular" />} title="See every sale's progress" desc="View each sale's current stage, progress towards completion and what needs attention next." />
          <EmptyStateCard tint="green" icon={<SealCheck weight="regular" />} title="See who confirmed each step" desc="Know when a buyer, seller or solicitor confirms a milestone, and who confirmed it." />
        </>
      }
    />
  );
}
