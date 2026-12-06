"use client";

// Completions — upcoming exchanges and completions. Faithful to the real
// /agent/completions: the sales approaching the two moments that matter most,
// grouped by what's imminent, with a one-tap confirmation that advances the file
// and a small strip showing how much fee is locking in. Every action is live
// against the preview store and reflected across the app; nothing touches
// production.

import {
  CalendarCheck, ArrowRight,
} from "@phosphor-icons/react";
import { usePreview } from "../state/preview-context";
import { TODAY, displayAddress, type PropertyFile } from "../data/fixtures";
import {
  PkPageHead, PkSection, PkCard, PkStat, PkPill, PkThumb, PkAvatar, PkEmpty, PxBtn,
  fmtDate, fmtRelative, fmtGBPk,
} from "../kit/PageKit";

const DAY = 86400000;
const T = Date.parse(TODAY);
const within = (iso: string | null | undefined, days: number) =>
  !!iso && Date.parse(iso) - T <= days * DAY && Date.parse(iso) >= T;
const daysUntil = (iso?: string | null) => (iso ? Math.round((Date.parse(iso) - T) / DAY) : 999);

type Confirm = "exchange" | "completion";
type Group = { id: string; title: string; files: PropertyFile[]; confirm: Confirm; dateOf: (f: PropertyFile) => string | null | undefined };

export function CompletionsPage() {
  const p = usePreview();
  const active = p.files.filter((f) => f.status === "active");

  const exchanging = active.filter((f) => within(f.expectedExchange, 7)).sort((a, b) => daysUntil(a.expectedExchange) - daysUntil(b.expectedExchange));
  const completing = active.filter((f) => within(f.completionDate, 31)).sort((a, b) => daysUntil(a.completionDate) - daysUntil(b.completionDate));
  const awaiting = active.filter((f) => !!f.exchangedAt).sort((a, b) => daysUntil(a.completionDate) - daysUntil(b.completionDate));

  // fees that lock in this month (fee locks at exchange)
  const lockingThisMonth = active.filter((f) => within(f.expectedExchange, 31));
  const feesLocking = lockingThisMonth.reduce((s, f) => s + f.feePence, 0);

  const groups: Group[] = [
    { id: "exchanging", title: "Exchanging this week", files: exchanging, confirm: "exchange", dateOf: (f) => f.expectedExchange },
    { id: "completing", title: "Completing this month", files: completing, confirm: "completion", dateOf: (f) => f.completionDate },
    { id: "awaiting", title: "Exchanged, awaiting completion", files: awaiting, confirm: "completion", dateOf: (f) => f.completionDate },
  ];
  const liveGroups = groups.filter((g) => g.files.length > 0);

  if (p.files.length === 0 || liveGroups.length === 0) {
    return (
      <div className="px-enter">
        <PkPageHead eyebrow="Completions" title="Exchanges and completions" sub="The sales approaching exchange and completion will appear here, ranked by what's most imminent." />
        <PkCard soft>
          <PkEmpty
            icon={<CalendarCheck size={22} />}
            title={p.files.length === 0 ? "No active sales yet" : "Nothing imminent"}
            desc={p.files.length === 0
              ? "When you add a sale, its expected exchange and completion dates appear here as they approach."
              : "No sales are exchanging this week or completing this month. Check back as dates firm up."}
          />
        </PkCard>
      </div>
    );
  }

  return (
    <div className="px-enter">
      <PkPageHead
        eyebrow="Completions"
        title="Exchanges and completions"
        sub="The two moments that matter most, ranked by what's most imminent. Confirm each as it happens to move the file on."
      />

      {/* stat strip */}
      <PkSection>
        <div className="pk-grid pk-cols-3">
          <PkCard><PkStat value={exchanging.length} label="Exchanging this week" /></PkCard>
          <PkCard><PkStat value={completing.length} label="Completing this month" /></PkCard>
          <PkCard><PkStat value={fmtGBPk(feesLocking)} label="Fees locking this month" /></PkCard>
        </div>
      </PkSection>

      {liveGroups.map((g) => (
        <PkSection key={g.id} title={g.title} note={`${g.files.length} ${g.files.length === 1 ? "sale" : "sales"}`}>
          <PkCard soft>
            <div className="pk-rows">
              {g.files.map((f) => <CompletionRow key={f.id} f={f} confirm={g.confirm} date={g.dateOf(f)} />)}
            </div>
          </PkCard>
        </PkSection>
      ))}
    </div>
  );
}

function CompletionRow({ f, confirm, date }: { f: PropertyFile; confirm: Confirm; date: string | null | undefined }) {
  const p = usePreview();
  const current = f.milestones.find((m) => m.state === "current");
  const d = daysUntil(date);
  const countdownTone: "ok" | "warn" | "info" = f.exchangedAt && confirm === "completion" ? "ok" : d <= 2 ? "warn" : "info";
  const label = confirm === "exchange" ? "Confirm exchange" : "Confirm completion";

  return (
    <div className="pk-row" data-interactive="true" onClick={() => p.navigate("file", f.id)}>
      <PkThumb hue={f.photoHue} size={44} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="pk-addr">{displayAddress(f)}</div>
        <div className="pk-metaline">
          <span>{confirm === "exchange" ? "Exchange" : "Completion"} {fmtDate(date)}</span>
          <PkPill tone={countdownTone}>{f.exchangedAt && confirm === "completion" ? `Exchanged ${fmtRelative(f.exchangedAt)}` : fmtRelative(date)}</PkPill>
          {current && <span>{current.name}</span>}
        </div>
      </div>
      <PkAvatar id={f.assignedTo} />
      <div onClick={(e) => e.stopPropagation()} style={{ display: "flex", alignItems: "center" }}>
        {current ? (
          <PxBtn variant="primary" size="sm" icon={<ArrowRight size={14} />} onClick={() => p.completeMilestone(f.id, current.code)}>{label}</PxBtn>
        ) : (
          <PkPill tone="ok">Done</PkPill>
        )}
      </div>
    </div>
  );
}
