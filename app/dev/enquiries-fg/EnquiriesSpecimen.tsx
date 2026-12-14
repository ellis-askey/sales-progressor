"use client";

import { FloatingDock } from "@/components/agent/FloatingDock";
import { buttonClasses } from "@/components/arc/button/button";
import { useEffect, useState } from "react";
import { EnquiriesTriageList } from "@/components/enquiries/EnquiriesTriageList";
import { EnquiriesLoading } from "@/components/enquiries/EnquiriesLoading";
import { ErrorState } from "@/app/dev/components/align/hub/states";
import { ShellFeedbackProvider, ShellFeedbackIsland } from "@/components/layout/futureglass/shell-feedback";
import { FutureGlassTopBar } from "@/components/layout/futureglass/FutureGlassTopBar";
import type { EnquiryHistoryEntry, OpenEnquiryRow } from "@/lib/services/enquiries";
import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";
import "@/app/agent/styles/shell-experimental.css";
import "@/app/agent/styles/shell-futureglass.css";

type Scenario = "Populated" | "Large list" | "Empty" | "Loading" | "Error";
const scenarios: Scenario[] = ["Populated", "Large list", "Empty", "Loading", "Error"];
const addresses = ["14 Rosemary Gardens, Harrogate, HG1 2QR", "5 Birch Lane, London, N6 6FF", "Apartment 12, The Old Coach House on St Bartholomew’s Road, Bristol, BS1 4TR", "23 Willow Close, York, YO1 6JJ"];
const day = (fromToday: number) => {
  const date = new Date();
  date.setDate(date.getDate() + fromToday);
  return date;
};
function fixture(i: number): OpenEnquiryRow {
  const variant = i % 6;
  const stalled = variant === 0;
  const partial = variant === 2;
  const expected = variant === 3;
  const held = variant === 5;
  const quietDays = [15, 2, 4, 1, 0, 6][variant];
  return {
    transactionId: `fixture-enquiry-${i}`,
    address: i < addresses.length ? addresses[i] : `${30+i} Linden Road, Leeds, LS1 4DB`,
    photoStoragePath: null, price: 32500000+i*200000, tenure: i % 2 ? "freehold" : "leasehold",
    solicitorDetails: {
      seller: i % 6 === 3 ? { firm: null, handler: null, phone: null, email: null } : { firm: "Example Conveyancing", handler: i % 2 ? null : "Morgan Avery", phone: i % 2 ? null : "01632 960001", email: i % 2 ? null : "seller@example.test" },
      buyer: { firm: "Example Legal", handler: "Taylor Ellis", phone: null, email: i % 2 ? "buyer@example.test" : null },
    },
    currentlyWith: variant === 1 || variant === 4 ? "buyer_solicitor" : "seller_solicitor",
    status: stalled ? "stalled" : expected ? "snoozed" : "chasing",
    quietSince: day(-quietDays), quietDays, chaseCount: stalled ? 3 : 0,
    outstandingNote: stalled ? "Management pack and replies outstanding" : null,
    expectedDate: expected ? day(5) : null, restingUntil: expected ? day(5) : null,
    restingReason: expected ? "promise" : held ? "pack" : null, awaitingPack: held, canHoldForPack: i%2 === 0,
    needsAttention: stalled || partial, stalled, nextChaseAt: day(stalled ? -3 : partial ? 0 : 7),
    chaseBar: { stage: stalled ? "escalated" : expected ? "hold" : "chase", progress: stalled ? 1 : quietDays / 7 },
    openedAt: day(-21), partial,
    attentionBucket: held ? "onHold" : stalled || partial ? "needChecking" : expected ? "expected" : "awaiting",
    lastMovement: variant === 4 ? { note: "Replies sent in full", kind: "replies_sent", occurredAt: day(0), byName: "Demo agent" } : null,
    clientNames: i % 2 ? "Taylor" : "Morgan", vendorSolicitor: "Example Conveyancing",
    purchaserSolicitor: "Example Legal", vendorSolicitorEmail: null, purchaserSolicitorEmail: null, parties: [],
  };
}
const history: EnquiryHistoryEntry[] = [
  { id: "fixture-chase", at: day(-2), label: "Chased by phone", by: "Demo agent", detail: null, tone: "chase", messageId: null },
  { id: "raised", at: day(-21), label: "Enquiries raised", by: null, detail: null, tone: "raised", messageId: null },
];
export function EnquiriesSpecimen({ embedded = false, theme }: { embedded?: boolean; theme?: "light" | "dark" } = {}) {
  const [scenario, setScenario] = useState<Scenario>("Populated");
  const [localDark, setDark] = useState(false);
  const dark = embedded ? theme === "dark" : localDark;
  const [mobile, setMobile] = useState(false);
  const [current, setCurrent] = useState(false);
  const [outcome, setOutcome] = useState<"success" | "failure" | "pending">("success");
  useEffect(() => {
    if (embedded) return;
    const root = document.documentElement;
    const previous = root.getAttribute("data-theme");
    root.setAttribute("data-theme", dark ? "dark" : "light");
    return () => { if (previous === null) root.removeAttribute("data-theme"); else root.setAttribute("data-theme", previous); };
  }, [dark, embedded]);
  const [overrides, setOverrides] = useState<Record<string, Partial<OpenEnquiryRow> | null>>({});
  const rows = Array.from({length: scenario === "Empty" ? 0 : scenario === "Large list" ? 96 : 6}, (_, i) => fixture(i))
    .flatMap(row => overrides[row.transactionId] === null ? [] : [{ ...row, ...overrides[row.transactionId] }]);
  return (
    <div className="agent-shell-root agx-root fgsh-root" data-theme="custom" data-appearance={current ? "current" : "futureglass"} style={{ padding: "clamp(12px, 2vw, 24px)", background: dark ? "#111113" : "#eef0f3", minHeight: embedded ? 0 : "100vh", maxWidth: mobile ? 390 : undefined }}>
      <ShellFeedbackProvider key={outcome}>
        <div style={{ position: "relative", marginBottom: 20 }}>
          <FutureGlassTopBar crumbs={[{label: "Enquiries"}]} centerSlot={<ShellFeedbackIsland />} />
        </div>
        <div role="group" aria-label="Enquiries review controls" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
          {embedded ? <button type="button" className={buttonClasses({variant: "secondary", size: "sm"})} aria-pressed={mobile} onClick={() => setMobile(!mobile)}>Mobile width</button> : <button type="button" className={buttonClasses({variant: "secondary", size: "sm"})} onClick={() => setDark(!dark)}>{dark ? "Light" : "Dark"}</button>}
          {scenarios.map(value => <button type="button" key={value} className={buttonClasses({variant: scenario === value ? "secondary" : "ghost", size: "sm"})} aria-pressed={scenario === value} onClick={() => { setOverrides({}); setScenario(value); }}>{value}</button>)}
          <select className="agent-input agent-input-sm" style={{width: "auto"}} aria-label="Preview action outcome" value={outcome} onChange={e => setOutcome(e.target.value as typeof outcome)}>
            <option value="success">Action succeeds</option><option value="failure">Action fails</option><option value="pending">Action pending</option>
          </select>
        </div>
        {!embedded && <FloatingDock storageKey="enquiriesSpecimenDevCtl.pos.v1" label="Enquiries specimen controls">
          <button type="button" className={buttonClasses({variant: "secondary", size: "sm"})} onClick={() => setCurrent(!current)}>{current ? "Show Future Glass" : "Compare Current"}</button>
        </FloatingDock>}
        {scenario === "Loading" ? <EnquiriesLoading /> : scenario === "Error" ? <ErrorState onRetry={() => setScenario("Populated")} /> :
          <EnquiriesTriageList key={scenario + current} futureGlass={!current} rows={rows} signedPhotos={{}} preview={{ history, outcome, initialExpandedId: embedded && scenario !== "Empty" ? "fixture-enquiry-0" : undefined, onUpdate: (id, update) => {
            setOverrides(previous => {
              const current = previous[id] ?? {};
              if (update.type === "satisfied") return { ...previous, [id]: null };
              if (update.type === "expected") return { ...previous, [id]: { ...current, expectedDate: update.date ? new Date(update.date + "T00:00:00") : null } };
              const options = update.options;
              return { ...previous, [id]: { ...current,
                ...(options.flipsCourtTo ? { currentlyWith: options.flipsCourtTo } : {}),
                ...(options.mode === "handover" ? { quietDays: 0, stalled: false, status: "chasing", needsAttention: false, partial: false } : {}),
                ...(options.kind === "partial_replies" ? { partial: true } : {}),
              } };
            });
          } }} />}
      </ShellFeedbackProvider>
    </div>
  );
}

export { fixture as enquiryFixtureRow, history as enquiryFixtureHistory };
