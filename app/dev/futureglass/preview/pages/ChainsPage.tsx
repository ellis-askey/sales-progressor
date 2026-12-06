"use client";

// Chains — the agency-wide chain workspace. Faithful to the real /agent/chains:
// a private, own-side view of every property chain this agency touches. The left
// rail lists each chain; the right pane is the selected chain seen three ways —
// a vertical Timeline ladder (top of chain at the top), a schematic Map of the
// chain's shape, and a simulated Activity feed of chain-wide check-ins. Every
// node that is a tracked file in this book opens the real property file; external
// agencies' links appear as unlinked stubs (we only ever see our own side).
// Entirely in-memory against the preview store — no production calls.

import { useState } from "react";
import {
  LinkSimple, House, Buildings, ArrowUp, Warning, ShieldCheck, ArrowRight,
} from "@phosphor-icons/react";
import { usePreview } from "../state/preview-context";
import type { Chain, ChainNode, RiskLevel } from "../data/fixtures";
import { SxSegmented } from "../../studio/primitives";
import {
  PkPageHead, PkSection, PkCard, PkPill, PkEmpty, PxBtn, fmtRelative, fmtDate,
} from "../kit/PageKit";

type ChainView = "timeline" | "map" | "activity";

// ── node helpers ──────────────────────────────────────────────────────────────
const nodeDotColour = (n: ChainNode) =>
  n.exchangeReady ? "var(--sx-ok)" : n.health === "at_risk" || n.health === "gone_quiet" ? "var(--sx-err)" : "var(--sx-warn)";

const ROLE_LABEL: Record<ChainNode["role"], string> = {
  this: "This sale", onward: "Onward purchase", below: "Below in chain",
};

function chainHealth(chain: Chain): { atRisk: number; watch: number; ready: number; total: number } {
  const n = chain.nodes;
  return {
    atRisk: n.filter((x) => x.health === "at_risk" || x.health === "gone_quiet").length,
    watch: n.filter((x) => x.health === "watch").length,
    ready: n.filter((x) => x.exchangeReady).length,
    total: n.length,
  };
}

function summaryPill(h: ReturnType<typeof chainHealth>) {
  if (h.atRisk > 0) return { tone: "risk" as const, label: `${h.atRisk} at risk` };
  if (h.watch > 0) return { tone: "warn" as const, label: `${h.watch} to watch` };
  return { tone: "ok" as const, label: `${h.ready} of ${h.total} ready` };
}

// ── simulated chain-wide activity (derived from the nodes, invented locally) ────
const DAY = 86400000;
const BASE = Date.parse("2026-12-07T09:00:00.000Z");
const ago = (d: number, h = 0) => new Date(BASE - d * DAY - h * 3600000).toISOString();

type ChainEvent = { id: string; title: string; meta: string; at: string; tone: RiskLevel | "info" };

function buildChainActivity(chain: Chain): ChainEvent[] {
  const ordered = [...chain.nodes].sort((a, b) => b.position - a.position);
  const out: ChainEvent[] = [];
  ordered.forEach((n, i) => {
    const where = n.address;
    if (n.exchangeReady) {
      out.push({ id: `${n.id}-r`, title: `${n.agencyName} confirmed ${n.role === "this" ? "we're" : "they're"} ready to exchange`, meta: where, at: ago(i, i * 3), tone: "none" });
    } else if (n.health === "at_risk" || n.health === "gone_quiet") {
      out.push({ id: `${n.id}-x`, title: `Chased ${n.agencyName}, no reply yet on ${n.stageLabel.toLowerCase()}`, meta: where, at: ago(i + 1, 2), tone: "at_risk" });
    } else {
      out.push({ id: `${n.id}-p`, title: `${n.agencyName}: ${n.stageLabel.toLowerCase()} in progress`, meta: where, at: ago(i + 1, i), tone: n.health === "watch" ? "watch" : "info" });
    }
  });
  out.push({ id: `${chain.id}-link`, title: "You linked this property to the chain", meta: "Private to Horizon Residential", at: ago(ordered.length + 2), tone: "info" });
  return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

// ── page ────────────────────────────────────────────────────────────────────
export function ChainsPage() {
  const p = usePreview();
  const [selId, setSelId] = useState<string | null>(null);
  const [view, setView] = useState<ChainView>("timeline");

  if (p.chains.length === 0) {
    return (
      <div className="px-enter">
        <PkPageHead
          eyebrow="Chains"
          title="Chain workspace"
          sub="Link a property to its onward and related sales to watch the whole chain move together, from your private, own-side view."
          actions={<PxBtn variant="primary" icon={<LinkSimple size={15} />} onClick={() => p.bar.triggers.chain()}>Link property</PxBtn>}
        />
        <PkCard soft>
          <PkEmpty
            icon={<LinkSimple size={22} />}
            title="No chains yet"
            desc="When you link a sale to an onward purchase, the chain appears here with each party's progress, health and readiness to exchange."
            action={<PxBtn variant="primary" onClick={() => p.bar.triggers.chain()}>Link your first property</PxBtn>}
          />
        </PkCard>
      </div>
    );
  }

  const selectedId = selId && p.chains.some((c) => c.id === selId) ? selId : p.chains[0].id;
  const chain = p.chains.find((c) => c.id === selectedId)!;

  return (
    <div className="px-enter">
      <PkPageHead
        eyebrow="Chains"
        title="Chain workspace"
        sub="Every chain this agency is part of, seen from your side. Linked sales open their file; other agencies' links show only what they've shared."
        actions={<PxBtn variant="primary" icon={<LinkSimple size={15} />} onClick={() => p.bar.triggers.chain()}>Link property</PxBtn>}
      />

      <div style={{ display: "grid", gridTemplateColumns: p.viewport === "mobile" ? "1fr" : "320px minmax(0,1fr)", gap: 16, alignItems: "start" }}>
        {/* LEFT — chain list */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
          <div className="pk-section-note" style={{ paddingLeft: 2 }}>{p.chains.length} {p.chains.length === 1 ? "chain" : "chains"}</div>
          {p.chains.map((c) => {
            const h = chainHealth(c);
            const sum = summaryPill(h);
            const active = c.id === selectedId;
            return (
              <button
                key={c.id}
                onClick={() => setSelId(c.id)}
                className="pk-card"
                style={{
                  textAlign: "left", cursor: "pointer", padding: "13px 14px", width: "100%",
                  font: "inherit", display: "flex", flexDirection: "column", gap: 9,
                  borderColor: active ? "var(--coral)" : undefined,
                  boxShadow: active ? "0 0 0 1px var(--coral), var(--sx-shadow-sm)" : undefined,
                }}
                aria-pressed={active}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 560, color: "var(--sx-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</span>
                  <PkPill tone={c.status === "complete" ? "ok" : "info"}>{c.status === "complete" ? "Complete" : "Active"}</PkPill>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className="pk-metaline" style={{ fontSize: 12 }}>
                    <LinkSimple size={13} /> {h.total} {h.total === 1 ? "link" : "links"}
                  </span>
                  <span style={{ flex: 1 }} />
                  <PkPill tone={sum.tone}>{sum.label}</PkPill>
                </div>
              </button>
            );
          })}
          <div className="pk-metaline" style={{ fontSize: 11.5, color: "var(--sx-meta)", paddingLeft: 2, marginTop: 2 }}>
            <ShieldCheck size={13} /> Your private view of the chain
          </div>
        </div>

        {/* RIGHT — selected chain detail */}
        <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 16, fontWeight: 560, color: "var(--sx-text)", letterSpacing: "-0.01em" }}>{chain.name}</div>
              <div className="pk-metaline" style={{ fontSize: 12 }}>{chain.nodes.length} properties in the chain</div>
            </div>
            <SxSegmented
              value={view}
              onChange={(v) => setView(v as ChainView)}
              options={[{ value: "timeline", label: "Timeline" }, { value: "map", label: "Map" }, { value: "activity", label: "Activity" }]}
            />
          </div>

          {view === "timeline" && <TimelineView chain={chain} />}
          {view === "map" && <MapView chain={chain} />}
          {view === "activity" && <ActivityView chain={chain} />}
        </div>
      </div>
    </div>
  );
}

// ── Timeline — vertical ladder, top of chain at top ───────────────────────────
function TimelineView({ chain }: { chain: Chain }) {
  const p = usePreview();
  const ordered = [...chain.nodes].sort((a, b) => b.position - a.position);
  return (
    <PkSection title="Timeline" note="Top of the chain first">
      <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 10 }}>
        {ordered.map((n, i) => {
          const isLast = i === ordered.length - 1;
          return (
            <div key={n.id} style={{ position: "relative", display: "flex", gap: 12 }}>
              {/* spine */}
              <div style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center", width: 16, flex: "none" }}>
                <span className="pk-dot" style={{ width: 11, height: 11, marginTop: 20, background: nodeDotColour(n), boxShadow: "0 0 0 3px var(--sx-surface)" }} />
                {!isLast && <span style={{ flex: 1, width: 2, background: "var(--sx-hair)", marginTop: 4 }} />}
              </div>
              {/* node card */}
              <PkCard className="pad" style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                  <span style={{ width: 38, height: 38, flex: "none", borderRadius: 9, display: "grid", placeItems: "center", background: "var(--sx-sunken)", color: "var(--sx-text-2)" }}>
                    {n.fileId ? <House size={18} /> : <Buildings size={18} />}
                  </span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 14, fontWeight: 540, color: "var(--sx-text)" }}>{n.address}</span>
                      <RoleChip role={n.role} />
                      {n.exchangeReady && <PkPill tone="ok">Exchange ready</PkPill>}
                    </div>
                    <div className="pk-metaline" style={{ fontSize: 12, marginTop: 4 }}>
                      <span>{n.agencyName}</span>
                      <span className="sep" />
                      <span>{n.stageLabel}</span>
                      {n.people && <><span className="sep" /><span>{n.people}</span></>}
                    </div>
                    <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      {n.fileId
                        ? <PkPill tone="neutral">In your book</PkPill>
                        : <PkPill tone="neutral">External agency</PkPill>}
                      {(n.health === "at_risk" || n.health === "gone_quiet") && <PkPill tone="risk"><Warning size={12} weight="fill" /> {n.health === "gone_quiet" ? "Gone quiet" : "At risk"}</PkPill>}
                    </div>
                  </div>
                  {n.fileId && (
                    <PxBtn variant="secondary" size="sm" icon={<ArrowRight size={14} />} onClick={() => p.navigate("file", n.fileId!)}>Open file</PxBtn>
                  )}
                </div>
              </PkCard>
            </div>
          );
        })}
      </div>
    </PkSection>
  );
}

function RoleChip({ role }: { role: ChainNode["role"] }) {
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 4, height: 20, padding: "0 8px", borderRadius: 999,
      fontSize: 11, fontWeight: 540, color: "var(--sx-text-2)", background: "var(--sx-sunken)",
    }}>
      {role === "this" && <House size={11} weight="fill" />}
      {ROLE_LABEL[role]}
    </span>
  );
}

// ── Map — a schematic of the chain's shape (CSS/SVG, no WebGL) ─────────────────
function MapView({ chain }: { chain: Chain }) {
  const ordered = [...chain.nodes].sort((a, b) => b.position - a.position);
  return (
    <PkSection title="Map" note="Who sits where, and which way the chain moves">
      <PkCard className="pad">
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0 }}>
          {ordered.map((n, i) => {
            const isLast = i === ordered.length - 1;
            const isThis = n.role === "this";
            return (
              <div key={n.id} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: "100%", maxWidth: 420 }}>
                <div style={{
                  width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "11px 13px", borderRadius: 12,
                  border: `1px solid ${isThis ? "var(--coral)" : "var(--sx-border)"}`,
                  background: "var(--sx-surface)",
                  boxShadow: isThis ? "0 0 0 1px var(--coral)" : "var(--sx-shadow-sm)",
                }}>
                  <span className="pk-dot" style={{ width: 10, height: 10, background: nodeDotColour(n) }} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: isThis ? 560 : 500, color: "var(--sx-text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{n.address}</div>
                    <div className="pk-metaline" style={{ fontSize: 11.5 }}>{n.fileId ? "In your book" : n.agencyName}</div>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 540, color: "var(--sx-text-3)" }}>{ROLE_LABEL[n.role]}</span>
                </div>
                {!isLast && (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", color: "var(--sx-text-3)", padding: "2px 0" }}>
                    <span style={{ width: 2, height: 10, background: "var(--sx-hair)" }} />
                    <ArrowUp size={14} />
                    <span style={{ width: 2, height: 10, background: "var(--sx-hair)" }} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="pk-metaline" style={{ fontSize: 11.5, color: "var(--sx-meta)", justifyContent: "center", marginTop: 14 }}>
          Arrows point up the chain, from first buyer to the top of the chain.
        </div>
      </PkCard>
    </PkSection>
  );
}

// ── Activity — simulated chain-wide check-ins ─────────────────────────────────
function ActivityView({ chain }: { chain: Chain }) {
  const events = buildChainActivity(chain);
  const dotColour = (t: ChainEvent["tone"]) =>
    t === "at_risk" || t === "gone_quiet" ? "var(--sx-err)" : t === "watch" ? "var(--sx-warn)" : t === "none" ? "var(--sx-ok)" : "var(--sx-info)";
  return (
    <PkSection title="Activity" note="Chain-wide check-ins">
      <PkCard>
        <div className="pk-card-body" style={{ paddingTop: "var(--sp-card)" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {events.map((e, i) => (
              <div key={e.id} style={{ display: "flex", gap: 10, padding: "11px 0", borderTop: i === 0 ? undefined : "1px solid var(--sx-hair)" }}>
                <span className="pk-dot" style={{ marginTop: 6, background: dotColour(e.tone) }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13.5, color: "var(--sx-text)" }}>{e.title}</div>
                  <div className="pk-metaline" style={{ fontSize: 11.5, color: "var(--sx-meta)", marginTop: 2 }}>
                    <span>{e.meta}</span>
                    <span className="sep" />
                    <span>{fmtRelative(e.at)}</span>
                    <span className="sep" />
                    <span>{fmtDate(e.at)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </PkCard>
    </PkSection>
  );
}
