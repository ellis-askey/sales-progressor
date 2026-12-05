"use client";

// Specimen — the complete typographic vocabulary. Every role is shown with a
// live sample (styled only by its .tl-* class, so it follows the active
// direction) and an unobtrusive mono annotation of the resolved family / size /
// weight / line-height / tracking.

import { SIZES, type Direction } from "./type-directions";

type Row = { role: string; cls: string; size: keyof typeof SIZES; weight: "body" | "medium" | "semi" | "display"; lh: number; track: "display" | "title" | "body" | "caps"; sample: React.ReactNode };

const famName = (font: string) =>
  font.includes("inter") ? "Inter" : font.includes("apple") || font.includes("SF Pro") ? "System (SF/Segoe)" : "Geist";

function Annot({ dir, size, weight, lh, track }: { dir: Direction; size: keyof typeof SIZES; weight: Row["weight"]; lh: number; track: Row["track"] }) {
  const px = (dir.base * SIZES[size]).toFixed(1);
  const w = weight === "body" ? dir.wBody : weight === "medium" ? dir.wMedium : weight === "semi" ? dir.wSemi : dir.wDisplay;
  const tr = track === "display" ? dir.trackDisplay : track === "title" ? dir.trackTitle : track === "caps" ? dir.trackCaps : dir.trackBody;
  return (
    <div className="tl-annot">{famName(dir.font)} · {px}px · {w} · {lh.toFixed(2)} · {tr >= 0 ? "+" : ""}{tr}em</div>
  );
}

const SECTIONS: { title: string; rows: Row[] }[] = [
  {
    title: "Headings",
    rows: [
      { role: "display", cls: "tl-display", size: "display", weight: "display", lh: 1.1, track: "display", sample: "Completions" },
      { role: "page-title", cls: "tl-page-title", size: "pageTitle", weight: "display", lh: 1.1, track: "title", sample: "Sales Hub" },
      { role: "page-subtitle", cls: "tl-page-sub", size: "pageSub", weight: "body", lh: 1.2, track: "body", sample: "Everything that needs you this week" },
      { role: "section-title", cls: "tl-section", size: "section", weight: "semi", lh: 1.2, track: "title", sample: "Needs your attention" },
      { role: "subsection", cls: "tl-subsection", size: "subsection", weight: "semi", lh: 1.2, track: "title", sample: "At exchange" },
      { role: "card-title", cls: "tl-card-title", size: "cardTitle", weight: "semi", lh: 1.2, track: "title", sample: "14 Maple Court" },
      { role: "card-title-sm", cls: "tl-card-title-sm", size: "cardTitleSm", weight: "semi", lh: 1.2, track: "title", sample: "Buyer's solicitor" },
      { role: "dialog-title", cls: "tl-dialog-title", size: "dialogTitle", weight: "semi", lh: 1.2, track: "title", sample: "Confirm completion" },
      { role: "panel-heading", cls: "tl-panel", size: "panel", weight: "semi", lh: 1.2, track: "body", sample: "Progress" },
    ],
  },
  {
    title: "Content",
    rows: [
      { role: "intro", cls: "tl-intro", size: "intro", weight: "body", lh: 1.6, track: "body", sample: "A clear view of every sale, from offer accepted through to completion." },
      { role: "body", cls: "tl-body", size: "body", weight: "body", lh: 1.5, track: "body", sample: "Contracts have exchanged and completion is set for Friday 12 December." },
      { role: "body-secondary", cls: "tl-secondary", size: "secondary", weight: "body", lh: 1.5, track: "body", sample: "Both solicitors have confirmed, and funds have been requested from the lender." },
      { role: "supporting", cls: "tl-support", size: "support", weight: "body", lh: 1.5, track: "body", sample: "Freeholder's management pack still outstanding." },
      { role: "compact", cls: "tl-compact", size: "compact", weight: "body", lh: 1.5, track: "body", sample: "3 enquiries awaiting a reply" },
      { role: "emphasis / link", cls: "tl-body", size: "body", weight: "body", lh: 1.5, track: "body", sample: (<>Review the <span className="tl-emphasis">draft contract</span>, then <span className="tl-link">open the file</span>.</>) },
    ],
  },
  {
    title: "Interface",
    rows: [
      { role: "nav / active", cls: "tl-nav", size: "label", weight: "medium", lh: 1.2, track: "body", sample: (<><span className="tl-nav-active">Hub</span> &nbsp; <span className="tl-nav">Reminders</span> &nbsp; <span className="tl-nav">Chains</span></>) },
      { role: "breadcrumb", cls: "tl-breadcrumb", size: "secondary", weight: "body", lh: 1.2, track: "body", sample: (<>All Files <span style={{ color: "var(--tl-fg3)" }}>›</span> 14 Maple Court</>) },
      { role: "action", cls: "tl-action", size: "label", weight: "semi", lh: 1.2, track: "body", sample: (<><span className="tl-action" style={{ color: "var(--tl-accent)" }}>Send update</span> &nbsp; <span className="tl-action-2">Log note</span></>) },
      { role: "input label / value", cls: "tl-input-label", size: "label", weight: "medium", lh: 1.2, track: "body", sample: (<><span className="tl-input-label">Completion date</span> &nbsp; <span className="tl-input-value">12 Dec 2026</span> &nbsp; <span className="tl-placeholder">dd/mm/yyyy</span></>) },
      { role: "helper / validation", cls: "tl-helper", size: "helper", weight: "body", lh: 1.5, track: "body", sample: (<><span className="tl-helper">We&rsquo;ll notify both parties.</span> &nbsp; <span className="tl-validation">Enter a valid date.</span></>) },
      { role: "table header / cell", cls: "tl-th", size: "caption", weight: "medium", lh: 1.2, track: "caps", sample: (<><span className="tl-th">PROPERTY</span> &nbsp; <span className="tl-td">8 Harbour View</span></>) },
      { role: "eyebrow / status", cls: "tl-eyebrow", size: "eyebrow", weight: "semi", lh: 1.2, track: "caps", sample: (<><span className="tl-eyebrow">Exchange this week</span> &nbsp; <span className="tl-status" style={{ color: "#12855a" }}>On track</span></>) },
      { role: "caption / metadata / timestamp", cls: "tl-caption", size: "caption", weight: "body", lh: 1.4, track: "body", sample: (<><span className="tl-caption">Optional</span> &nbsp; <span className="tl-meta">Ref SP-10428</span> &nbsp; <span className="tl-timestamp">Updated 2h ago</span></>) },
      { role: "tooltip / notification", cls: "tl-tooltip", size: "caption", weight: "medium", lh: 1.4, track: "body", sample: (<><span className="tl-tooltip">Copy link</span> &nbsp; <span className="tl-notification">Oakfield Legal replied on 14 Maple Court.</span></>) },
    ],
  },
  {
    title: "Numerals",
    rows: [
      { role: "numeric-display", cls: "tl-num-display", size: "numDisplay", weight: "display", lh: 1, track: "display", sample: "£485,000" },
      { role: "numeric-compact", cls: "tl-num-compact", size: "numCompact", weight: "semi", lh: 1, track: "title", sample: "28 days" },
      { role: "currency / percent / count", cls: "tl-body", size: "body", weight: "body", lh: 1.5, track: "body", sample: (<span className="tl-num">£1,240,500 &nbsp; 68% &nbsp; 12 of 20 &nbsp; +£24k</span>) },
      { role: "date / duration / price", cls: "tl-body", size: "body", weight: "body", lh: 1.5, track: "body", sample: (<span className="tl-num">12 Dec 2026 &nbsp; 46 days &nbsp; <span className="tl-price" style={{ fontSize: "inherit" }}>£485,000</span></span>) },
    ],
  },
];

export function Specimen({ dir }: { dir: Direction }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
      {SECTIONS.map((s) => (
        <div key={s.title}>
          <div className="tl-rolelabel" style={{ marginBottom: 8 }}>{s.title}</div>
          <div className="tl-spec">
            {s.rows.map((r) => (
              <div key={r.role} className="tl-spec-row">
                <div className={r.cls}>{r.sample}</div>
                <div style={{ paddingTop: 2 }}>
                  <div className="tl-rolelabel" style={{ marginBottom: 2 }}>{r.role}</div>
                  <Annot dir={dir} size={r.size} weight={r.weight} lh={r.lh} track={r.track} />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
