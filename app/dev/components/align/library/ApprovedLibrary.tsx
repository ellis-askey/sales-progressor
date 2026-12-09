"use client";

// Canonical controls and application compositions have separate review layers.

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { SPECIMENS } from "../../../futureglass/approve/ApproveWorkspace";
import { FG_ITEMS } from "../../../futureglass/approve/manifest";
import { GlassStyles } from "../../../futureglass/liquid-glass";
import { StudioCtx } from "../../../futureglass/studio/primitives";
import { useMotionLevel } from "../../../futureglass/studio/motion";
import { MotionConfig } from "motion/react";
import { CompositionLibrary } from "./CompositionLibrary";
import { ACTIONED } from "./ActionedSpecimens";
import { applyAgreedTokens } from "../standards";
import { Compliant, ComplianceLegend } from "../compliance";
import { FAMILY } from "../surfaces/manifest";
import { Specimen as SurfaceSpecimen, PropContent as SurfacePropContent } from "../surfaces/shared";
import { PositiveEmpty } from "../hub/states";
import { CalendarDateTile } from "../hub/CalendarDateTile";

// Functional grouping — by purpose, not by the review taxonomy. Order within a
// group is deliberate. Variants you asked to keep (both checkboxes) live inside
// their component, not as separate entries.
const GROUPS: { title: string; ids: string[] }[] = [
  { title: "Buttons & text actions", ids: ["buttons", "quiet-action", "future-glass-secondary-icon"] },
  { title: "Inputs & fields", ids: ["future-glass-field-states", "comp-form", "date-field"] },
  { title: "Selection controls", ids: ["selection", "selectable-list"] },
  { title: "Menus & popovers", ids: ["menus-tooltips", "anchored-popover", "snooze-menu"] },
  { title: "Drawers & overlays", ids: ["drawers"] },
  { title: "Avatars & identity", ids: ["contact-avatars", "avatar-identity", "contact-info-popover"] },
  { title: "Property identity", ids: ["property-thumb"] },
  { title: "Surfaces & rows", ids: ["cards-rows", "accordions", "activity-event-content", "reminder-context"] },
  { title: "Status & progress", ids: ["status-pills", "progress", "auto-chase-countdown", "timeline-icon"] },
  { title: "Tags & filters", ids: ["pill", "filter-rail"] },
  { title: "Tables & data", ids: ["tables"] },
  { title: "Loading & empty states", ids: ["loading", "empty-error", "compact-empty"] },
  { title: "Feedback & motion", ids: ["feedback", "specialist"] },
  { title: "Navigation", ids: ["navigation"] },
];

const ENTRY_LABELS: Record<string, string> = {
  "comp-form": "Floating-label fields",
  "future-glass-field-states": "Future Glass field states",
  selection: "Segmented, switch, radio and checkbox variants",
  accordions: "Glass accordion",
  "activity-event-content": "Actor-led activity row",
  pill: "Semantic and neutral pills",
  "filter-rail": "Facet filters",
};

const SPEC_BY_ID: Record<string, string | undefined> = Object.fromEntries(FG_ITEMS.map((i) => [i.id, i.specimen]));
function rendererFor(id: string) {
  return ACTIONED[id] ?? (SPEC_BY_ID[id] ? SPECIMENS[SPEC_BY_ID[id]!] : undefined);
}

export function ApprovedLibrary() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [reduceMotion, setReduceMotion] = useState(false);
  const ml = useMotionLevel(reduceMotion);
  // Agreed-discipline tokens from the single source (typography + colour + spacing).
  // Both the --agent-* and --sx-* systems get them; colour is theme-aware.
  const agreed = useMemo<CSSProperties>(() => applyAgreedTokens(theme === "dark" ? "dark" : "sunset") as CSSProperties, [theme]);

  useEffect(() => {
    const el = document.documentElement;
    const prevT = el.getAttribute("data-theme"); const prevN = el.getAttribute("data-night"); const prevMotion = el.getAttribute("data-rm");
    el.setAttribute("data-theme", theme === "dark" ? "dark" : "sunset");
    if (theme === "dark") el.setAttribute("data-night", "true"); else el.removeAttribute("data-night");
    if (ml === "reduced") el.setAttribute("data-rm", "1"); else el.removeAttribute("data-rm");
    return () => {
      if (prevMotion === null) el.removeAttribute("data-rm"); else el.setAttribute("data-rm", prevMotion);
      if (prevT) el.setAttribute("data-theme", prevT); else el.setAttribute("data-theme", "sunset");
      if (prevN) el.setAttribute("data-night", prevN); else el.removeAttribute("data-night");
    };
  }, [theme, ml]);

  return (
    <div className="lib" id="align-components">
      <div className="lib-head">
        <div className="da-eyebrow">Component library</div>
        <h2 className="lib-title">Canonical components</h2>
        <nav aria-label="Alignment library sections" className="lib-composition-links">
          <a href="#align-components">Canonical components</a>
          <a href="#align-compositions">Application compositions</a>
          <a href="/dev/components/align/acceptance">Component Acceptance Standard</a>
        </nav>
      </div>

      <div className="lib-controls">
        <span className="lib-ctl-lbl">Theme</span>
        <Seg value={theme} onChange={(v) => setTheme(v as "light" | "dark")} options={[["light", "Light"], ["dark", "Dark"]]} />
        <span className="lib-ctl-lbl">Motion</span>
        <Seg value={reduceMotion ? "r" : "f"} onChange={(v) => setReduceMotion(v === "r")} options={[["f", "Full"], ["r", "Reduced"]]} />
        <ComplianceLegend />
      </div>

      <div className="lib-stage" data-theme={theme}>
        <GlassStyles />
        <div className="sx fga lib-card" data-appearance="futureglass" data-theme={theme} style={agreed} data-accent="coral" data-density="balanced" data-glass="full" data-motion={ml}>
          <MotionConfig reducedMotion={ml === "reduced" ? "always" : "user"}>
          <StudioCtx.Provider value={{ motion: ml, forced: null }}>
            {GROUPS.map((g) => (
              <div key={g.title} className="lib-group">
                <div className="lib-cat">{g.title}</div>
                <div className="lib-row">
                  {g.ids.map((id) => {
                    const R = rendererFor(id);
                    const label = ENTRY_LABELS[id] ?? FG_ITEMS.find(item => item.id === id)?.name ?? id.replaceAll("-", " ");
                    return <section key={id} className="lib-specimen" data-specimen={id} aria-label={label}>
                      <h4>{label}</h4>
                      {R ? <Compliant sig={theme + ml}><R /></Compliant> : <span>Preview unavailable</span>}
                    </section>;
                  })}
                </div>
              </div>
            ))}
            {/* Surfaces — the agreed surface family, from their real materials */}
            <div className="lib-group">
              <div className="lib-cat">Surfaces</div>
              <div className="lib-row">
                {FAMILY.map((m) => (
                  <Compliant key={m.id} sig={theme}>
                    <div style={{ width: 240 }}>
                      <SurfaceSpecimen m={m} theme={theme === "dark" ? "dark" : "sunset"}><SurfacePropContent /></SurfaceSpecimen>
                      <div className="lib-surf-label">{m.name}</div>
                    </div>
                  </Compliant>
                ))}
              </div>
            </div>
            {/* Positive empty — the new canonical state variant developed in this exercise */}
            <div className="lib-group">
              <div className="lib-cat">Positive empty state</div>
              <div className="lib-row">
                <Compliant sig={theme}>
                  <div className="fg-surface" style={{ width: 320, borderRadius: 16, padding: 8 }}>
                    <PositiveEmpty heading="You&rsquo;re all caught up" text="Nothing needs your attention right now." />
                  </div>
                </Compliant>
              </div>
            </div>
            {/* Calendar date tile — reusable, canonical (folded-corner leaf) */}
            <div className="lib-group">
              <div className="lib-cat">Calendar date tile</div>
              <div className="lib-row">
                <Compliant sig={theme}><CalendarDateTile dateISO="2026-12-08T09:00:00Z" size="md" /></Compliant>
                <Compliant sig={theme}><CalendarDateTile dateISO="2026-12-08T09:00:00Z" size="lg" /></Compliant>
              </div>
            </div>
            <CompositionLibrary />
          </StudioCtx.Provider>
          </MotionConfig>
        </div>
      </div>
    </div>
  );
}

function Seg({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <div className="da-seg" role="group">
      {options.map(([v, l]) => <button key={v} type="button" data-on={value === v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}
