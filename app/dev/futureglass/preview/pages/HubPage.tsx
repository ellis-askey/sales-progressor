"use client";

// Sales Hub — the cockpit landing. Faithful to the real /agent/hub: an
// immediately legible urgency hierarchy (needs-your-attention → triage, one open
// at a time → pipeline → wins → activity). Routine work never competes visually
// with genuinely urgent issues. Every action is live against the preview store
// and reflected across the app.

import { useState } from "react";
import {
  Warning, CaretRight, CheckCircle, BellRinging, Clock, TrendUp, House,
  Sparkle, ChatCircleDots, CalendarCheck, PhoneCall,
} from "@phosphor-icons/react";
import { usePreview } from "../state/preview-context";
import { pipelineStats, pipelineByStage, riskBuckets, STAGE_ORDER } from "../data/streams";
import { displayAddress, type PropertyFile, type Reminder } from "../data/fixtures";
import { SxIconButton, SxMenu } from "../../studio/primitives";
import {
  PkPageHead, PkSection, PkCard, PkStat, PkPill, PkThumb, PkEmpty, PkAvatar, PxBtn,
  fmtGBP, fmtGBPk, fmtRelative, riskTone, riskLabel,
} from "../kit/PageKit";

const STAGE_LABELS: Record<string, string> = {
  offer: "Offer accepted", legals: "Legals", enquiries: "Enquiries", searches: "Searches",
  report: "Report on title", exchange: "Ready to exchange", completion: "Completing",
};

export function HubPage() {
  const p = usePreview();
  const stats = pipelineStats(p.files);
  const byStage = pipelineByStage(p.files);
  const risk = riskBuckets(p.files);
  const attention = p.reminders.filter((r) => (r.state === "escalated" || r.state === "overdue" || r.state === "due_today") && !r.snoozedUntil);
  const wins = p.files.filter((f) => f.status === "completed" || f.exchangedAt).slice(0, 4);
  const recent = p.activity.slice(0, 6);

  if (p.files.length === 0) {
    return (
      <div className="px-enter">
        <PkPageHead eyebrow="Good morning, Alex" title="Welcome to Horizon Residential" sub="Your pipeline is empty. Add your first sale to start tracking milestones, reminders and chain progress." />
        <PkCard soft>
          <PkEmpty
            icon={<House size={22} />}
            title="No active sales yet"
            desc="When you add a sale, it appears here with its milestones, automated chasing and live visibility for everyone involved."
            action={<PxBtn variant="primary" onClick={() => p.navigate("newsale")}>Add your first sale</PxBtn>}
          />
        </PkCard>
      </div>
    );
  }

  return (
    <div className="px-enter-stagger">
      <PkPageHead
        eyebrow="Good morning, Alex"
        title="Hub"
        sub="Here's what needs you today, and how the pipeline is tracking."
      />

      {/* NEEDS YOUR ATTENTION — the top of the urgency hierarchy */}
      <PkSection title="Needs your attention" note={attention.length ? `${attention.length} items` : undefined}>
        {attention.length === 0 ? (
          <PkCard soft><PkEmpty icon={<CheckCircle size={22} weight="fill" />} title="You're all caught up" desc="No overdue reminders or escalations right now." /></PkCard>
        ) : (
          <PkCard soft>
            <div className="pk-rows">
              {attention.slice(0, 6).map((r) => <AttentionRow key={r.id} r={r} />)}
            </div>
          </PkCard>
        )}
      </PkSection>

      {/* TRIAGE — one open at a time, ranked by cost of inaction */}
      <TriageStack risk={risk} />

      {/* PIPELINE AT A GLANCE */}
      <PkSection title="Pipeline at a glance" action={<PxBtn variant="text" onClick={() => p.navigate("files")}>All files</PxBtn>}>
        <div className="pk-grid pk-cols-4">
          {byStage.filter((s) => s.stage !== "completion").map((s) => (
            <PkCard key={s.stage} className="pad" style={{ cursor: "pointer" }}>
              <button onClick={() => p.navigate("files")} style={{ all: "unset", cursor: "pointer", width: "100%" }}>
                <div className="pk-stat-num" style={{ fontSize: 24 }}>{s.count}</div>
                <div className="pk-stat-label" style={{ marginTop: 4 }}>{STAGE_LABELS[s.stage]}</div>
              </button>
            </PkCard>
          ))}
        </div>
      </PkSection>

      {/* PIPELINE HEALTH */}
      <PkSection title="Pipeline health">
        <div className="pk-grid pk-cols-4">
          <PkCard><PkStat value={stats.activeFiles} label="Active files" delta={{ dir: "up", text: `${stats.newThisMonth} new` }} /></PkCard>
          <PkCard><PkStat value={stats.exchangingThisWeek} label="Exchanging this week" /></PkCard>
          <PkCard><PkStat value={stats.completingThisMonth} label="Completing this month" /></PkCard>
          <PkCard><PkStat value={fmtGBPk(stats.pipelineFeesPence)} label="Fee pipeline" /></PkCard>
        </div>
        <PkCard className="pad" style={{ marginTop: 14 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <span className="pk-card-title"><TrendUp size={17} /> Pipeline value</span>
            <span className="pk-stat-num" style={{ fontSize: 22 }}>{fmtGBP(stats.pipelineValuePence)}</span>
          </div>
          <StageBar byStage={byStage} />
        </PkCard>
      </PkSection>

      {/* WINS + RECENT ACTIVITY */}
      <div className="pk-grid pk-cols-2" style={{ marginTop: "var(--sp-section)", alignItems: "start" }}>
        <PkCard soft>
          <div className="pk-card-head"><span className="pk-card-title"><Sparkle size={17} weight="fill" /> Recent wins</span></div>
          <div className="pk-card-body" style={{ paddingTop: 0 }}>
            {wins.length === 0 ? <span className="pk-stat-label">No exchanges yet this period.</span> : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {wins.map((f) => (
                  <div key={f.id} style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }} onClick={() => p.navigate("file", f.id)}>
                    <PkThumb hue={f.photoHue} size={34} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="pk-addr" style={{ fontSize: 13 }}>{f.line1}</div>
                      <div className="pk-metaline">{f.status === "completed" ? "Completed" : "Exchanged"} {fmtRelative(f.completionDate || f.exchangedAt)}</div>
                    </div>
                    <span className="pk-stat-label" style={{ fontVariantNumeric: "tabular-nums" }}>{fmtGBPk(f.feePence)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </PkCard>

        <PkCard soft>
          <div className="pk-card-head"><span className="pk-card-title"><Clock size={17} /> Recent activity</span><PxBtn variant="text" onClick={() => p.navigate("comms")}>Open updates</PxBtn></div>
          <div className="pk-card-body" style={{ paddingTop: 0 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
              {recent.map((a) => {
                const f = p.fileById(a.fileId);
                return (
                  <div key={a.id} style={{ display: "flex", gap: 10 }}>
                    <span className="pk-dot" style={{ marginTop: 6, background: a.kind === "reply" ? "var(--sx-info)" : a.kind === "milestone" ? "var(--sx-ok)" : "var(--sx-text-3)" }} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13, color: "var(--sx-text)" }}>{a.title}</div>
                      <div className="pk-metaline">{f ? f.line1 : "—"} · {fmtRelative(a.at)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </PkCard>
      </div>
    </div>
  );
}

function AttentionRow({ r }: { r: Reminder }) {
  const p = usePreview();
  const f = p.fileById(r.fileId);
  if (!f) return null;
  const tone = r.state === "escalated" ? "risk" : r.state === "overdue" ? "attn" : "info";
  const stateLabel = r.state === "escalated" ? "Escalated" : r.state === "overdue" ? "Overdue" : "Due today";
  return (
    <div className="pk-row" data-interactive="true" onClick={() => p.navigate("file", f.id)}>
      <PkThumb hue={f.photoHue} size={42} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="pk-addr">{f.line1}</div>
        <div className="pk-metaline">
          <span>{r.name}</span>
          <PkPill tone={tone as "risk" | "attn" | "info"}>{stateLabel}</PkPill>
          <span>{r.side === "vendor" ? "Seller side" : "Buyer side"}</span>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }} onClick={(e) => e.stopPropagation()}>
        <PxBtn variant="secondary" size="sm" onClick={() => p.markChased(r.id)}>Chase</PxBtn>
        <SxMenu
          trigger={({ open }) => <span className="sx-btn sx-btn-sec" data-size="sm" aria-expanded={open}>Snooze</span>}
          items={[
            { label: "Tomorrow", onSelect: () => p.snoozeReminder(r.id, 1) },
            { label: "In 3 days", onSelect: () => p.snoozeReminder(r.id, 3) },
            { label: "Next week", onSelect: () => p.snoozeReminder(r.id, 7) },
          ]}
        />
        <SxIconButton size="sm" variant="secondary" label="Mark done" onClick={() => p.completeReminder(r.id)}><CheckCircle size={16} /></SxIconButton>
      </div>
    </div>
  );
}

type RiskBuckets = ReturnType<typeof riskBuckets>;
function TriageStack({ risk }: { risk: RiskBuckets }) {
  const p = usePreview();
  const cards = [
    { id: "at_risk", title: "Files at risk", icon: <Warning size={17} weight="fill" />, tone: "risk" as const, files: risk.atRisk },
    { id: "gone_quiet", title: "Gone quiet, worth a nudge", icon: <PhoneCall size={17} />, tone: "warn" as const, files: risk.goneQuiet },
    { id: "surveys", title: "Surveys & valuations to confirm", icon: <CalendarCheck size={17} />, tone: "info" as const, files: risk.watch.slice(0, 3) },
    { id: "enquiries", title: "Stalled enquiries", icon: <ChatCircleDots size={17} />, tone: "warn" as const, files: p.files.filter((f) => f.stage === "enquiries").slice(0, 3) },
  ].filter((c) => c.files.length > 0);

  const [openId, setOpenId] = useState<string | null>(cards[0]?.id ?? null);
  if (cards.length === 0) return null;

  return (
    <PkSection title="Triage" note="Ranked by what costs you most today">
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {cards.map((c) => {
          const open = openId === c.id;
          return (
            <PkCard key={c.id} soft>
              <button className="pk-disc-head" onClick={() => setOpenId(open ? null : c.id)} aria-expanded={open}>
                <span className="pk-disc-caret" data-open={open}><CaretRight size={15} weight="bold" /></span>
                <span className="pk-card-title" style={{ flex: 1 }}>{c.icon} {c.title}</span>
                <PkPill tone={c.tone}>{c.files.length}</PkPill>
              </button>
              {open && (
                <div className="pk-card-body" style={{ paddingTop: 0 }}>
                  <div className="pk-rows">
                    {c.files.map((f: PropertyFile) => (
                      <div key={f.id} className="pk-row" data-interactive="true" onClick={() => p.navigate("file", f.id)}>
                        <PkThumb hue={f.photoHue} size={38} />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="pk-addr" style={{ fontSize: 13.5 }}>{displayAddress(f)}</div>
                          <div className="pk-metaline">{f.health.nextStep.text}</div>
                        </div>
                        <PkPill tone={riskTone(f.health.risk)}>{riskLabel(f.health.risk)}</PkPill>
                        <PkAvatar id={f.assignedTo} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </PkCard>
          );
        })}
      </div>
    </PkSection>
  );
}

function StageBar({ byStage }: { byStage: { stage: string; count: number }[] }) {
  const total = byStage.reduce((s, x) => s + x.count, 0) || 1;
  const colours = ["#c9a978", "#8a6d3b", "#2f6cae", "#0e8a8a", "#6a7bae", "#0f7a4f"];
  return (
    <div>
      <div style={{ display: "flex", height: 10, borderRadius: 999, overflow: "hidden", background: "var(--sx-sunken)" }}>
        {byStage.filter((s) => s.stage !== "completion").map((s, i) => (
          <div key={s.stage} title={`${STAGE_LABELS[s.stage]}: ${s.count}`} style={{ width: `${(s.count / total) * 100}%`, background: colours[i % colours.length] }} />
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 10 }}>
        {byStage.filter((s) => s.stage !== "completion").map((s, i) => (
          <span key={s.stage} className="pk-metaline" style={{ fontSize: 12 }}>
            <span className="pk-dot" style={{ background: colours[i % colours.length] }} /> {STAGE_LABELS[s.stage]} <b style={{ fontVariantNumeric: "tabular-nums", color: "var(--sx-text)" }}>{s.count}</b>
          </span>
        ))}
      </div>
    </div>
  );
}
