"use client";

// Option 2: the chains "Push to exchange" tab. Every sale of yours that's ready
// on both sides but waiting on its chain, each expanding into the SAME
// ExchangeChecklist the file Overview uses — so ticking a party ready here shows
// on the file too. Critique 2026-10-02.

import { useState } from "react";
import { CaretDown } from "@phosphor-icons/react";
import { ExchangeChecklist } from "@/components/chain/ExchangeChecklist";
import { Pill } from "@/components/ui/Pill";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { SectionDisclosure } from "@/components/ui/SectionDisclosure";
import { PropertyAddress } from "@/components/ui/PropertyAddress";
import { useGlassTag } from "@/lib/glass/use-glass-tag";
import type { ExchangePushSummary } from "@/lib/services/exchange-push";

export function ExchangePushList({ files, futureGlass = false, specimen = false }: { futureGlass?: boolean; specimen?: boolean; files: ExchangePushSummary[] }) {
  // First card open by default so the tab lands on something to work.
  const [open, setOpen] = useState<Set<string>>(() => new Set(files.slice(0, 1).map((f) => f.transactionId)));
  // Baked default (Ellis's export, 2026-10-29): light v02 (faint glass), dark
  // cs-053799eb (frosted main). Per-call baseline; the inline bg/border below
  // drop out via cardTag.picked so the glass owns the surface.
  const cardTag = useGlassTag("chains-push-card", "Chains · push-to-exchange card", { light: "v02", dark: "cs-053799eb" });

  function toggle(id: string) {
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div>
      {/* Card expander header — hover + press background (critique #298). */}
      <style>{`
        .exchpush-head { background: transparent; transition: background 130ms ease; }
        .exchpush-head:hover { background: var(--agent-hover-shade, rgba(42,23,16,0.04)); }
        .exchpush-head:active { background: var(--agent-hover-shade, rgba(42,23,16,0.07)); }
      `}</style>
      <p style={{ margin: "0 0 14px", fontSize: 13, color: "var(--agent-text-muted)", lineHeight: 1.5 }}>
        Your sales that are ready, waiting on their chains. Tick each party as you confirm them. Closest to done first.
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {files.map((f) => {
          const isOpen = open.has(f.transactionId);
          if (futureGlass) return (
            <SectionDisclosure key={f.transactionId} contained open={isOpen} onToggle={() => toggle(f.transactionId)}
              label={<span className="fg-exchange-disclosure-label">
                <PropertyThumb photoUrl={f.push.rows.find(row => row.isUs)?.photoUrl ?? null} size={36} />
                <PropertyAddress address={f.address} />
              </span>}
              right={f.allReady ? <span className="fg-exchange-ready">Ready to book</span> : undefined}>
              <ExchangeChecklist futureGlass push={f.push} specimen={specimen} />
            </SectionDisclosure>
          );
          return (
            <div
              key={f.transactionId}
              className={cardTag.className}
              {...cardTag.props}
              style={{ borderRadius: 14, overflow: "hidden", ...(cardTag.picked ? {} : { border: "1px solid var(--agent-border-subtle)", background: "var(--agent-surface-elevated, #fff)", boxShadow: "0 1px 2px rgba(42,23,16,0.04)" }) }}
            >
              <button
                type="button"
                className="exchpush-head"
                onClick={() => toggle(f.transactionId)}
                aria-expanded={isOpen}
                style={{ width: "100%", display: "flex", alignItems: "center", gap: 13, padding: "14px 15px", border: 0, cursor: "pointer", textAlign: "left", fontFamily: "inherit" }}
              >
                <PropertyThumb photoUrl={f.push.rows.find((r) => r.isUs)?.photoUrl ?? null} size={40} />
                <span style={{ flex: 1, minWidth: 0 }}>
                  <PropertyAddress address={f.address} />
                </span>
                {f.allReady && (
                  <Pill tone="success" outline>Ready to book</Pill>
                )}
                <span aria-hidden style={{ display: "inline-flex", transition: "transform 250ms ease", transform: isOpen ? "rotate(180deg)" : "none" }}>
                  <CaretDown size={13} weight="bold" style={{ color: "var(--agent-text-muted)" }} />
                </span>
              </button>
              <div style={{ display: "grid", gridTemplateRows: isOpen ? "1fr" : "0fr", transition: "grid-template-rows 320ms cubic-bezier(0.4,0,0.2,1)" }}>
                <div style={{ overflow: "hidden" }}>
                  <div style={{ padding: "2px 14px 16px" }}>
                    <ExchangeChecklist futureGlass={false} push={f.push} specimen={specimen} />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
