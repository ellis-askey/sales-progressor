"use client";

// Reminders (work-queue) onboarding empty state. Shares the /agent/* empty-state
// scaffold (components/agent/empty-state/EmptyState.tsx): a stone-curve hero, the
// info cards in the right column, and a bespoke ghost. Design: /dev/empty-states-all.
//
// Only the EXTERNAL progression business reaches this: an agency agent is gated
// out of Reminders until they have an active self-progressed sale
// (agencyUserHasSelfManagedFiles), at which point the list is non-empty. So the
// copy is progressor-facing. Owner with no clients -> add a client; owner/member
// whose business has clients -> add a sale; a team member with no clients can do
// neither, so no CTA.

import Link from "next/link";
import { Plus, Bell, UsersThree, ShieldWarning } from "@phosphor-icons/react";
import { EmptyStateLayout, EmptyStateHero, EmptyStateCard } from "@/components/agent/empty-state/EmptyState";

export function RemindersEmptyState({ isOwner, hasClients, isAgency = false }: { isOwner: boolean; hasClients: boolean; isAgency?: boolean }) {
  // isAgency (critique #298): an agency user who doesn't progress its own files
  // yet. Agency-facing copy, not the external-progression-business wording.
  const cta = isAgency
    ? { label: "Add a new sale", href: "/agent/transactions/new" }
    : hasClients
    ? { label: "Add a new sale", href: "/agent/transactions/new" }
    : isOwner
      ? { label: "Add your first client", href: "/agent/clients" }
      : null;

  const subtext = isAgency
    ? "As your sales progress, we'll bring every chase and follow-up together so nothing gets overlooked."
    : hasClients
    ? "As your clients' sales progress, we'll bring every chase and follow-up together so nothing gets overlooked."
    : isOwner
      ? "Add your first client and their sales to start tracking chases and follow-ups across your business."
      : "Chases and follow-ups will appear here as your business's sales progress.";

  return (
    <EmptyStateLayout
      ghost="reminders"
      hero={
        <EmptyStateHero
          title="Your chases will appear here"
          subtext={subtext}
          cta={cta && (
            <Link href={cta.href} className="agent-btn agent-btn-primary agent-btn-md" style={{ textDecoration: "none" }}>
              <Plus size={16} weight="bold" />
              {cta.label}
            </Link>
          )}
        />
      }
      aside={
        <>
          <EmptyStateCard tint="coral" icon={<Bell weight="regular" />} title="Chases surface automatically" desc="See what needs chasing and when, as each sale progresses." />
          <EmptyStateCard tint="blue" icon={<UsersThree weight="regular" />} title="Know who to follow up with" desc="Identify who's responsible for the next update, so you're chasing the right person." />
          <EmptyStateCard tint="green" icon={<ShieldWarning weight="regular" />} title="Keep every sale moving" desc="See overdue and upcoming chases at a glance, so outstanding work doesn't get forgotten." />
        </>
      }
    />
  );
}
