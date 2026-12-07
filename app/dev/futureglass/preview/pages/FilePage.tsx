"use client";

// Property file — the keystone. Faithful to the real /agent/transactions/[id]:
// a hero, the milestone timeline strip, the sale-health sidebar, and the tabbed
// operational workspace (Overview / Activity / Chain / Reminders / Documents /
// Client portal). It carries a lot of real information through purposeful
// surfaces and grouping — not collapsed into a summary card. Every control is
// live against the preview store; completing a milestone, sending an update or
// logging a note is reflected across the app and in the contextual top bar.

import { useState } from "react";
import {
  House, PaperPlaneTilt, NotePencil, CheckCircle, Circle, ArrowLeft, LinkSimple, Bell,
  FileText, DeviceMobile, User, Scales, Clock, Warning, ShieldCheck, CaretRight,
} from "@phosphor-icons/react";
import { usePreview } from "../state/preview-context";
import { displayAddress, type PropertyFile, type Milestone, type Reminder } from "../data/fixtures";
import { SxButton, SxIconButton, SxSegmented, SxFloatField, SxMenu } from "../../studio/primitives";
import {
  PkCard, PkPill, PkThumb, PkJourney, PkAvatar, PkPageHead, PxBtn,
  fmtGBP, fmtDate, fmtRelative, riskTone, riskLabel,
} from "../kit/PageKit";

type TabId = "overview" | "activity" | "chain" | "reminders" | "documents" | "portal";
const TABS: { value: TabId; label: string }[] = [
  { value: "overview", label: "Overview" },
  { value: "activity", label: "Activity" },
  { value: "chain", label: "Chain" },
  { value: "reminders", label: "Reminders" },
  { value: "documents", label: "Documents" },
  { value: "portal", label: "Client portal" },
];

export function FilePage() {
  const p = usePreview();
  const f = p.fileById(p.route.fileId);
  const [tab, setTab] = useState<TabId>("overview");

  if (!f) {
    return (
      <div className="px-enter">
        <PkPageHead title="File not found" sub="This sale is no longer in the simulated pipeline." actions={<PxBtn variant="primary" onClick={() => p.navigate("files")}>Back to all files</PxBtn>} />
      </div>
    );
  }

  return (
    <div className="px-enter">
      <button onClick={() => p.navigate("files")} style={{ all: "unset", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6, color: "var(--sx-text-2)", fontSize: 12.5, marginBottom: 12 }}>
        <ArrowLeft size={14} /> All files
      </button>

      <Hero f={f} />

      <PkCard className="pad" style={{ marginTop: 14 }}>
        <TimelineStrip f={f} />
      </PkCard>

      <div style={{ display: "grid", gridTemplateColumns: p.viewport === "mobile" ? "1fr" : "minmax(0,1fr) 300px", gap: 16, marginTop: 16, alignItems: "start" }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ marginBottom: 14 }}>
            <SxSegmented value={tab} onChange={(v) => setTab(v as TabId)} options={TABS} />
          </div>
          {tab === "overview" && <OverviewTab f={f} />}
          {tab === "activity" && <ActivityTab f={f} />}
          {tab === "chain" && <ChainTab f={f} />}
          {tab === "reminders" && <RemindersTab f={f} />}
          {tab === "documents" && <DocumentsTab f={f} />}
          {tab === "portal" && <PortalTab f={f} />}
        </div>
        <HealthSidebar f={f} />
      </div>
    </div>
  );
}

function Hero({ f }: { f: PropertyFile }) {
  const p = usePreview();
  const statusTone = f.status === "completed" ? "ok" : f.status === "withdrawn" ? "neutral" : f.status === "on_hold" ? "warn" : riskTone(f.health.risk);
  return (
    <PkCard className="pad">
      <div style={{ display: "flex", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
        <PkThumb hue={f.photoHue} size={76} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h1 className="pk-h1" style={{ fontSize: 22 }}>{f.line1}</h1>
            <PkPill tone={statusTone as "ok" | "warn" | "risk" | "neutral"}>{f.stageLabel}</PkPill>
            {f.serviceType === "outsourced" && <PkPill tone="info">Outsourced</PkPill>}
          </div>
          <div className="pk-metaline" style={{ marginTop: 5 }}>
            <span>{f.town} {f.postcode}</span>
            <span className="sep" />
            <span>{f.tenure === "share_of_freehold" ? "Share of freehold" : f.tenure[0].toUpperCase() + f.tenure.slice(1)}</span>
            <span className="sep" />
            <span>{f.purchaseType === "cash_from_proceeds" ? "Cash from proceeds" : f.purchaseType[0].toUpperCase() + f.purchaseType.slice(1)}</span>
          </div>
          <div style={{ display: "flex", gap: 22, marginTop: 14, flexWrap: "wrap" }}>
            <Fact label="Price" value={fmtGBP(f.pricePence)} />
            <Fact label="Your fee" value={fmtGBP(f.feePence)} />
            <Fact label="Exchange" value={fmtDate(f.expectedExchange)} />
            <Fact label="Progress" value={`${f.progress}%`} />
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-end" }}>
          <div style={{ display: "flex", gap: 8 }}>
            <PkAvatar id={f.assignedTo} size={30} />
            {f.progressor && <PkAvatar id={f.progressor} size={30} />}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <PxBtn variant="secondary" icon={<NotePencil size={15} />} onClick={() => p.addNote(f.id, "Quick note from the file header.")}>Log note</PxBtn>
            <SxButton icon={<PaperPlaneTilt size={15} />} onRun={() => p.sendUpdate(f.id, "Progress update from the file header.")} successLabel="Sent">Send update</SxButton>
          </div>
        </div>
      </div>
    </PkCard>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="pk-stat-label">{label}</div>
      <div style={{ fontSize: 17, fontWeight: 540, letterSpacing: "-0.01em", fontVariantNumeric: "tabular-nums", color: "var(--sx-text)" }}>{value}</div>
    </div>
  );
}

function TimelineStrip({ f }: { f: PropertyFile }) {
  const p = usePreview();
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <span className="pk-card-title">Milestones</span>
        <span className="pk-stat-label">{f.milestones.filter((m) => m.state === "done").length} of {f.milestones.length} complete</span>
      </div>
      <div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 4 }}>
        {f.milestones.map((m) => (
          <MilestonePip key={m.code} m={m} onComplete={() => p.completeMilestone(f.id, m.code)} />
        ))}
      </div>
    </div>
  );
}

function MilestonePip({ m, onComplete }: { m: Milestone; onComplete: () => void }) {
  const done = m.state === "done";
  const current = m.state === "current";
  return (
    <div
      role={current ? "button" : undefined}
      onClick={current ? onComplete : undefined}
      title={current ? `Mark "${m.name}" complete` : m.name}
      style={{
        flex: "1 0 120px", minWidth: 120, padding: "9px 11px", borderRadius: 10,
        border: `1px solid ${current ? "color-mix(in srgb, var(--coral) 45%, transparent)" : "var(--sx-hair)"}`,
        background: done ? "var(--sx-ok-bg)" : current ? "var(--sx-selected)" : "var(--sx-surface)",
        cursor: current ? "pointer" : "default",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
        {done ? <CheckCircle size={15} weight="fill" style={{ color: "var(--sx-ok)" }} /> : current ? <Circle size={15} weight="bold" style={{ color: "var(--coral-ink)" }} /> : <Circle size={15} style={{ color: "var(--sx-text-3)" }} />}
        <span className="pk-stat-label" style={{ fontSize: 11 }}>{m.code}</span>
      </div>
      <div style={{ fontSize: 12.5, fontWeight: 520, color: done || current ? "var(--sx-text)" : "var(--sx-text-2)", lineHeight: 1.3 }}>{m.name}</div>
      {current && <div style={{ fontSize: 11, color: "var(--coral-ink)", marginTop: 4 }}>Tap to complete</div>}
    </div>
  );
}

function OverviewTab({ f }: { f: PropertyFile }) {
  const p = usePreview();
  const chain = p.chains.find((c) => c.id === f.chainId);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Next action */}
      <PkCard className="pad">
        <div className="pk-stat-label" style={{ marginBottom: 6 }}>Next action</div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div style={{ fontSize: 15, fontWeight: 520, color: "var(--sx-text)" }}>{f.health.nextStep.text}</div>
          <PxBtn variant="primary" size="sm" onClick={() => p.navigate("file", f.id)}>Take action</PxBtn>
        </div>
      </PkCard>

      {/* People */}
      <PkCard>
        <div className="pk-card-head"><span className="pk-card-title"><User size={16} /> People</span></div>
        <div className="pk-card-body" style={{ paddingTop: 0 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <PartySide title="Seller" people={f.vendors} firm={f.solicitors.vendorFirm} contact={f.solicitors.vendorContact} />
            <PartySide title="Buyer" people={f.purchasers} firm={f.solicitors.purchaserFirm} contact={f.solicitors.purchaserContact} />
          </div>
        </div>
      </PkCard>

      {/* Chain spine */}
      {chain && (
        <PkCard>
          <div className="pk-card-head"><span className="pk-card-title"><LinkSimple size={16} /> Chain</span><PxBtn variant="text" onClick={() => p.navigate("chains")}>Open chain</PxBtn></div>
          <div className="pk-card-body" style={{ paddingTop: 0 }}>
            <ChainSpine fileId={f.id} />
          </div>
        </PkCard>
      )}

      {/* Activity & notes (distinct) */}
      <ActivityTab f={f} compact />
    </div>
  );
}

function PartySide({ title, people, firm, contact }: { title: string; people: PropertyFile["vendors"]; firm?: string; contact?: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="pk-stat-label">{title}</div>
      {people.map((person, i) => (
        <div key={i}>
          <div style={{ fontSize: 13.5, fontWeight: 520, color: "var(--sx-text)" }}>{person.name}</div>
          {(person.phone || person.email) && <div className="pk-metaline" style={{ fontSize: 12 }}>{person.phone || person.email}</div>}
        </div>
      ))}
      <div style={{ marginTop: 4, paddingTop: 8, borderTop: "1px solid var(--sx-hair)" }}>
        <div className="pk-metaline" style={{ fontSize: 12 }}><Scales size={13} /> {firm ?? "No solicitor yet"}</div>
        {contact && <div className="pk-metaline" style={{ fontSize: 11.5, color: "var(--sx-meta)" }}>{contact}</div>}
      </div>
    </div>
  );
}

function ChainSpine({ fileId }: { fileId: string }) {
  const p = usePreview();
  const f = p.fileById(fileId);
  const chain = p.chains.find((c) => c.id === f?.chainId);
  if (!chain) return null;
  const ordered = [...chain.nodes].sort((a, b) => b.position - a.position);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      {ordered.map((n) => {
        const isThis = n.fileId === fileId;
        return (
          <div key={n.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 10, background: isThis ? "var(--sx-selected)" : "var(--sx-sunken)" }}>
            <span className="pk-dot" style={{ background: n.exchangeReady ? "var(--sx-ok)" : n.health === "at_risk" || n.health === "gone_quiet" ? "var(--sx-err)" : "var(--sx-warn)" }} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: isThis ? 560 : 440, color: "var(--sx-text)" }}>{n.address}{isThis ? "  (this sale)" : ""}</div>
              <div className="pk-metaline" style={{ fontSize: 11.5 }}>{n.agencyName} · {n.stageLabel}</div>
            </div>
            {n.exchangeReady && <PkPill tone="ok">Ready</PkPill>}
          </div>
        );
      })}
    </div>
  );
}

function ActivityTab({ f, compact }: { f: PropertyFile; compact?: boolean }) {
  const p = usePreview();
  const [filter, setFilter] = useState<"all" | "notes" | "audit">("all");
  const [draft, setDraft] = useState("");
  const items = p.activity.filter((a) => a.fileId === f.id).filter((a) => filter === "all" ? true : filter === "notes" ? a.kind === "note" : a.kind === "audit");

  return (
    <PkCard>
      <div className="pk-card-head">
        <span className="pk-card-title"><Clock size={16} /> Activity &amp; notes</span>
        <SxSegmented size="sm" value={filter} onChange={(v) => setFilter(v as typeof filter)} options={[{ value: "all", label: "All" }, { value: "notes", label: "Notes" }, { value: "audit", label: "Audit" }]} />
      </div>
      <div className="pk-card-body" style={{ paddingTop: 0 }}>
        {/* composer */}
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end", marginBottom: 14 }}>
          <div style={{ flex: 1 }}>
            <SxFloatField label="Add a note or send an update" value={draft} onChange={setDraft} multiline rows={2} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, paddingBottom: 20 }}>
            <PxBtn variant="secondary" size="sm" disabled={!draft.trim()} onClick={() => { p.addNote(f.id, draft.trim()); setDraft(""); }}>Note</PxBtn>
            <SxButton size="sm" onRun={async () => { if (!draft.trim()) return false; await p.sendUpdate(f.id, draft.trim()); setDraft(""); return true; }} successLabel="Sent">Send</SxButton>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          {items.length === 0 ? <span className="pk-stat-label">No activity of this kind yet.</span> : items.slice(0, compact ? 5 : 40).map((a) => (
            <div key={a.id} style={{ display: "flex", gap: 10, padding: "10px 0", borderTop: "1px solid var(--sx-hair)" }}>
              <span className="pk-dot" style={{ marginTop: 7, background: a.kind === "reply" ? "var(--sx-info)" : a.kind === "milestone" ? "var(--sx-ok)" : a.kind === "note" ? "var(--sx-prog)" : a.kind === "audit" ? "var(--sx-text-3)" : "var(--coral)" }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 13.5, fontWeight: 520, color: "var(--sx-text)" }}>{a.title}</span>
                  {a.kind === "note" && <PkPill tone="neutral">Internal</PkPill>}
                  {a.visibleToClient && <PkPill tone="info">Shared with client</PkPill>}
                  {a.unread && <span className="pk-dot" style={{ background: "var(--coral)" }} />}
                </div>
                {a.body && <div className="pk-metaline" style={{ marginTop: 2 }}>{a.body}</div>}
                <div className="pk-metaline" style={{ fontSize: 11.5, color: "var(--sx-meta)", marginTop: 2 }}>{fmtRelative(a.at)}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </PkCard>
  );
}

function ChainTab({ f }: { f: PropertyFile }) {
  const p = usePreview();
  if (!f.chainId) return <PkCard className="pad"><div className="pk-empty"><div className="pk-empty-ic"><LinkSimple size={22} /></div><div className="pk-empty-t">Not in a chain</div><div className="pk-empty-d">This sale isn't linked to an onward or related purchase.</div></div></PkCard>;
  return (
    <PkCard className="pad">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <span className="pk-card-title"><LinkSimple size={16} /> Chain position</span>
        <PxBtn variant="secondary" size="sm" onClick={() => p.navigate("chains")}>Full chain workspace</PxBtn>
      </div>
      <ChainSpine fileId={f.id} />
    </PkCard>
  );
}

function RemindersTab({ f }: { f: PropertyFile }) {
  const p = usePreview();
  const rems = p.reminders.filter((r) => r.fileId === f.id);
  if (rems.length === 0) return <PkCard className="pad"><div className="pk-empty"><div className="pk-empty-ic"><CheckCircle size={22} weight="fill" /></div><div className="pk-empty-t">No outstanding reminders</div><div className="pk-empty-d">This file is up to date.</div></div></PkCard>;
  return (
    <PkCard>
      <div className="pk-card-head"><span className="pk-card-title"><Bell size={16} /> Reminders</span></div>
      <div className="pk-card-body" style={{ paddingTop: 0 }}>
        <div className="pk-rows">{rems.map((r) => <FileReminderRow key={r.id} r={r} />)}</div>
      </div>
    </PkCard>
  );
}

function FileReminderRow({ r }: { r: Reminder }) {
  const p = usePreview();
  const tone = r.snoozedUntil ? "neutral" : r.state === "escalated" ? "risk" : r.state === "overdue" ? "attn" : r.state === "due_today" ? "info" : "neutral";
  const label = r.snoozedUntil ? `Snoozed ${fmtRelative(r.snoozedUntil)}` : r.state === "escalated" ? "Escalated" : r.state === "overdue" ? "Overdue" : r.state === "due_today" ? "Due today" : `Due ${fmtRelative(r.due)}`;
  return (
    <div className="pk-row">
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: 13.5, fontWeight: 520, color: "var(--sx-text)" }}>{r.name}</div>
        <div className="pk-metaline"><PkPill tone={tone as "risk" | "attn" | "info" | "neutral"}>{label}</PkPill><span>{r.responsible === "client" ? "With client" : "With solicitor"}</span>{r.chased > 0 && <span>Chased {r.chased}×</span>}</div>
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        <PxBtn variant="secondary" size="sm" onClick={() => p.markChased(r.id)}>Chase</PxBtn>
        <SxMenu trigger={() => <span className="sx-btn sx-btn-sec" data-size="sm">Snooze</span>} items={[{ label: "Tomorrow", onSelect: () => p.snoozeReminder(r.id, 1) }, { label: "In 3 days", onSelect: () => p.snoozeReminder(r.id, 3) }, { label: "Next week", onSelect: () => p.snoozeReminder(r.id, 7) }]} />
        <SxIconButton size="sm" variant="secondary" label="Mark done" onClick={() => p.completeReminder(r.id)}><CheckCircle size={16} /></SxIconButton>
      </div>
    </div>
  );
}

function DocumentsTab({ f }: { f: PropertyFile }) {
  const p = usePreview();
  const docs = p.docs.filter((d) => d.fileId === f.id);
  return (
    <PkCard>
      <div className="pk-card-head"><span className="pk-card-title"><FileText size={16} /> Documents</span><PxBtn variant="secondary" size="sm" icon={<FileText size={14} />}>Upload</PxBtn></div>
      <div className="pk-card-body" style={{ paddingTop: 0 }}>
        {docs.length === 0 ? <span className="pk-stat-label">No documents uploaded.</span> : (
          <div className="pk-rows">
            {docs.map((d) => (
              <div key={d.id} className="pk-row" data-interactive="true">
                <span style={{ width: 34, height: 34, borderRadius: 8, display: "grid", placeItems: "center", background: "var(--sx-sunken)", color: "var(--sx-text-2)" }}><FileText size={17} /></span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13.5, color: "var(--sx-text)" }}>{d.name}</div>
                  <div className="pk-metaline" style={{ fontSize: 11.5 }}>{d.kind} · {d.side === "shared" ? "Shared" : d.side === "vendor" ? "Seller" : "Buyer"} · {fmtRelative(d.at)}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </PkCard>
  );
}

function PortalTab({ f }: { f: PropertyFile }) {
  return (
    <PkCard className="pad">
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}><DeviceMobile size={18} /><span className="pk-card-title">Client portal</span></div>
      <p className="pk-sub" style={{ marginBottom: 14 }}>This is what the buyer and seller see: a clean, read-only mirror of progress. No internal notes or audit entries are shown.</p>
      <div style={{ maxWidth: 360, margin: "0 auto", border: "1px solid var(--sx-border)", borderRadius: 20, padding: 18, background: "var(--sx-surface-2)" }}>
        <div style={{ fontSize: 15, fontWeight: 560, color: "var(--sx-text)" }}>{f.line1}</div>
        <div className="pk-metaline" style={{ marginBottom: 12 }}>Your sale is {f.progress}% of the way to completion</div>
        <PkJourney progress={f.progress} />
        <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 8 }}>
          {f.milestones.filter((m) => m.state !== "todo").slice(-4).map((m) => (
            <div key={m.code} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {m.state === "done" ? <CheckCircle size={16} weight="fill" style={{ color: "var(--sx-ok)" }} /> : <Circle size={16} style={{ color: "var(--coral-ink)" }} />}
              <span style={{ fontSize: 13, color: "var(--sx-text)" }}>{m.name}</span>
            </div>
          ))}
        </div>
      </div>
    </PkCard>
  );
}

function HealthSidebar({ f }: { f: PropertyFile }) {
  const tone = riskTone(f.health.risk);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, position: "sticky", top: 4 }}>
      <PkCard className="pad">
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          {f.health.risk === "none" ? <ShieldCheck size={18} style={{ color: "var(--sx-ok)" }} /> : <Warning size={18} weight="fill" style={{ color: "var(--sx-err)" }} />}
          <span className="pk-card-title">Sale health</span>
        </div>
        <PkPill tone={tone}>{riskLabel(f.health.risk)}</PkPill>
        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 10 }}>
          <SideFact label="Pace" value={f.health.pace === "ahead" ? "Ahead of schedule" : f.health.pace === "on_track" ? "On track" : f.health.pace === "slipping" ? "Slipping" : "Stalled"} />
          <SideFact label="Last activity" value={f.health.lastActivityLabel} />
          <SideFact label="Outstanding tasks" value={String(f.health.overdueTasks)} />
          {f.health.daysStuckOnMilestone != null && <SideFact label="Stuck on milestone" value={`${f.health.daysStuckOnMilestone} days`} />}
        </div>
      </PkCard>
      <PkCard className="pad">
        <span className="pk-card-title" style={{ fontSize: 14 }}>Key dates</span>
        <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 10 }}>
          <SideFact label="Expected exchange" value={fmtDate(f.expectedExchange)} />
          <SideFact label="Target completion" value={fmtDate(f.completionDate)} />
          {f.exchangedAt && <SideFact label="Exchanged" value={fmtDate(f.exchangedAt)} />}
        </div>
      </PkCard>
      <PkCard className="pad">
        <span className="pk-card-title" style={{ fontSize: 14 }}>Progress</span>
        <div style={{ marginTop: 10 }}><PkJourney progress={f.progress} /></div>
        <div className="pk-metaline" style={{ marginTop: 8 }}>{f.milestones.filter((m) => m.state === "done").length} of {f.milestones.length} milestones</div>
      </PkCard>
    </div>
  );
}

function SideFact({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
      <span className="pk-stat-label">{label}</span>
      <span style={{ fontSize: 13, fontWeight: 520, color: "var(--sx-text)", textAlign: "right" }}>{value}</span>
    </div>
  );
}
