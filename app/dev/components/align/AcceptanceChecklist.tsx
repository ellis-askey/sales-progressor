"use client";

// AcceptanceChecklist — the full authoritative checklist + the current baseline.
// The checklist is grouped and each requirement shows how it's enforced (auto /
// mixed / manual) and the authoritative rules it references (resolved live from
// standards.ts, so it reflects rule changes). The baseline shows each tracked
// component: its lifecycle, per-group result + evidence + honest notes, canonical
// dependencies and any accepted exceptions. Read-only; nothing is fabricated.

import { useEffect, useState } from "react";
import Link from "next/link";
import { DISCIPLINES, ENFORCED_RULES, type Theme } from "./standards";
import { ACCEPTANCE_CHECKLIST, GROUPS, GROUP_LABEL, LIFECYCLE, RESULT_LABEL, EVIDENCE_LABEL, lifecycleLabel, autoEnforceableCount, ACCEPTANCE_CHECKLIST as ALL, ACCEPTANCE_VERSION, type Requirement, type Enforcement } from "./acceptance";
import { COMPONENT_REGISTRY, groupResult } from "./acceptance-registry";

const ENFORCE_LABEL: Record<Enforcement, string> = { auto: "Auto", mixed: "Mixed", manual: "Manual" };

function resolveRef(ref: string): { text: string; href?: string } {
  if (ref.startsWith("discipline:")) {
    const id = ref.slice(11); const d = DISCIPLINES.find((x) => x.id === id);
    return { text: d?.name ?? id, href: d?.href };
  }
  if (ref.startsWith("rule:")) {
    const id = ref.slice(5); const r = ENFORCED_RULES.find((x) => x.id === id);
    return { text: r?.label ?? (id === "icon-a11y" ? "Icon accessible name" : id === "target-size" ? "Target size (WCAG 2.2)" : id) };
  }
  if (ref.startsWith("manual:")) return { text: ref.slice(7) };
  if (ref === "registry") return { text: "Dependency register" };
  return { text: ref };
}

export function AcceptanceChecklist() {
  const [theme, setTheme] = useState<Theme>("sunset");
  useEffect(() => {
    const el = document.documentElement; const p = el.getAttribute("data-theme");
    el.setAttribute("data-theme", theme);
    return () => { if (p) el.setAttribute("data-theme", p); else el.removeAttribute("data-theme"); };
  }, [theme]);

  return (
    <div className="agent-shell-root">
      <div className="da">
        <div className="da-top">
          <div className="da-eyebrow">Design Alignment · Component acceptance standard</div>
          <h1 className="da-title">The acceptance checklist</h1>
          <p className="da-sub">The single authoritative definition of done. Each component consumes the applicable requirements by its real capabilities + dependencies. Requirements reference the authoritative rules rather than copying their values, so a rule change propagates here. {autoEnforceableCount()} of {ALL.length} requirements are auto-enforceable today; the rest are manual or assistive-technology checks.</p>
          <div className="da-ver">Version {ACCEPTANCE_VERSION} · <Link href="/dev/components/align" className="da-accept-link">back to Design Alignment</Link></div>
        </div>

        <div className="da-controls">
          <span className="da-lbl">Theme</span>
          <div className="da-seg">{([["sunset", "Light"], ["dark", "Dark"]] as [Theme, string][]).map(([v, l]) => <button key={v} data-on={theme === v} onClick={() => setTheme(v)}>{l}</button>)}</div>
        </div>

        {/* Lifecycle legend */}
        <section className="da-section">
          <div className="da-section-h"><div><div className="da-section-name">Lifecycle</div><p className="da-section-blurb">Distinct stages — never conflated. A component may be visually approved while still needing technical work; it is not signed off until every applicable requirement is verified.</p></div></div>
          <div className="da-body da-accept-stages">
            {LIFECYCLE.map((l, i) => <div className="acc-stage-row" key={l.id}><span className="da-accept-stage-n">{i + 1}</span><div><div className="acc-stage-name">{l.label}</div><div className="acc-stage-desc">{l.desc}</div></div></div>)}
          </div>
        </section>

        {/* The checklist, grouped */}
        {GROUPS.map((g) => {
          const reqs = ACCEPTANCE_CHECKLIST.filter((r) => r.group === g);
          return (
            <section className="da-section" key={g}>
              <div className="da-section-h"><div><div className="da-section-name">{GROUP_LABEL[g]}</div><p className="da-section-blurb">{reqs.length} requirements</p></div></div>
              <div className="da-body">
                {reqs.map((r: Requirement) => (
                  <div className="acc-req" key={r.id}>
                    <span className={`acc-enf acc-enf-${r.enforcement}`}>{ENFORCE_LABEL[r.enforcement]}</span>
                    <div className="acc-req-main">
                      <div className="acc-req-title">{r.title}</div>
                      <div className="acc-req-refs">{r.refs.map((ref, i) => { const { text, href } = resolveRef(ref); return href ? <Link key={i} href={href} className="acc-ref">{text}</Link> : <span key={i} className="acc-ref">{text}</span>; })}</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}

        {/* The current baseline — honest, per component */}
        <section className="da-section">
          <div className="da-section-h"><div><div className="da-section-name">Current baseline</div><p className="da-section-blurb">Genuine status of each tracked component against the checklist. Unassessed dimensions read &ldquo;not verified&rdquo; — never silently passed. No component is signed off.</p></div></div>
          <div className="da-body">
            {COMPONENT_REGISTRY.map((c) => (
              <div className="acc-comp" key={c.id} id={`component-${c.id}`}>
                <div className="acc-comp-head">
                  <div><div className="acc-comp-name">{c.name}</div><code className="acc-comp-path">{c.canonicalPath}</code></div>
                  <span className="acc-comp-badges">
                    {c.readyForSignOff && c.lifecycle !== "signed_off" && <span className="acc-ready">Ready for final sign-off</span>}
                    <span className="acc-life" data-l={c.lifecycle}>{lifecycleLabel(c.lifecycle)}</span>
                  </span>
                </div>
                <div className="acc-comp-groups">
                  {GROUPS.map((g) => { const r = groupResult(c, g); return (
                    <span className={`acc-cell acc-r-${r.state}`} key={g} title={`${GROUP_LABEL[g]} — ${RESULT_LABEL[r.state]}${r.evidence.length ? " · " + r.evidence.map((e) => EVIDENCE_LABEL[e]).join(", ") : ""}${r.note ? "\n" + r.note : ""}`}>
                      <span className="acc-cell-g">{g}</span><span className="acc-cell-s">{RESULT_LABEL[r.state]}</span>
                    </span>
                  ); })}
                </div>
                {c.deps.length > 0 && <div className="acc-comp-deps"><span className="acc-deps-lbl">Canonical deps</span> {c.deps.join(" · ")}{!c.registered && <span className="acc-unreg"> · not registered as a standalone specimen</span>}</div>}
                {c.exceptions?.map((e, i) => <div className="acc-exc" key={i}><b>Accepted exception</b> ({e.scope}): {e.reason}</div>)}
                {c.note && <div className="acc-comp-note">{c.note}</div>}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
