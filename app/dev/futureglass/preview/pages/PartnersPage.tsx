"use client";

// Partners — the referral directory of conveyancers and mortgage brokers the
// agency works with. Search and filter a local, invented list (isolated preview:
// no directory service, no fetch). Each row shows the working relationship: how
// many referrals, the fee received, and the current standing.

import { useMemo, useState, type ReactNode } from "react";
import { MagnifyingGlass, Scales, Bank, Buildings } from "@phosphor-icons/react";
import { SxInput, SxChip } from "../../studio/primitives";
import { PkPageHead, PkSection, PkCard, PkPill, PkEmpty, fmtGBPk } from "../kit/PageKit";

type Kind = "Conveyancer" | "Broker";
type Status = "Preferred" | "Active" | "Review" | "Paused";
type Partner = { id: string; name: string; kind: Kind; town: string; referrals: number; feePence: number; status: Status };

const STATUS_TONE: Record<Status, "ok" | "info" | "warn" | "neutral"> = { Preferred: "info", Active: "ok", Review: "warn", Paused: "neutral" };

const PARTNERS: Partner[] = [
  { id: "p1", name: "Oakfield Legal", kind: "Conveyancer", town: "Harrow", referrals: 42, feePence: 1_260_000_00, status: "Preferred" },
  { id: "p2", name: "Marsh & Hartley Conveyancing", kind: "Conveyancer", town: "Ruislip", referrals: 28, feePence: 742_000_00, status: "Active" },
  { id: "p3", name: "Pennington Law", kind: "Conveyancer", town: "Pinner", referrals: 11, feePence: 318_000_00, status: "Review" },
  { id: "p4", name: "Chiltern Mortgage Partners", kind: "Broker", town: "Northwood", referrals: 36, feePence: 540_000_00, status: "Preferred" },
  { id: "p5", name: "Beckett & Rowe Finance", kind: "Broker", town: "Stanmore", referrals: 19, feePence: 285_000_00, status: "Active" },
  { id: "p6", name: "Wexley Home Loans", kind: "Broker", town: "Wembley", referrals: 4, feePence: 62_000_00, status: "Paused" },
];

type Filter = "all" | "Conveyancer" | "Broker";
const KIND_ICON: Record<Kind, ReactNode> = { Conveyancer: <Scales size={18} />, Broker: <Bank size={18} /> };

export function PartnersPage() {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PARTNERS.filter((p) => filter === "all" || p.kind === filter)
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.town.toLowerCase().includes(q));
  }, [query, filter]);

  const chips: { value: Filter; label: string }[] = [
    { value: "all", label: "All" },
    { value: "Conveyancer", label: "Conveyancers" },
    { value: "Broker", label: "Brokers" },
  ];

  return (
    <div className="px-enter">
      <PkPageHead eyebrow="Referrals" title="Partners" sub="The conveyancers and brokers you refer to, and how each relationship is performing." />

      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 220, maxWidth: 360 }}>
          <SxInput value={query} onChange={setQuery} placeholder="Search by name or town" leftIcon={<MagnifyingGlass size={16} />} />
        </div>
        <div style={{ display: "flex", gap: 7 }}>
          {chips.map((c) => <SxChip key={c.value} active={filter === c.value} onClick={() => setFilter(c.value)}>{c.label}</SxChip>)}
        </div>
      </div>

      <PkSection>
        {results.length === 0 ? (
          <PkCard soft>
            <PkEmpty icon={<Buildings size={22} />} title="No partners match" desc="Try a different name or town, or clear the filter to see everyone." />
          </PkCard>
        ) : (
          <PkCard>
            <div className="pk-rows">
              {results.map((p) => (
                <div key={p.id} className="pk-row" data-interactive="true">
                  <span style={{ width: 40, height: 40, borderRadius: 10, display: "grid", placeItems: "center", background: "var(--sx-sunken)", color: "var(--sx-text-2)" }}>
                    {KIND_ICON[p.kind]}
                  </span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="pk-addr">{p.name}</div>
                    <div className="pk-metaline" style={{ fontSize: 12 }}><span>{p.kind}</span><span className="sep" /><span>{p.town}</span></div>
                  </div>
                  <div style={{ textAlign: "right", minWidth: 72 }}>
                    <div style={{ fontSize: 14, fontWeight: 540, color: "var(--sx-text)", fontVariantNumeric: "tabular-nums" }}>{p.referrals}</div>
                    <div className="pk-stat-label">referrals</div>
                  </div>
                  <div style={{ textAlign: "right", minWidth: 72 }}>
                    <div style={{ fontSize: 14, fontWeight: 540, color: "var(--sx-text)", fontVariantNumeric: "tabular-nums" }}>{fmtGBPk(p.feePence)}</div>
                    <div className="pk-stat-label">fee received</div>
                  </div>
                  <PkPill tone={STATUS_TONE[p.status]}>{p.status}</PkPill>
                </div>
              ))}
            </div>
          </PkCard>
        )}
      </PkSection>
    </div>
  );
}
