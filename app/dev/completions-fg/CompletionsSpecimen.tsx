"use client";

import type { FeeEdit } from "@/components/transaction/AgentFeeInline";
import { useEffect, useState } from "react";
import { CompletionsWorkspace, type CompletedCompletionRow } from "@/components/completions/CompletionsWorkspace";
import type { CompletionFileRow } from "@/components/completions/CompletionFileRowView";
import { CompletionError, CompletionLoading } from "@/components/completions/FutureGlassCompletions";
import { FutureGlassTopBar } from "@/components/layout/futureglass/FutureGlassTopBar";
import { ShellFeedbackIsland, ShellFeedbackProvider } from "@/components/layout/futureglass/shell-feedback";
import { buttonClasses } from "@/components/arc/button/button";
import { calculateFileFeesPence } from "@/lib/services/fees";
import { calculateClientFee } from "@/lib/progression/client-fees";
import { toUKDateStr } from "@/lib/utils";
import type { FilePreviewExtras } from "@/app/actions/file-preview";

import "@/app/agent/styles/themes.css";
import "@/app/agent/styles/agent-system.css";
import "@/app/agent/styles/shell-experimental.css";
import "@/app/agent/styles/shell-futureglass.css";
import "@/app/agent/styles/glass-drawer.css";

type Scenario = "Active" | "No sales today" | "Completed" | "Full table" | "Docked" | "Large collection" | "Empty" | "Loading" | "Error";
const scenarios: Scenario[] = ["Active", "Completed", "Full table", "Docked", "No sales today", "Large collection", "Empty", "Loading", "Error"];
const addresses = ["20 Rowan Place, Testford, TF1 2AA", "41 Manor Close, Testford, TF1 2BB", "8 Clover Road, Exampleton, EX1 1AA", "77 Juniper Lane, Exampleton, EX1 4BC", "Apartment 12, The Old Glassworks, 103–125 Westgate Road, Exampleton, EX2 2AA", "19 Elm Court, Testford, TF1 3AA"];
const photos = ["house-a.jpg", "house-b.jpg", "house-c.jpg", "house-d.jpg", "house-e.jpg"];

function files(count: number, now: string, complete = false): CompletionFileRow[] {
  const day = (offset: number) => new Date(Date.parse(now + "T12:00:00Z") + offset * 86_400_000).toISOString();
  return Array.from({ length: count }, (_, i) => ({
    id: (complete ? "closed" : "active") + i,
    propertyAddress: i < addresses.length ? addresses[i] : (120 + i) + " Meadow Avenue, Testford, TF1 4AB",
    purchasePrice: [54500000, 69500000, 44500050, 132550000, 254125020, 39500000][i % 6],
    agentFeeAmount: i % 3 === 0 ? 144000 : null,
    agentFeePercent: i % 3 === 1 ? 0.85 : null,
    agentFeeIsVatInclusive: i % 2 === 0,
    purchasers: i % 4 === 0 ? [] : ["Example Buyer"],
    assignedUserName: i % 5 === 0 ? null : "Alex Morgan",
    assignedUserImage: null,
    agentUserName: i % 3 === 0 ? "Jamie Patel" : null,
    exchangedAtIso: complete && i === 0 ? day(-1) : i % 8 === 4 ? null : day(-15 - i % 8),
    completionDateIso: complete ? day(-1 - i % 25) : i % 7 === 5 ? null : day([0, 0, -2, 1, 4, 8, 12][i % 7]),
    vendorSolicitorName: i % 3 === 2 ? null : "Example Conveyancing",
    purchaserSolicitorName: i % 3 === 2 ? null : "Example Legal",
    photoUrl: i % 3 === 2 ? null : "/dev/workspace-lab/" + photos[i % photos.length],
    instructedAtIso: i % 4 === 0 ? null : day(-61),
    chainSize: i % 3 + 1,
    internal: true,
    fundsInPlace: i % 2 === 0 ? "yes" : "not_yet",
  }));
}

const contacts: FilePreviewExtras = {
  ok: true, people: [], clients: [], note: null, reminder: null,
  solicitors: [{ side: "vendor", firmName: "Example Conveyancing", name: "Jamie Carter", email: "jamie.carter@conveyancing.example.test", phone: "01632 960041", secondaryEmail: null }],
};

export function CompletionsSpecimen({ embedded = false, theme, today, collectionOnly = false }: { embedded?: boolean; theme?: "light" | "dark"; today?: string; collectionOnly?: boolean } = {}) {
  const [audience, setAudience] = useState<"agency" | "business">("business");
  const [scenario, setScenario] = useState<Scenario>("Active");
  const [mobile, setMobile] = useState(false);
  const [dark, setDark] = useState(false);
  const [outcome, setOutcome] = useState("success");
  const [dateChanges, setDateChanges] = useState<Record<string, string>>({});
  const [feeChanges, setFeeChanges] = useState<Record<string, FeeEdit>>({});
  const [changes, setChanges] = useState<Record<string, string>>({});
  const [now] = useState(() => today ?? toUKDateStr(new Date()));
  const night = embedded ? theme === "dark" : dark;
  useEffect(() => {
    if (embedded) return;
    const root = document.documentElement;
    const previous = root.getAttribute("data-theme");
    root.setAttribute("data-theme", night ? "dark" : "light");
    return () => { if (previous === null) root.removeAttribute("data-theme"); else root.setAttribute("data-theme", previous); };
  }, [embedded, night]);
  const requested = scenario === "Empty" ? 0 : scenario === "Large collection" ? 72 : 11;
  const withFee = (row: CompletionFileRow, index: number) => {
    const record = { ...row, ...feeChanges[row.id] };
    return {
      ...record,
      agencyKey: audience === "business" ? (index % 2 ? "example" : "testford") : undefined,
      agencyName: audience === "business" ? (index % 2 ? "Example Estates" : "Testford Property") : undefined,
      internal: audience === "business",
      hideFeeEdit: audience === "business",
      viewerFeePence: audience === "business"
        ? calculateClientFee(index % 4 === 0 ? null : { type: "flat", pence: index % 2 ? 32500 : 30000 }, record.purchasePrice)
        : calculateFileFeesPence({
            ...record, referralFee: null, brokerReferralFee: null, onwardBrokerReferralFee: null,
            serviceType: index % 2 ? "outsourced" : "self_managed",
            freeOnExchange: false, firstOutsourcedFree: index % 3 === 0,
            assignedUser: null, agencyOverride: { feeTier: "legacy", legacyOutsourcedFeePence: 20000 },
          }),
    };
  };
  const source = files(requested, now).map((row, index) => ({ ...withFee(row, index), completionDateIso: dateChanges[row.id] ? dateChanges[row.id] + "T12:00:00Z" : row.completionDateIso }));
  const active = source.filter(row => !changes[row.id] && (scenario !== "No sales today" || !row.completionDateIso?.startsWith(now)));
  const completed: CompletedCompletionRow[] = [
    ...files(requested, now, true).map(withFee),
    ...source.filter(row => changes[row.id]).map(row => ({ ...row, completionDateIso: changes[row.id] + "T12:00:00Z" })),
  ].map(row => ({ ...row, instructedAtIso: row.instructedAtIso ?? null }));
  return (
    <div className={collectionOnly ? "[&_.fgc-root]:!pb-0" : "agent-shell-root agx-root fgsh-root"} data-theme="custom" data-appearance="futureglass" style={collectionOnly ? { maxWidth: mobile ? 390 : undefined } : { padding: "clamp(10px, 2vw, 22px)", minHeight: embedded ? undefined : "100vh", maxWidth: mobile ? 390 : undefined, background: night ? "#111113" : "#eef0f3" }}>
      <ShellFeedbackProvider key={scenario}>
        {collectionOnly ? <ShellFeedbackIsland /> : <div style={{ position: "relative", marginBottom: 18 }}><FutureGlassTopBar crumbs={[{ label: "Completions" }]} centerSlot={<ShellFeedbackIsland />} /></div>}
        <div role="group" aria-label="Completions review controls" style={{ display: "flex", flexWrap: "wrap", marginBottom: 16, gap: 6 }}>
          <button type="button" className={buttonClasses({ variant: "secondary", size: "sm" })} aria-pressed={embedded ? mobile : dark} onClick={() => embedded ? setMobile(!mobile) : setDark(!dark)}>{embedded ? "Mobile width" : dark ? "Light mode" : "Dark mode"}</button>
          {scenarios.map(item => <button type="button" key={item} className={buttonClasses({ variant: item === scenario ? "secondary" : "ghost", size: "sm" })} aria-pressed={item === scenario} onClick={() => { setChanges({}); setDateChanges({}); setFeeChanges({}); setScenario(item); }}>{item === "Docked" ? "Docked / drawer" : item}</button>)}
          <select className="agent-input agent-input-sm" style={{ width: "auto" }} aria-label="Preview account type" value={audience} onChange={event => setAudience(event.target.value as typeof audience)}>
            <option value="agency">Estate agency</option><option value="business">Progression business</option>
          </select>
          <select className="agent-input agent-input-sm" style={{ width: "auto" }} aria-label="Preview action outcome" value={outcome} onChange={event => setOutcome(event.target.value)}>
            <option value="success">Action succeeds</option><option value="failure">Action fails</option><option value="pending">Show pending, then succeed</option>
          </select>
        </div>
        {scenario === "Loading" ? <CompletionLoading part={collectionOnly ? "collection" : undefined} /> : scenario === "Error" ? <CompletionError retry={() => setScenario("Active")} /> : (
          <CompletionsWorkspace active={active} completed={completed} internal={audience === "business"} hideFeeEdit={audience === "business"}
            todayFiles={active.filter(row => row.completionDateIso?.startsWith(now)).map(row => ({
              id: row.id, propertyAddress: row.propertyAddress, purchasers: row.purchasers, purchasePrice: row.purchasePrice, chainSize: row.chainSize ?? 1, solsOk: !!row.vendorSolicitorName && !!row.purchaserSolicitorName, fundsStatus: audience !== "business" ? null : row.fundsInPlace === "yes" ? "available" : "awaiting", keysReleased: false,
            }))}
            overview={{
              today: now, activeCount: active.length, activeValue: active.reduce((sum, row) => sum + (row.purchasePrice ?? 0), 0),
              fees: active.reduce((sum, row) => sum + (row.viewerFeePence ?? 0), 0),
              feesUnpriced: active.filter(row => row.viewerFeePence === null).length,
              feeAudience: audience,
              feeLabel: audience === "business" ? "Expected client fees" : "Expected net agency fees", completedCount: completed.length,
              completedUnpriced: completed.filter(row => row.purchasePrice == null).length,
              trend: Array.from({ length: 6 }, (_, i) => {
                const end = Date.parse(now + "T12:00:00Z") - (5 - i) * 5 * 86400000;
                const start = end - 5 * 86400000;
                return { start: new Date(start).toISOString(), end: new Date(end).toISOString(),
                  count: completed.filter(row => {
                    const at = Date.parse(row.completionDateIso ?? "");
                    return at >= start && (at < end || (i === 5 && at === end));
                  }).length };
              }),
              completedValue: completed.reduce((sum, row) => sum + (row.purchasePrice ?? 0), 0),
              averageDays: completed.length ? 12 : null, onTime: completed.length ? 91 : null,
            }}
            preview={{
              collectionOnly,
              initialTab: scenario === "Completed" ? "completed" : "active",
              collapsed: scenario === "Full table",
              initialFile: scenario === "Docked" ? "active0" : undefined,
              contacts: Object.fromEntries(source.filter(row => row.vendorSolicitorName).map(row => [row.id, contacts])),
              saveDate: (id, date) => setDateChanges(previous => ({ ...previous, [id]: date })),
              saveFee: input => { if (outcome === "failure") throw new Error("Example fee save failed. Try again."); setFeeChanges(previous => ({ ...previous, [input.transactionId]: input })); },
              complete: async (id, date) => {
                if (outcome === "failure") return { ok: false, error: "The example confirmation was declined." };
                if (outcome === "pending") await new Promise(resolve => setTimeout(resolve, 1400));
                setChanges(previous => ({ ...previous, [id]: date }));
                return { ok: true };
              },
            }} />
        )}
      </ShellFeedbackProvider>
    </div>
  );
}

export { files as completionFixtureFiles, contacts as completionFixtureContacts };
