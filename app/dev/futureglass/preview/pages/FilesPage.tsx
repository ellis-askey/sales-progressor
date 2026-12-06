"use client";

// All Files — the working file list. Faithful to the real /agent/transactions:
// status tabs with live counts, a List/Pipeline view switch, a pipeline stat
// strip, search + grouped filter chips, dense responsive rows carrying the real
// operational information (risk, stage, next step, exchange forecast, owners),
// and a selection + bulk layer. Every control is live against the preview store;
// opening a file, selecting, searching and filtering all behave as they do in
// the real app, but entirely in-memory.

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import {
  MagnifyingGlass, ListBullets, Kanban, House,
  UserPlus, Bell, Export,
} from "@phosphor-icons/react";
import { usePreview } from "../state/preview-context";
import { pipelineStats, STAGE_ORDER } from "../data/streams";
import { type PropertyFile, type FileStatus, type Tone } from "../data/fixtures";
import { SxSegmented, SxChip, SxInput, SxCheckbox } from "../../studio/primitives";
import { ScrollFade } from "@/components/ui/ScrollFade";
import {
  PkPageHead, PkSection, PkCard, PkPill, PkThumb, PkJourney, PkAvatar, PkEmpty, PxBtn,
  fmtGBP, fmtGBPk, fmtDate, riskTone, riskLabel,
} from "../kit/PageKit";

type StatusTab = FileStatus | "all";

const STATUS_ORDER: StatusTab[] = ["active", "on_hold", "completed", "withdrawn", "all"];
const STATUS_LABEL: Record<StatusTab, string> = {
  active: "Active", on_hold: "On hold", completed: "Completed", withdrawn: "Withdrawn", all: "All",
};
const STAGE_LABELS: Record<string, string> = {
  offer: "Offer accepted", legals: "Legals", enquiries: "Enquiries", searches: "Searches",
  report: "Report on title", exchange: "Ready to exchange", completion: "Completing",
};

const toneColour = (t: Tone): string =>
  t === "risk" ? "var(--sx-err)" : t === "warn" ? "var(--sx-warn)" : t === "info" ? "var(--sx-info)" : t === "ok" ? "var(--sx-ok)" : "var(--sx-text-2)";

// semantic pill for a file: risk while active, lifecycle state otherwise.
function filePill(f: PropertyFile): { tone: Tone; label: string } {
  if (f.status === "completed") return { tone: "ok", label: "Completed" };
  if (f.status === "withdrawn") return { tone: "neutral", label: "Withdrawn" };
  if (f.status === "on_hold") return { tone: "warn", label: "On hold" };
  return { tone: riskTone(f.health.risk), label: riskLabel(f.health.risk) };
}

export function FilesPage() {
  const p = usePreview();
  const mobile = p.viewport === "mobile";
  const stats = useMemo(() => pipelineStats(p.files), [p.files]);

  const [status, setStatus] = useState<StatusTab>("active");
  const [view, setView] = useState<"list" | "pipeline">("list");
  const [query, setQuery] = useState("");
  const [riskSel, setRiskSel] = useState<string[]>([]);
  const [serviceSel, setServiceSel] = useState<string[]>([]);
  const [ownerSel, setOwnerSel] = useState<string[]>([]);

  const toggle = (arr: string[], set: (v: string[]) => void, key: string) =>
    set(arr.includes(key) ? arr.filter((k) => k !== key) : [...arr, key]);

  // ── filtering: OR within each group, AND across groups ──────────────────────
  const q = query.trim().toLowerCase();
  const matchQuery = (f: PropertyFile) =>
    !q || f.line1.toLowerCase().includes(q) || f.town.toLowerCase().includes(q) || f.postcode.toLowerCase().includes(q);
  const matchRisk = (f: PropertyFile) =>
    riskSel.length === 0 || riskSel.some((k) => (k === "stalled" ? f.health.pace === "stalled" : f.health.risk === k));
  const matchService = (f: PropertyFile) => serviceSel.length === 0 || serviceSel.includes(f.serviceType);
  const matchOwner = (f: PropertyFile) =>
    ownerSel.length === 0 || ownerSel.includes(f.assignedTo) || (f.progressor != null && ownerSel.includes(f.progressor));

  // the base set honours search + chips but not the status tab, so the tab
  // counts reflect the active filters.
  const base = useMemo(
    () => p.files.filter((f) => matchQuery(f) && matchRisk(f) && matchService(f) && matchOwner(f)),
    [p.files, q, riskSel, serviceSel, ownerSel],
  );
  const counts: Record<StatusTab, number> = {
    active: base.filter((f) => f.status === "active").length,
    on_hold: base.filter((f) => f.status === "on_hold").length,
    completed: base.filter((f) => f.status === "completed").length,
    withdrawn: base.filter((f) => f.status === "withdrawn").length,
    all: base.length,
  };
  const filtered = status === "all" ? base : base.filter((f) => f.status === status);
  const filteredIds = filtered.map((f) => f.id);
  const filtersActive = !!q || riskSel.length > 0 || serviceSel.length > 0 || ownerSel.length > 0;

  // ── global empty: a brand-new agency with no sales at all ───────────────────
  if (p.files.length === 0) {
    return (
      <div className="px-enter">
        <PkPageHead eyebrow="Horizon Residential" title="All files" sub="Every sale you're progressing, in one place." />
        <PkCard soft>
          <PkEmpty
            icon={<House size={22} />}
            title="No active sales yet"
            desc="When you add a sale it appears here with its milestones, automated chasing and live visibility for everyone involved."
            action={<PxBtn variant="primary" onClick={() => p.navigate("newsale")}>Add your first sale</PxBtn>}
          />
        </PkCard>
      </div>
    );
  }

  const allSelected = filtered.length > 0 && filtered.every((f) => p.selected.includes(f.id));
  const someSelected = !allSelected && filtered.some((f) => p.selected.includes(f.id));

  return (
    <div className="px-enter">
      <PkPageHead
        eyebrow="Horizon Residential"
        title="All files"
        sub="Every sale you're progressing, in one place. Filter, search and open any file."
      />

      {/* pipeline stat strip */}
      <StatStrip
        mobile={mobile}
        items={[
          { value: stats.activeFiles, label: "Active files" },
          { value: stats.exchangingThisWeek, label: "Exchanging this week" },
          { value: stats.completingThisMonth, label: "Completing this month" },
          { value: fmtGBPk(stats.pipelineValuePence), label: "Pipeline value" },
          { value: fmtGBPk(stats.pipelineFeesPence), label: "Fee pipeline" },
        ]}
      />

      {/* tabs + view switch */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: "var(--sp-section)", flexWrap: "wrap" }}>
        <SxSegmented<StatusTab>
          value={status}
          onChange={setStatus}
          options={STATUS_ORDER.map((s) => ({
            value: s,
            label: (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                {STATUS_LABEL[s]}
                <span style={{ fontVariantNumeric: "tabular-nums", fontSize: 11, color: "var(--sx-meta)", fontWeight: 560 }}>{counts[s]}</span>
              </span>
            ),
          }))}
        />
        <SxSegmented<"list" | "pipeline">
          value={view}
          onChange={setView}
          options={[
            { value: "list", label: <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><ListBullets size={15} /> List</span> },
            { value: "pipeline", label: <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Kanban size={15} /> Pipeline</span> },
          ]}
        />
      </div>

      {/* search + filter chips */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 14, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 260px", maxWidth: 420 }}>
          <SxInput value={query} onChange={setQuery} placeholder="Search by address, town or postcode" leftIcon={<MagnifyingGlass size={16} />} />
        </div>
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center" }}>
          <SxChip active={riskSel.includes("at_risk")} onClick={() => toggle(riskSel, setRiskSel, "at_risk")}>At risk</SxChip>
          <SxChip active={riskSel.includes("gone_quiet")} onClick={() => toggle(riskSel, setRiskSel, "gone_quiet")}>Gone quiet</SxChip>
          <SxChip active={riskSel.includes("stalled")} onClick={() => toggle(riskSel, setRiskSel, "stalled")}>Stalled</SxChip>
          <span style={{ width: 1, height: 20, background: "var(--sx-hair)", margin: "0 2px" }} />
          <SxChip active={serviceSel.includes("self")} onClick={() => toggle(serviceSel, setServiceSel, "self")}>Self-managed</SxChip>
          <SxChip active={serviceSel.includes("outsourced")} onClick={() => toggle(serviceSel, setServiceSel, "outsourced")}>Outsourced</SxChip>
          <span style={{ width: 1, height: 20, background: "var(--sx-hair)", margin: "0 2px" }} />
          {p.agents.map((a) => (
            <SxChip key={a.id} active={ownerSel.includes(a.id)} onClick={() => toggle(ownerSel, setOwnerSel, a.id)}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <span className="pk-dot" style={{ background: a.colour }} />
                {a.name.split(" ")[0]}
              </span>
            </SxChip>
          ))}
          {filtersActive && (
            <PxBtn variant="text" size="sm" onClick={() => { setQuery(""); setRiskSel([]); setServiceSel([]); setOwnerSel([]); }}>Clear filters</PxBtn>
          )}
        </div>
      </div>

      {/* bulk selection bar (in addition to the shell's contextual top bar) */}
      {p.selected.length > 0 && (
        <PkCard pad style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", borderColor: "color-mix(in srgb, var(--coral) 42%, var(--sx-border))", background: "var(--sx-selected)" }}>
          <span style={{ fontSize: 13.5, fontWeight: 560, color: "var(--sx-text)" }}>{p.selected.length} selected</span>
          <span className="pk-stat-label">across your pipeline</span>
          <div style={{ flex: 1 }} />
          <PxBtn variant="secondary" size="sm" icon={<UserPlus size={15} />} onClick={() => p.clearSelect()}>Assign</PxBtn>
          <PxBtn variant="secondary" size="sm" icon={<Bell size={15} />} onClick={() => p.clearSelect()}>Add reminder</PxBtn>
          <PxBtn variant="secondary" size="sm" icon={<Export size={15} />} onClick={() => { p.bar.triggers.background(); p.clearSelect(); }}>Export</PxBtn>
          <PxBtn variant="text" size="sm" onClick={() => p.clearSelect()}>Clear</PxBtn>
        </PkCard>
      )}

      <PkSection>
        {filtered.length === 0 ? (
          <PkCard soft>
            <PkEmpty
              icon={<MagnifyingGlass size={22} />}
              title="No files match"
              desc={filtersActive ? "Nothing matches the current search and filters. Try widening them." : `No ${status === "all" ? "" : STATUS_LABEL[status].toLowerCase() + " "}files right now.`}
              action={filtersActive ? <PxBtn variant="secondary" onClick={() => { setQuery(""); setRiskSel([]); setServiceSel([]); setOwnerSel([]); }}>Clear filters</PxBtn> : undefined}
            />
          </PkCard>
        ) : view === "list" ? (
          <PkCard>
            {/* select-all + result count */}
            <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "var(--sp-related) var(--sp-card)", borderBottom: "1px solid var(--sx-hair)" }}>
              <SxCheckbox
                checked={allSelected}
                indeterminate={someSelected}
                onChange={() => (allSelected ? p.clearSelect() : p.selectMany(filteredIds))}
              />
              <span style={{ fontSize: 12.5, color: "var(--sx-text-2)" }}>Select all</span>
              <div style={{ flex: 1 }} />
              <span className="pk-stat-label" style={{ fontVariantNumeric: "tabular-nums" }}>
                {filtered.length} {filtered.length === 1 ? "file" : "files"}
              </span>
            </div>
            <ScrollFade maxHeight={mobile ? undefined : 600}>
              <div className="pk-rows">
                {filtered.map((f) => <FileRow key={f.id} f={f} mobile={mobile} />)}
              </div>
            </ScrollFade>
          </PkCard>
        ) : (
          <PipelineBoard files={filtered} mobile={mobile} />
        )}
      </PkSection>
    </div>
  );
}

// ── stat strip ────────────────────────────────────────────────────────────────
function StatStrip({ items, mobile }: { items: { value: ReactNode; label: string }[]; mobile: boolean }) {
  return (
    <PkCard pad style={{ marginTop: 14 }}>
      <div style={{ display: "grid", gridTemplateColumns: mobile ? "1fr 1fr" : `repeat(${items.length}, 1fr)`, gap: mobile ? 16 : 0 }}>
        {items.map((it, i) => (
          <div key={it.label} style={{ paddingLeft: !mobile && i > 0 ? 18 : 0, borderLeft: !mobile && i > 0 ? "1px solid var(--sx-hair)" : undefined }}>
            <div className="pk-stat-num" style={{ fontSize: 22, fontVariantNumeric: "tabular-nums" }}>{it.value}</div>
            <div className="pk-stat-label" style={{ marginTop: 3 }}>{it.label}</div>
          </div>
        ))}
      </div>
    </PkCard>
  );
}

// ── list row ────────────────────────────────────────────────────────────────
function FileRow({ f, mobile }: { f: PropertyFile; mobile: boolean }) {
  const p = usePreview();
  const selected = p.selected.includes(f.id);
  const pill = filePill(f);

  // status-specific detail line under the address.
  let detail: { text: string; tone: Tone };
  if (f.status === "completed") {
    detail = { text: `Sold for ${fmtGBP(f.soldForPence ?? f.pricePence)} · completed ${fmtDate(f.completionDate)}`, tone: "ok" };
  } else if (f.status === "withdrawn") {
    detail = { text: `${f.withdrawnReason ?? "Withdrawn"} · ${fmtDate(f.withdrawnAt)}`, tone: "neutral" };
  } else {
    detail = { text: f.health.nextStep.text, tone: f.health.nextStep.tone };
  }

  // right-hand date summary.
  const dateLine =
    f.status === "completed" ? `Exchanged ${fmtDate(f.exchangedAt)}`
    : f.status === "withdrawn" ? "—"
    : f.expectedExchange ? `Exch. ${fmtDate(f.expectedExchange)}` : "Exchange TBC";

  return (
    <div className="pk-row" data-interactive="true" data-selected={selected || undefined} onClick={() => p.navigate("file", f.id)} style={mobile ? { alignItems: "flex-start", flexWrap: "wrap" } : undefined}>
      <span onClick={(e) => e.stopPropagation()} style={{ display: "inline-flex" }}>
        <SxCheckbox checked={selected} onChange={() => p.toggleSelect(f.id)} />
      </span>
      <PkThumb hue={f.photoHue} size={mobile ? 40 : 44} />

      <div style={{ flex: mobile ? "1 1 150px" : "2 1 0", minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="pk-addr">{f.line1}</span>
          {f.serviceType === "outsourced" && <PkPill tone="info">Outsourced</PkPill>}
        </div>
        <div className="pk-metaline">
          <span>{f.town} {f.postcode}</span>
          <span className="sep" />
          <span>{f.ref}</span>
        </div>
        <div style={{ fontSize: 12.5, marginTop: 3, color: toneColour(detail.tone), fontWeight: detail.tone === "risk" || detail.tone === "warn" ? 520 : 440, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: mobile ? "normal" : "nowrap" }}>
          {detail.text}
        </div>
      </div>

      {!mobile && (
        <div style={{ flex: "1 1 0", minWidth: 150, maxWidth: 220 }}>
          <PkJourney progress={f.progress} />
          <div className="pk-metaline" style={{ marginTop: 6, fontSize: 11.5, justifyContent: "space-between" }}>
            <span>{STAGE_LABELS[f.stage]}</span>
            <span style={{ fontVariantNumeric: "tabular-nums", color: "var(--sx-meta)" }}>{dateLine}</span>
          </div>
        </div>
      )}

      <PkPill tone={pill.tone}>{pill.label}</PkPill>

      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <PkAvatar id={f.assignedTo} />
        {f.progressor && <PkAvatar id={f.progressor} />}
      </div>

      {mobile && (
        <div style={{ flexBasis: "100%", marginTop: 6 }}>
          <PkJourney progress={f.progress} />
          <div className="pk-metaline" style={{ marginTop: 5, fontSize: 11.5, justifyContent: "space-between" }}>
            <span>{STAGE_LABELS[f.stage]}</span>
            <span style={{ fontVariantNumeric: "tabular-nums", color: "var(--sx-meta)" }}>{dateLine}</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ── pipeline board ──────────────────────────────────────────────────────────
function PipelineBoard({ files, mobile }: { files: PropertyFile[]; mobile: boolean }) {
  const stages = STAGE_ORDER.filter((s) => s !== "completion");
  return (
    <PkCard pad>
      <div style={{ display: "flex", gap: 12, overflowX: "auto", paddingBottom: 4 }}>
        {stages.map((stage) => {
          const col = files.filter((f) => f.stage === stage);
          return (
            <div key={stage} style={{ flex: `0 0 ${mobile ? 220 : 240}px`, minWidth: mobile ? 220 : 240 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "2px 2px 10px" }}>
                <span style={{ fontSize: 12.5, fontWeight: 560, color: "var(--sx-text)" }}>{STAGE_LABELS[stage]}</span>
                <span className="pk-pill" data-tone="neutral" style={{ fontVariantNumeric: "tabular-nums" }}>{col.length}</span>
              </div>
              <ScrollFade maxHeight={520}>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingRight: 2 }}>
                  {col.length === 0 ? (
                    <div style={{ fontSize: 12, color: "var(--sx-text-3)", padding: "10px 2px" }}>Nothing here</div>
                  ) : col.map((f) => <PipelineCard key={f.id} f={f} />)}
                </div>
              </ScrollFade>
            </div>
          );
        })}
      </div>
    </PkCard>
  );
}

function PipelineCard({ f }: { f: PropertyFile }) {
  const p = usePreview();
  const pill = filePill(f);
  return (
    <button
      onClick={() => p.navigate("file", f.id)}
      style={{ all: "unset", cursor: "pointer", display: "block", padding: 11, borderRadius: 12, border: "1px solid var(--sx-hair)", background: "var(--sx-sunken)" } as CSSProperties}
    >
      <div style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
        <PkThumb hue={f.photoHue} size={32} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="pk-addr" style={{ fontSize: 13 }}>{f.line1}</div>
          <div className="pk-metaline" style={{ fontSize: 11.5 }}>{f.town} {f.postcode}</div>
        </div>
      </div>
      <div style={{ margin: "9px 0 7px" }}><PkJourney progress={f.progress} /></div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <PkPill tone={pill.tone}>{pill.label}</PkPill>
        <span style={{ fontSize: 12, fontVariantNumeric: "tabular-nums", color: "var(--sx-text-2)" }}>{fmtGBPk(f.feePence)}</span>
      </div>
    </button>
  );
}
