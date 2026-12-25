"use client";

import type { ReactNode } from "react";
import { EmptyStateHero, EmptyStateLayout } from "@/components/agent/empty-state/EmptyState";
import "./future-clients.css";
import "./client-first-look.css";

export function ClientFirstLook({ controls, preview }: { controls: ReactNode; preview?: ReactNode }) {
  return (
    <EmptyStateLayout
      ghost="clients"
      hero={
        <div className="client-intro">
          <EmptyStateHero
            title="Add your first client"
            subtext="Invite a new agency or connect with one already on Sales Progressor. Each agency sees only its own sales."
          />
          {preview && <div className="cp-hero client-invitation">{preview}</div>}
        </div>
      }
      aside={null}
      inline={<section className="est-inline" aria-label="Add your first client">{controls}</section>}
    />
  );
}
