"use client";

import {useFirstLookAccess} from "@/components/agent/first-look/Access";
import Link from "next/link";
import { CalendarBlank, Plus, UsersThree, ClockCounterClockwise } from "@phosphor-icons/react";
import { EmptyStateLayout, EmptyStateHero, EmptyStateCard } from "@/components/agent/empty-state/EmptyState";

export type CareStart = "sale" | "client" | "assigned";

export function CareFirstLook({ start, interval, onFrequency, inline }: {
  inline?: React.ReactNode;
  start: CareStart;
  interval: number;
  onFrequency?: () => void;
}) {
  const inPage = useFirstLookAccess() && inline;
  const days = interval === 1 ? "working day" : `${interval} working days`;
  return (
    <EmptyStateLayout
      ghost="care" inline={inline}
      hero={
        <EmptyStateHero
          title="Keep every client in the loop"
          subtext={start === "client"
            ? "Add an agency you work with, then add a sale to start planning updates for its buyers and sellers."
            : "Once you have an active sale, you’ll see which buyers and sellers are due an update and who you last spoke to."}
          cta={<>
            {start !== "assigned" && (
              <Link href={start === "client" ? "/agent/clients" : "/agent/transactions/new"} className="agent-btn agent-btn-primary agent-btn-md">
                <Plus size={16} weight="bold" />
                {start === "client" ? "Add your first client" : "Add your first sale"}
              </Link>
            )}
            {!inPage && onFrequency && <button type="button" className="agent-btn agent-btn-secondary agent-btn-md" onClick={onFrequency}>Set frequency</button>}
          </>}
        />
      }
      aside={<>
        <EmptyStateCard tint="coral" icon={<CalendarBlank />} title="Set your own rhythm"
          desc={`Updates are due every ${days}. You can change this for individual buyers and sellers.`} />
        <EmptyStateCard tint="blue" icon={<UsersThree />} title="See who’s due next"
          desc="Buyers and sellers have separate check-ins. The longest overdue appear first." />
        <EmptyStateCard tint="green" icon={<ClockCounterClockwise />} title="Pick up where you left off"
          desc="See recent calls, emails and progress on the sale before you get in touch." />
      </>}
    />
  );
}
