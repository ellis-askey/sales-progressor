"use client";

// compliance.tsx — the genuine compliance mechanism. <Compliant> wraps a component,
// checks its rendered DOM against the ENFORCED rules of AGREED disciplines after it
// settles, and shows a DISCREET warning only when there is a real violation.
// Compliant components show nothing. Clicking the warning identifies the rule, the
// expected vs actual value, the origin, and whether it's a permitted exception.
// It never invents results: rules that can't be auto-verified are reviewed by eye
// (see MANUAL_RULES / <ComplianceLegend>). This is the seed of in-app Design Mode.

import { useEffect, useRef, useState } from "react";
import { Warning } from "@phosphor-icons/react";
import { checkCompliance, ENFORCED_RULES, MANUAL_RULES, FOUNDATIONAL_IDS, isAgreed, type Violation } from "./standards";

export function Compliant({ children, sig }: { children: React.ReactNode; sig?: string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [violations, setViolations] = useState<Violation[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const run = () => { if (ref.current) setViolations(checkCompliance(ref.current)); };
    // run after paint, then again to catch late-hydrating (glass) components.
    // re-runs when `sig` (e.g. the theme) changes, since contrast is theme-aware.
    const r = requestAnimationFrame(run);
    const t = setTimeout(run, 650);
    return () => { cancelAnimationFrame(r); clearTimeout(t); };
  }, [sig]);

  return (
    <div className="cmp-wrap" ref={ref}>
      {children}
      {violations.length > 0 && (
        <>
          <button className="cmp-flag" aria-label={`${violations.length} deviation(s) from the agreed standards`} onClick={() => setOpen((o) => !o)}>
            <Warning size={12} weight="fill" />
          </button>
          {open && (
            <div className="cmp-pop" role="dialog">
              <div className="cmp-pop-h">{violations.length} deviation{violations.length > 1 ? "s" : ""} from the agreed standards</div>
              {violations.map((v, i) => (
                <div className="cmp-v" key={i}>
                  <div className="cmp-v-rule">{v.rule} <span className="cmp-v-disc">{v.discipline}</span></div>
                  <div className="cmp-v-row"><span>Expected</span><b>{v.expected}</b></div>
                  <div className="cmp-v-row"><span>Actual</span><b className="cmp-bad">{v.actual}</b></div>
                  <div className="cmp-v-row"><span>Origin</span><code>{v.origin}</code></div>
                  {v.exception && <div className="cmp-v-exc">Possible exception — {v.exception}</div>}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// A small honest legend: what is auto-enforced vs reviewed by eye. Shown once at the
// top of the library so "no warning" is understood as "no detected deviation", not
// "fully certified".
export function ComplianceLegend() {
  const [open, setOpen] = useState(false);
  const enforced = ENFORCED_RULES.filter((r) => isAgreed(r.discipline));
  // Scan-based checks live in checkCompliance (not ENFORCED_RULES) because they
  // measure the element, not a computed style. Surface them honestly here.
  const scans = [
    ...(isAgreed("iconography") ? [{ discipline: "iconography", label: "Icon-only control has an accessible name", expected: "aria-label / title / sr-only text" }] : []),
    ...(isAgreed("interaction") ? [{ discipline: "interaction", label: "Icon-only control target size", expected: "≥ 24×24px (WCAG 2.2)" }] : []),
  ];
  const autoCount = enforced.length + scans.length;
  const foundational = FOUNDATIONAL_IDS.filter((id) => isAgreed(id)).length;
  return (
    <div className="cmp-legend">
      <button className="cmp-legend-b" onClick={() => setOpen((o) => !o)}>
        Compliance: {foundational} foundational disciplines · {autoCount} rule{autoCount !== 1 ? "s" : ""} auto-checked {open ? "▲" : "▼"}
      </button>
      {open && (
        <div className="cmp-legend-body">
          <div className="cmp-legend-s">Auto-enforced now (agreed disciplines)</div>
          <ul>{[...enforced, ...scans].map((r, i) => <li key={i}><b>{r.label}</b> — {r.expected} <span className="cmp-v-disc">{r.discipline}</span></li>)}</ul>
          <div className="cmp-legend-s">Reviewed by eye (not auto-verified — never shown as compliant)</div>
          <ul>{MANUAL_RULES.map((r, i) => <li key={i}><b>{r.rule}</b> — {r.why} <span className="cmp-v-disc">{r.discipline}</span></li>)}</ul>
          <p className="cmp-legend-note">A component with no warning has no <i>detected</i> deviation against the auto-enforced rules. Rules of disciplines still under review are not enforced.</p>
        </div>
      )}
    </div>
  );
}
