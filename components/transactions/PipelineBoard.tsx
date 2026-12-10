"use client";

// All Files → Pipeline view. The whole active book laid out across the six
// conveyancing stages, each column carrying a count and the fees riding on
// it. Stage placement is derived server-side (getPipelineStageMap) from the
// milestone engine, so this component is pure presentation: group the rows
// it's handed by their stage, total the fees, render. The busiest stage is
// flagged so a log-jam shows itself before you read a card.

import Link from "next/link";
import { useState } from "react";
import { motion, MotionConfig } from "motion/react";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { AvatarIdentity } from "@/components/ui/AvatarIdentity";
import { SelectableList } from "@/components/ui/SelectableList";
import { buttonClasses } from "@/components/arc/button/button";
import { EmptyState } from "@/components/arc/empty-state/empty-state";
import { FileText, Files, Coins, MagnifyingGlass, ChatCircleText, NotePencil, ArrowsLeftRight, Key, Flame } from "@phosphor-icons/react";
import { PropertyThumb } from "@/components/ui/PropertyThumb";
import { DISPLAY_STAGES, type DisplayStageKey } from "@/lib/milestones/display-stages";
import type { TransactionRow } from "./TransactionTable";
import { riskLevelForRow } from "./TransactionRowView";
import type { Tenure } from "@prisma/client";
import { gbpFull } from "./money";
import { useEdgeFadeMask } from "@/lib/agent/use-edge-fade";
import { GlassCard } from "@/components/glass/GlassCard";
import { usePickForCard } from "@/lib/glass/context";
import { classFor, DEFAULT_VARIANT } from "@/lib/glass/variants";

// The board reads a few fee/price fields that aren't on the shared
// TransactionRow type but ARE present on the live rows (listTransactions
// spreads them + coerces the Decimals to numbers). Declared optional here so
// the full rows pass through without widening the shared type.
export type PipelineRow = TransactionRow & {
  purchasePrice?: number | null;
  tenure?: Tenure | null;
  agentFeeAmount?: number | null;
  agentFeePercent?: number | null;
  referralFee?: number | null;
  brokerReferralFee?: number | null;
  onwardBrokerReferralFee?: number | null;
  // Server-resolved display fee (pence): our progression income for internal
  // staff, the agency's own gross fee otherwise. See listTransactions.
  feePence?: number;
};

// Per-stage icon — the tinted icon-in-circle style used on the Enquiries /
// Completions section headers.
const STAGE_ICON: Record<DisplayStageKey, typeof FileText> = {
  instructed: FileText,
  draft_pack: Files,
  finances: Coins,
  searches: MagnifyingGlass,
  enquiries: ChatCircleText,
  contracts: NotePencil,
  exchange: ArrowsLeftRight,
  completion: Key,
};

// The fee shown for a file, in pence. Prefer the server-resolved feePence —
// OUR progression income for internal staff, the agency's own gross fee (agent
// commission + solicitor/broker referrals) otherwise. Falls back to the
// agency-fee maths for any row predating the field. Every workspace fee display
// (strip / forecast / pipeline / map) reads this one function.
function fileFeePence(r: PipelineRow): number {
  if (typeof r.feePence === "number") return r.feePence;
  const commission =
    r.agentFeeAmount != null
      ? r.agentFeeAmount
      : r.agentFeePercent != null && r.purchasePrice != null
        ? Math.round((r.purchasePrice * r.agentFeePercent) / 100)
        : 0;
  return commission + (r.referralFee ?? 0) + (r.brokerReferralFee ?? 0) + (r.onwardBrokerReferralFee ?? 0);
}

export { fileFeePence };

function splitAddress(address: string): { line: string; location: string } {
  const parts = address.split(",").map((p) => p.trim());
  if (parts.length <= 1) return { line: address, location: "" };
  return { line: parts.slice(0, -2).join(", ") || parts[0], location: parts.slice(-2).join(", ") };
}

// Risk via the shared riskLevelForRow — the same score the List's Risk chip
// and the "At risk" segment use. high → "At risk", medium → "Watch".
function riskTag(r: PipelineRow): { label: string; cls: string } | null {
  const level = riskLevelForRow(r);
  if (level === "high") return { label: "At risk", cls: "risk" };
  if (level === "medium") return { label: "Watch", cls: "watch" };
  return null;
}

function riskRank(r: PipelineRow): number {
  const level = riskLevelForRow(r);
  if (level === "high") return 0;
  if (level === "medium") return 1;
  return 2;
}

export function PipelineBoard({
  transactions,
  stageByTx,
  basePath,
  futureGlass = false,
  showAgency = false,
}: {
  transactions: PipelineRow[];
  stageByTx: Record<string, DisplayStageKey>;
  basePath: string;
  futureGlass?: boolean;
  showAgency?: boolean;
}) {
  // Edge-fade the carousel: whichever side is clipped fades, and the fade drops
  // on an edge once you've scrolled fully to it (no fade over the Instructed /
  // Completion cards when you're against that side). Hook must run before the
  // empty-state early return below.
  const { ref: scrollRef, onScroll, mask } = useEdgeFadeMask();
  // One shared pick for every property card (Design Lab · "Pipeline · property
  // card"). The hook runs once at the top (not per-card) so it obeys the rules
  // of hooks; all cards render the chosen variant. The column cards use
  // <GlassCard> directly.
  const cardVariant = usePickForCard("files-pipeline-card") ?? DEFAULT_VARIANT;

  const active = transactions.filter((t) => t.status === "active");

  // Group into the six stages, preserving DISPLAY_STAGES order. At-risk first,
  // then by fee value descending.
  const grouped = DISPLAY_STAGES.map((stage) => {
    const files = active
      .filter((t) => (stageByTx[t.id] ?? "instructed") === stage.key)
      .sort((a, b) => riskRank(a) - riskRank(b) || fileFeePence(b) - fileFeePence(a));
    const feeTotal = files.reduce((sum, f) => sum + fileFeePence(f), 0);
    const atRisk = files.filter((f) => riskLevelForRow(f) === "high").length;
    return { ...stage, files, feeTotal, atRisk };
  });

  // Flag the busiest stage — but only when it genuinely dominates (≥3 files
  // and ≥25% of the book), so an evenly-spread board doesn't cry wolf.
  const maxCount = Math.max(...grouped.map((g) => g.files.length));
  const busyKey =
    maxCount >= 3 && maxCount >= active.length * 0.25
      ? grouped.find((g) => g.files.length === maxCount)?.key ?? null
      : null;

  if (futureGlass) {
    return <PipelineStageWorkspace stages={grouped} busyKey={busyKey} basePath={basePath} showAgency={showAgency} />;
  }

  if (active.length === 0) {
    return (
      <div className="agent-glass-strong pboard-empty">
        <p className="pboard-empty-t">No active files</p>
        <p className="pboard-empty-d">Files appear on the board while they&apos;re live, from instruction through to completion.</p>
      </div>
    );
  }

  return (
    <div
      className="pboard-scroll scrollbar-hide"
      ref={scrollRef}
      onScroll={onScroll}
      style={{ maskImage: mask, WebkitMaskImage: mask }}
    >
      {/* Columns bloom in left-to-right on view-switch — the universal load-in
          (critique #294). Each column is a GlassCard animating its OWN
          transform/filter, which is frost-safe. */}
      <div className="pboard-board agent-bloom-stagger">
        {grouped.map((col) => {
          const Icon = STAGE_ICON[col.key];
          const busy = col.key === busyKey;
          return (
            <GlassCard key={col.key} glassId="files-pipeline-column" label="Pipeline · stage column" className={`pboard-col${busy ? " busy" : ""}`}>
              <div className="pboard-ch">
                <div className="pboard-ch-top">
                  <span className={`pboard-ic pboard-ic--${col.key}`} aria-hidden><Icon size={18} weight="regular" /></span>
                  <span className="pboard-ch-name">{col.name}</span>
                  <span className="pboard-ch-count tabnum">{col.files.length}</span>
                </div>
                <div className="pboard-ch-meta">
                  {busy ? (
                    <span className="pboard-busy">
                      <Flame size={11} weight="fill" />
                      Busiest{col.feeTotal > 0 ? ` · ${gbpFull(col.feeTotal)}` : ""}
                    </span>
                  ) : (
                    <>
                      {col.feeTotal > 0 && <span className="pboard-fees"><b>{gbpFull(col.feeTotal)}</b> fees</span>}
                      {col.atRisk > 0 && <span className="pboard-atrisk"><span className="d" />{col.atRisk} at risk</span>}
                    </>
                  )}
                </div>
              </div>

              <div className="pboard-cb">
                {col.files.length === 0 ? (
                  <p className="pboard-col-none">None</p>
                ) : (
                  col.files.map((f) => {
                    const { line, location } = splitAddress(f.propertyAddress);
                    const rt = riskTag(f);
                    const fee = fileFeePence(f);
                    return (
                      <Link
                        key={f.id}
                        href={`${basePath}/${f.id}`}
                        className={`pboard-card ${classFor(cardVariant)}`}
                        data-glass-id="files-pipeline-card"
                        data-glass-label="Pipeline · property card"
                        data-glass-variant={cardVariant}
                      >
                        <div className="pboard-card-id">
                          <PropertyThumb photoUrl={f.photoUrl ?? null} size={40} />
                          <span className="pboard-card-txt">
                            <span className="pboard-card-addr">{line}</span>
                            {location && <span className="pboard-card-town">{location}</span>}
                            {(f.tenure || f.purchasePrice) && (
                              <span className="pboard-card-sub">
                                {f.tenure ? (f.tenure === "leasehold" ? "Leasehold" : "Freehold") : ""}
                                {f.tenure && f.purchasePrice ? " · " : ""}
                                {f.purchasePrice ? gbpFull(f.purchasePrice) : ""}
                              </span>
                            )}
                          </span>
                        </div>
                        {(rt || fee > 0) && (
                          <div className="pboard-card-foot">
                            {rt && <span className={`pboard-pill pboard-pill--${rt.cls}`} aria-label={rt.label}><span className="d" /></span>}
                            {fee > 0 && <span className="pboard-card-fee"><span className="pboard-fee-lab">Fee</span> {gbpFull(fee)}</span>}
                          </div>
                        )}
                      </Link>
                    );
                  })
                )}
              </div>
            </GlassCard>
          );
        })}
      </div>
    </div>
  );
}

type PipelineStage = {
  key: DisplayStageKey;
  name: string;
  files: PipelineRow[];
  feeTotal: number;
  atRisk: number;
};

export function PipelineStageOverview({ stages, selected, onSelect }: {
  stages: PipelineStage[];
  selected: DisplayStageKey;
  onSelect: (key: DisplayStageKey) => void;
}) {
  const total = stages.reduce((sum, stage) => sum + stage.files.length, 0);
  return <section className="fg-pipeline-stages fg-surface" aria-label="Pipeline stage overview">
    <header className="fg-pipeline-stage-intro"><h2>Stages</h2><small>Share of {total} {total === 1 ? "file" : "files"} in this view</small></header>
    <SelectableList selectedKey={selected} className="fg-pipeline-stage-list">
      {stages.map((stage) => <button key={stage.key} type="button" data-selectable-row={stage.key}
        aria-pressed={selected === stage.key} onClick={() => onSelect(stage.key)} className="fg-pipeline-stage-button">
        <span>{stage.name}</span>
        <strong><AnimatedNumber value={stage.files.length} /></strong>
        <span className="fg-pipeline-share" aria-hidden="true">
          <span style={{ width: total ? `${stage.files.length / total * 100}%` : "0%" }} />
        </span>
        <small>{gbpFull(stage.feeTotal)} expected fees</small>
        {stage.atRisk > 0 && <small className="fg-pipeline-risk">{stage.atRisk} at risk</small>}
      </button>)}
    </SelectableList>
  </section>;
}

export function PipelinePropertyCard({ file, basePath, showAgency }: {
  file: PipelineRow;
  basePath: string;
  showAgency?: boolean;
}) {
  const { line, location } = splitAddress(file.propertyAddress);
  const risk = riskTag(file);
  const fee = fileFeePence(file);
  const prediction = file.overridePredictedDate ?? file.expectedExchangeDate;
  const date = file.exchangedAt ?? prediction;
  const people: Parameters<typeof AvatarIdentity>[0]["people"] = [];
  if (file.agentUser) people.push({ name: file.agentUser.name, role: "Estate agent", image: file.agentUser.image, identityRole: "agent" });
  if (file.assignedUser && file.assignedUser.id !== file.agentUser?.id) people.push({ name: file.assignedUser.name, role: "Sales progressor", image: file.assignedUser.image, identityRole: "progressor" });
  return <motion.article layout="position" className="fg-pipeline-property">
    <Link href={`${basePath}/${file.id}`} className="fg-pipeline-property-link">
      <PropertyThumb photoUrl={file.photoUrl} size={44} />
      <span><strong>{line || "Address unavailable"}</strong>{location && <small>{location}</small>}{showAgency && file.agency?.name && <small>{file.agency.name}</small>}</span>
    </Link>
    <div className="fg-pipeline-property-facts fg-pipeline-finances">
      {file.purchasePrice != null && <strong>{gbpFull(file.purchasePrice)}</strong>}
      {file.tenure && <span>{file.tenure === "leasehold" ? "Leasehold" : "Freehold"}</span>}
      {(fee > 0 || typeof file.feePence === "number") && <small>{gbpFull(fee)} expected fee</small>}
    </div>
    <div className="fg-pipeline-operational">
      {risk && <span className={risk.cls === "risk" ? "fg-pipeline-risk" : "fg-pipeline-watch"}>{risk.label}</span>}
      {date && <span><small>{file.exchangedAt ? "Recorded exchange" : "Estimated exchange"}</small> <time dateTime={new Date(date).toISOString().slice(0, 10)}>{new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</time></span>}
    {file.health?.nextStep?.text && file.health.nextStep.text !== "All progressing" && (
      <small>{file.health.nextStep.text === "Auto-chase off, chase manually" ? "Manual chasing" : file.health.nextStep.text}</small>
    )}
    </div>
    <div className="fg-pipeline-assignment">
      {people.length ? <AvatarIdentity people={people} size={24} neutral responsive /> : <small>Unassigned</small>}
    </div>
  </motion.article>;
}

export function PipelineStageCollection({ stage, busy = false, basePath, showAgency }: {
  stage: PipelineStage;
  busy?: boolean;
  basePath: string;
  showAgency?: boolean;
}) {
  const [riskStage, setRiskStage] = useState<DisplayStageKey | null>(null);
  const riskOnly = riskStage === stage.key && stage.atRisk > 0;
  const visible = riskOnly ? stage.files.filter((file) => riskLevelForRow(file) === "high") : stage.files;
  return <section className="fg-pipeline-collection fg-surface" aria-label={stage.name}>
    <motion.header layout="position" className="fg-pipeline-heading">
      <div><h2>{stage.name}</h2><span>{stage.files.length} {stage.files.length === 1 ? "file" : "files"}</span>{busy && <span>Busiest stage</span>}</div>
      <div><strong><AnimatedNumber value={stage.feeTotal} format={gbpFull} /></strong><span>Expected fees</span></div>
      {stage.atRisk > 0 && <button type="button" className={buttonClasses({ variant: "secondary", size: "sm" })} aria-pressed={riskOnly}
        onClick={() => setRiskStage(riskOnly ? null : stage.key)}>{riskOnly ? "Clear risk filter" : `Show ${stage.atRisk} at risk`}</button>}
    </motion.header>
    {riskOnly && <p className="fg-pipeline-filter-status" role="status">Showing {visible.length} at-risk {visible.length === 1 ? "file" : "files"} of {stage.files.length}</p>}
    {stage.files.length ? <div className="fg-pipeline-properties">
      {visible.map((file) => <PipelinePropertyCard key={file.id} file={file} basePath={basePath} showAgency={showAgency} />)}
    </div> : <EmptyState icon={<Files size={24} />} title="No files in this stage" description="Try a different stage or adjust the portfolio filters." />}
  </section>;
}

function PipelineStageWorkspace({ stages, busyKey, basePath, showAgency }: {
  stages: PipelineStage[];
  busyKey: DisplayStageKey | null;
  basePath: string;
  showAgency: boolean;
}) {
  const [selection, setSelection] = useState<DisplayStageKey | null>(null);
  const stage = stages.find((item) => item.key === selection)
    ?? stages.find((item) => item.key === busyKey)
    ?? stages.find((item) => item.files.length)
    ?? stages[0];
  return <MotionConfig reducedMotion="user">
    <div className="fg-pipeline-container"><div className="fg-pipeline fg-workspace-content">
      <PipelineStageOverview stages={stages} selected={stage.key} onSelect={setSelection} />
      <PipelineStageCollection stage={stage} busy={stage.key === busyKey} basePath={basePath} showAgency={showAgency} />
    </div></div>
  </MotionConfig>;
}
