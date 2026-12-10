"use client";

import { Buildings, CaretRight } from "@phosphor-icons/react";
import Link from "next/link";
import { useReducedMotion } from "motion/react";
import { useId, useState } from "react";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { ContactAvatar } from "@/components/ui/Avatar";
import { StackedBar } from "@/components/ui/StackedBar";
import { Skeleton } from "@/components/ui/Skeleton";
import { useCountUp } from "@/lib/hooks/useCountUp";
import { moneyFull } from "@/lib/format/money";
import { ErrorState, NeutralCardEmpty } from "../states";
import type { ClientPortfolioRow, ClientsView } from "./types";
import "./clients.css";

const DURATION = 600;
const decimalMoney = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
const count = new Intl.NumberFormat("en-GB");
const percent = new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 1 });
const INITIAL_AGENCIES = 5;

function formatMoney(pence: number) {
  const rounded = Math.round(pence);
  return rounded % 100 ? decimalMoney.format(rounded / 100) : moneyFull(rounded);
}

function NumberValue({ value, financial }: { value: number; financial?: boolean }) {
  return <AnimatedNumber value={value} animateOnMount duration={DURATION} format={financial ? formatMoney : (n) => count.format(Math.round(n))} />;
}

function AgencyMark({ row }: { row: ClientPortfolioRow }) {
  const [failedUrl, setFailedUrl] = useState<string>();
  const logo = row.logoUrl;
  return <span className="hub-client-mark" aria-hidden="true"
    style={logo && logo !== failedUrl ? { backgroundColor: row.logoTileColor ?? "#fff" } : undefined}>
    {logo && logo !== failedUrl
      ? <img src={logo} alt="" width={38} height={38} onError={() => setFailedUrl(logo)} />
      : <ContactAvatar contact={{ name: row.agencyName, roleType: "other" }} identityRole="other" size={38} />}
  </span>;
}

function AgencyShare({ share, brandColor }: { share: number; brandColor: string | null }) {
  const reduce = useReducedMotion() || (typeof document !== "undefined" && document.documentElement.dataset.rm === "1");
  const progress = useCountUp(share * 100, { duration: reduce ? 0 : DURATION, initialSnap: false });
  return <div aria-hidden="true" className="hub-client-share">
    <StackedBar height={5} segments={[{ pct: reduce ? share * 100 : progress, color: brandColor ?? "var(--agent-coral-deep)" }]} />
  </div>;
}

function AgencyRow({ row, total }: { row: ClientPortfolioRow; total: number }) {
  const share = row.activeSales / total;
  return <li className="hub-client-row">
    <AgencyMark row={row} />
    <div className="hub-client-identity">
      <h4>{row.agencyName}</h4>
      <div className="hub-client-meta">
        <NumberValue value={row.activeSales} /> {row.activeSales === 1 ? "active sale" : "active sales"} (
        <AnimatedNumber value={share} format={percent.format} animateOnMount duration={DURATION} />)
      </div>
      <AgencyShare share={share} brandColor={row.brandColor} />
    </div>
    <div className="hub-client-money">
      <div className="hub-client-value">
        {row.pricedSales ? <NumberValue value={row.pipelinePence} financial /> : "Value unavailable"}
      </div>
      {row.pricedSales > 0 && row.pricedSales < row.activeSales && (
        <div className="hub-client-meta">Known value. {missingPriceLabel(row.activeSales - row.pricedSales)}</div>
      )}
      {row.fee?.kind === "estimated" && <div className="hub-client-meta">
        {row.fee.calculatedSales ? <><NumberValue value={row.fee.pence} financial /> {row.fee.calculatedSales < row.activeSales ? "known fees" : "expected fees"}</> : "Expected fees unavailable"}
        {row.fee.calculatedSales < row.activeSales && <p>{missingPriceLabel(row.activeSales - row.fee.calculatedSales)}</p>}
      </div>}
      {row.fee?.kind === "missing" && (row.fee.href
        ? <Link className="hw-more hw-attention-more hub-client-action" href={row.fee.href} aria-label={`Set fee for ${row.agencyName}`}>Set fee</Link>
        : <div className="hub-client-meta">Rate not set</div>)}
      <Link className="hw-more hw-attention-more hub-client-action hub-client-files" href={row.filesHref} aria-label={`View files for ${row.agencyName}`}>View files</Link>
    </div>
  </li>;
}

function missingPriceLabel(total: number) {
  return total === 1 ? "1 sale needs a price." : `${count.format(total)} sales need a price.`;
}

function SummaryFigure({ label, value, financial, note }: { label: string; value: number | null; financial?: boolean; note?: string }) {
  return <div>
    <div className="lw-kpi-v">{value == null ? "Unavailable" : <NumberValue value={value} financial={financial} />}</div>
    <p className="lw-kpi-l">{label}</p>
    {note && <p className="hub-client-meta">{note}</p>}
  </div>;
}

function PortfolioSkeleton({ owner }: { owner: boolean }) {
  return <div className="hw-card-body hub-client-content" role="status" aria-label="Loading client sales">
    <div className="hub-client-summary" data-owner={owner} aria-hidden="true">
      {Array.from({ length: owner ? 4 : 3 }, (_, i) => <div key={i}>
        <Skeleton variant="block" width="62%" height={24} />
        <Skeleton width="82%" className="hub-client-skeleton-text" />
      </div>)}
    </div>
    <div aria-hidden="true">{Array.from({ length: 3 }, (_, i) => <div className="hub-client-row" key={i}>
      <Skeleton variant="block" width={38} height={38} />
      <div className="hub-client-identity"><Skeleton width="72%" className="hub-client-skeleton-text" /><Skeleton width="50%" className="hub-client-skeleton-text" />
        <Skeleton variant="block" width="100%" height={5} className="hub-client-skeleton-bar" /></div>
      <div className="hub-client-money"><Skeleton width="63%" className="hub-client-skeleton-text" /><Skeleton width="45%" className="hub-client-skeleton-text" /></div>
    </div>)}</div>
  </div>;
}

export function ClientPortfolioCard({ portfolio, onRetry, loading = false, loadingOwner = false }: {
  portfolio: ClientsView | null;
  onRetry?: () => void;
  loading?: boolean;
  loadingOwner?: boolean;
}) {
  const [showAll, setShowAll] = useState(false);
  const listId = useId();
  const rows = portfolio?.rows ?? [];
  const owner = !!portfolio?.agenciesHref;
  const total = rows.reduce((sum, row) => sum + row.activeSales, 0);
  const known = rows.reduce((sum, row) => sum + row.pricedSales, 0);
  const value = rows.reduce((sum, row) => sum + row.pipelinePence, 0);
  const fees = rows.reduce((summary, row) => {
    if (row.fee?.kind === "missing") summary.missingRates += 1;
    if (row.fee?.kind === "estimated") {
      summary.pence += row.fee.pence;
      summary.calculated += row.fee.calculatedSales;
      summary.missingPrices += row.activeSales - row.fee.calculatedSales;
    }
    return summary;
  }, { pence: 0, calculated: 0, missingRates: 0, missingPrices: 0 });
  const partialFees = fees.calculated < total;
  const feeNote = [
    fees.missingRates === 1 ? "1 agency needs a rate." : fees.missingRates ? `${count.format(fees.missingRates)} agencies need rates.` : "",
    fees.missingPrices ? missingPriceLabel(fees.missingPrices) : "",
  ].filter(Boolean).join(" ");
  const remaining = rows.length - INITIAL_AGENCIES;
  return <section className="hw-card fg-surface hub-client-card" aria-label="Your clients" aria-busy={loading || undefined}>
    <header className="hw-card-head hw-attn-head hub-client-header">
      <div className="hw-attn-head-text">
        <h3 className="hw-card-title">Your clients</h3>
        {portfolio && <p className="hw-attn-sub"><NumberValue value={rows.length} /> {rows.length === 1 ? "agency" : "agencies"} with active sales</p>}
        {loading && <Skeleton width={116} className="hub-client-skeleton-text" />}
      </div>
      {portfolio?.agenciesHref && <Link className="hw-more hw-attention-more hub-client-action" href={portfolio.agenciesHref}>View agencies</Link>}
      {loading && loadingOwner && <Skeleton width={74} />}
    </header>
    {loading ? <PortfolioSkeleton owner={loadingOwner} />
      : !portfolio ? <div className="hw-card-body"><ErrorState onRetry={onRetry} /></div>
      : <div className="hw-card-body hub-client-content">
        <div className="hub-client-summary" data-owner={owner}>
          <SummaryFigure label="Connected client agencies" value={portfolio.connectedAgencyCount} />
          <SummaryFigure label="Active sales" value={total} />
          <SummaryFigure label={known > 0 && known < total ? "Known agreed property value" : "Agreed property value"}
            value={known || !total ? value : null} financial note={known < total ? missingPriceLabel(total - known) : undefined} />
          {owner && <SummaryFigure label={partialFees && fees.calculated ? "Known expected progression fees" : "Expected progression fees"}
            value={fees.calculated || !total ? fees.pence : null} financial note={feeNote} />}
        </div>
        {rows.length
          ? <ul className="hub-client-list" id={listId}>{(showAll ? rows : rows.slice(0, INITIAL_AGENCIES)).map((row) =>
              <AgencyRow key={row.agencyId} row={row} total={total} />)}</ul>
          : <NeutralCardEmpty icon={<Buildings size={22} />} heading="No active client sales" text="Active sales will appear here by estate agency." />}
        {remaining > 0 && <button className="hw-more hw-attention-more hub-client-action hub-client-more" type="button"
          aria-expanded={showAll} aria-controls={listId} onClick={() => setShowAll(!showAll)}>
          {showAll ? "Show fewer" : `${count.format(remaining)} more`}
          {!showAll && <CaretRight size={12} aria-hidden />}
        </button>}
      </div>}
  </section>;
}
