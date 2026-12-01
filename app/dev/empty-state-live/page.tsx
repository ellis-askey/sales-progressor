"use client";

// Dev-only verification: renders the REAL migrated empty-state components (not a
// mock) on the app background, to confirm the shared EmptyState scaffold works
// end-to-end after the family migration. 404 in production.

import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";

import { useEffect, useState } from "react";
import { notFound } from "next/navigation";
import AppBackground from "@/components/decor/AppBackground";
import { RemindersEmptyState } from "@/components/agent/RemindersEmptyState";
import { ChainsEmptyState } from "@/components/agent/ChainsEmptyState";
import { AutoEmailsEmptyState } from "@/components/agent/AutoEmailsEmptyState";
import { HubEmptyState } from "@/components/agent/HubEmptyState";
import { AnalyticsEmptyState } from "@/components/analytics/AnalyticsEmptyState";
import { ProgressionOwnerEmptyState } from "@/components/agent/ProgressionOwnerEmptyState";
import type { BusinessClientStage } from "@/lib/services/progression-clients";

const ownerStage = { total: 0, pending: 0, sampleName: null } as unknown as BusinessClientStage;

const SECTIONS: { title: string; node: React.ReactNode }[] = [
  { title: "Reminders", node: <RemindersEmptyState isOwner={false} hasClients isAgency /> },
  { title: "Hub", node: <HubEmptyState userId="dev" canCreateSale progressorName={null} /> },
  { title: "Analytics", node: <AnalyticsEmptyState audience="agency" hasClients={false} /> },
  { title: "Owner home", node: <ProgressionOwnerEmptyState stage={ownerStage} /> },
  { title: "Chains", node: <ChainsEmptyState /> },
  { title: "Automated emails", node: <AutoEmailsEmptyState /> },
];

export default function EmptyStateLiveDevPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    document.documentElement.dataset.theme = theme === "dark" ? "dark" : "sunset";
  }, [theme]);

  return (
    <div style={{ minHeight: "100vh", position: "relative" }}>
      <AppBackground />
      <div style={{ maxWidth: 1240, margin: "0 auto", padding: "28px 28px 120px" }}>
        <p style={{ fontSize: 12, fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--agent-coral-deep)", margin: "0 0 20px" }}>/dev · live empty states (real components)</p>
        {SECTIONS.map((s) => (
          <section key={s.title} style={{ marginBottom: 56 }}>
            <h1 style={{ fontSize: "var(--agent-text-h1)", fontWeight: 700, letterSpacing: "-0.02em", margin: "0 0 18px", color: "var(--agent-text-primary)" }}>{s.title}</h1>
            {s.node}
          </section>
        ))}
      </div>
      <div style={{ position: "fixed", bottom: 18, right: 18, zIndex: 50 }}>
        <button type="button" onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))} style={{ cursor: "pointer", fontSize: 12, fontWeight: 700, padding: "8px 14px", borderRadius: 10, color: "var(--agent-text-primary)", background: "var(--agent-glass-bg-strong)", border: "1px solid var(--agent-border-strong)" }}>
          {theme === "light" ? "Dark" : "Light"}
        </button>
      </div>
    </div>
  );
}
