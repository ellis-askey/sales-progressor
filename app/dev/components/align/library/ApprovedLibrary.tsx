"use client";

// ApprovedLibrary — the definitive visual library of the agreed components, at the
// bottom of the alignment page. It is the visual embodiment of the agreed standards,
// NOT an approval exercise: no cards, badges, filenames, notes, comparisons or
// controls — only a grouping title and the real, fully-interactive components.
//
// Every component is rendered from its REAL implementation (studio .sx primitives,
// the authentic glass controls, and the real /components primitives pulled in per
// your refinements) and GOVERNED by the agreed standards: the agreed typography
// tokens are applied here from the single source (standards.ts), so the rules, the
// specs and these components never duplicate a value. As each further discipline is
// agreed, applyAgreedTokens() carries its rules into this library automatically.
//
// A discreet compliance warning appears on any component that deviates from an
// enforced rule of an agreed discipline (see compliance.tsx).

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { SPECIMENS } from "../../../futureglass/approve/ApproveWorkspace";
import { FG_ITEMS } from "../../../futureglass/approve/manifest";
import { GlassStyles } from "../../../futureglass/liquid-glass";
import { StudioCtx } from "../../../futureglass/studio/primitives";
import { useMotionLevel } from "../../../futureglass/studio/motion";
import { EnquiriesSpecimen } from "@/app/dev/enquiries-fg/EnquiriesSpecimen";
import { UpdatesSpecimen } from "./UpdatesSpecimen";
import { TodoSpecimen } from "@/app/dev/todo-next/TodoSpecimen";
import { RemindersFgSpecimen } from "@/app/dev/reminders-fg/RemindersFgSpecimen";
import { COMPONENT_REGISTRY, recordFor } from "../acceptance-registry";
import { ACTIONED } from "./ActionedSpecimens";
import { applyAgreedTokens } from "../standards";
import { Compliant, ComplianceLegend } from "../compliance";
import { FAMILY } from "../surfaces/manifest";
import { Specimen as SurfaceSpecimen, PropContent as SurfacePropContent } from "../surfaces/shared";
import { OperationalWorkspace } from "../hub/OperationalWorkspace";
import { PositiveEmpty } from "../hub/states";
import { CalendarDateTile } from "../hub/CalendarDateTile";
import { makeSimCallbacks, REMINDERS, ATTENTION_EXTRA, SURVEYS, ENQUIRIES, DIARY } from "../hub/fixtures";
import { WEATHER_BY_ID } from "../hub/weather-fixtures";

// Functional grouping — by purpose, not by the review taxonomy. Order within a
// group is deliberate. Variants you asked to keep (both checkboxes) live inside
// their component, not as separate entries.
const GROUPS: { title: string; ids: string[] }[] = [
  { title: "Buttons & actions", ids: ["buttons", "quiet-action"] },
  { title: "Inputs & fields", ids: ["inputs", "comp-form", "future-glass-search", "date-field", "future-glass-field-states"] },
  { title: "Selection controls", ids: ["selection", "selectable-list"] },
  { title: "Status & progress", ids: ["status-pills", "progress", "auto-chase-countdown", "timeline-icon"] },
  { title: "Navigation & menus", ids: ["navigation", "menus-tooltips", "anchored-popover", "contact-info-popover", "snooze-menu"] },
  { title: "Feedback", ids: ["feedback", "loading", "empty-error", "compact-empty"] },
  { title: "Surfaces & data", ids: ["cards-rows", "accordions", "tables", "drawers", "property-thumb", "contact-avatars", "avatar-identity", "reminder-context"] },
  { title: "Composition", ids: ["comp-heading", "comp-property-card", "comp-feed", "comp-stats", "comp-list-toolbar"] },
  { title: "Specialist controls", ids: ["specialist"] },
];

const SPEC_BY_ID: Record<string, string | undefined> = Object.fromEntries(FG_ITEMS.map((i) => [i.id, i.specimen]));
function rendererFor(id: string) {
  return ACTIONED[id] ?? (SPEC_BY_ID[id] ? SPECIMENS[SPEC_BY_ID[id]!] : undefined);
}

export function ApprovedLibrary() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [reduceMotion, setReduceMotion] = useState(false);
  const ml = useMotionLevel(reduceMotion);
  // Hub workspace rendered from its real implementation on isolated fixtures + simulated
  // callbacks — the exact components the real /agent/hub consumes (only data/callbacks differ).
  const hubCb = useMemo(() => makeSimCallbacks({ mode: "succeed" }), []);

  // Agreed-discipline tokens from the single source (typography + colour + spacing).
  // Both the --agent-* and --sx-* systems get them; colour is theme-aware.
  const agreed = useMemo<CSSProperties>(() => applyAgreedTokens(theme === "dark" ? "dark" : "sunset") as CSSProperties, [theme]);

  useEffect(() => {
    const el = document.documentElement;
    const prevT = el.getAttribute("data-theme"); const prevN = el.getAttribute("data-night");
    el.setAttribute("data-theme", theme === "dark" ? "dark" : "sunset");
    if (theme === "dark") el.setAttribute("data-night", "true"); else el.removeAttribute("data-night");
    return () => {
      if (prevT) el.setAttribute("data-theme", prevT); else el.setAttribute("data-theme", "sunset");
      if (prevN) el.setAttribute("data-night", prevN); else el.removeAttribute("data-night");
    };
  }, [theme]);

  return (
    <div className="lib">
      <div className="lib-head">
        <div className="da-eyebrow">Component library</div>
        <h2 className="lib-title">The agreed components</h2>
        <p className="lib-sub">
          Every agreed component, from its real implementation, governed by the standards above — the agreed typography already
          applies here from one shared source. Fully interactive. As each further discipline is agreed, its rules apply to the whole
          library automatically.
        </p>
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
        <div className="sx fga lib-card" data-theme={theme} data-accent="coral" data-density="balanced" data-glass="full" data-motion={ml} style={agreed}>
          <StudioCtx.Provider value={{ motion: ml, forced: null }}>
            {GROUPS.map((g) => (
              <div key={g.title} className="lib-group">
                <div className="lib-cat">{g.title}</div>
                <div className="lib-row">
                  {g.ids.map((id) => {
                    const R = rendererFor(id);
                    return R ? <Compliant key={id} sig={theme}><R /></Compliant> : null;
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
            {/* Hub operational workspace — the exact reusable composition the real Hub consumes */}
            <div className="lib-group">
              <div className="lib-cat">Hub · operational workspace</div>
              <Compliant sig={theme}>
                <div className="lib-hub">
                  <OperationalWorkspace
                    attention={[...REMINDERS, ...ATTENTION_EXTRA]}
                    surveys={SURVEYS}
                    enquiries={ENQUIRIES}
                    diary={DIARY}
                    cb={hubCb}
                    weather={WEATHER_BY_ID.clear}
                    dateISO="2026-12-07T09:00:00Z"
                  />
                </div>
              </Compliant>
            </div>
            <section className="lib-group" id="enquiries-compositions" aria-labelledby="enquiries-compositions-title">
              <h2 className="lib-cat" id="enquiries-compositions-title">Enquiries compositions</h2>
              <CompositionDependencies page="fg-enquiries" />
              <EnquiriesSpecimen embedded theme={theme} />
            </section>
            <section className="lib-group" id="reminders-compositions" aria-labelledby="reminders-compositions-title">
              <h2 className="lib-cat" id="reminders-compositions-title">Reminders compositions</h2>
              <CompositionDependencies page="fg-reminders" />
              <RemindersFgSpecimen embedded theme={theme} />
            </section>
            <section aria-label="To-Do compositions" className="lib-section">
              <h2>To-Do compositions</h2>
              <p>Visual direction approved on 9 December 2026. Use the fixture and width controls to inspect the actual workspace. Functional and accessibility acceptance remain open.</p>
              <CompositionDependencies page="fg-todo" />
              <TodoSpecimen />
            </section>
            <section aria-label="Updates compositions" className="lib-section">
              <h2>Updates compositions</h2>
              <p>Visual direction approved on 9 December 2026. Use the scenario and width controls to review the actual Updates workspace. Functional, accessibility and release acceptance remain open.</p>
              <CompositionDependencies page="fg-updates" />
              <UpdatesSpecimen reducedMotion={ml === "reduced"} />
            </section>
          </StudioCtx.Provider>
        </div>
      </div>
    </div>
  );
}

function CompositionDependencies({ page }: { page: "fg-enquiries" | "fg-reminders" | "fg-todo" | "fg-updates" }) {
  const seen = new Set<string>();
  function visit(id: string) {
    if (seen.has(id)) return;
    seen.add(id);
    recordFor(id)?.deps.forEach(visit);
  }
  recordFor(page)?.deps.forEach(visit);
  const dependencies = COMPONENT_REGISTRY.filter(record => seen.has(record.id));
  return (
    <details className="lib-composition-deps">
      <summary>Component audit ({dependencies.length})</summary>
      <ul>{dependencies.map(record => <li key={record.id}>
        <a href={`/dev/components/align/acceptance#component-${record.id}`}>{record.name}</a>
      </li>)}</ul>
    </details>
  );
}

function Seg({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <div className="da-seg" role="group">
      {options.map(([v, l]) => <button key={v} type="button" data-on={value === v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}
