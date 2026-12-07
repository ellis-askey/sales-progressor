"use client";

// Design Alignment landing. Two parts: the design STANDARDS (the eight disciplines,
// each agreed / under review / not yet started) at the top, and the component
// LIBRARY (passed as children) below. Agreed disciplines link to their read-only
// spec; disciplines under review link to their workspace; the rest are not yet open.

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react";
import { DISCIPLINES, type DisciplineState } from "./standards";
import { AcceptanceStandard } from "./AcceptanceStandard";

const PILL: Record<DisciplineState, string> = { agreed: "Agreed", review: "In review", later: "Later" };

export function AlignLanding({ children, coverage }: { children?: ReactNode; coverage?: ReactNode }) {
  useEffect(() => {
    const el = document.documentElement;
    const prev = el.getAttribute("data-theme");
    el.setAttribute("data-theme", "sunset");
    return () => { if (prev) el.setAttribute("data-theme", prev); else el.removeAttribute("data-theme"); };
  }, []);

  return (
    <div className="agent-shell-root">
      <div className="da">
        <div className="da-top">
          <div className="da-eyebrow">Design Alignment</div>
          <h1 className="da-title">The TSP design system</h1>
          <p className="da-sub">
            One place for the design system: the agreed standards that govern every component and, in time, every page; the agreed
            components that embody them; and an automatic check that flags deviations. Agreed disciplines are read-only specifications;
            disciplines under review keep their editable workspace until agreed.
          </p>
        </div>

        {coverage}

        <div className="da-sectlabel">Design standards</div>
        {DISCIPLINES.map((d) => {
          const linked = d.state !== "later" && !!d.href;
          const inner = (
            <>
              <div style={{ minWidth: 0 }}>
                <div className="da-disc-name">{d.name}</div>
                <div className="da-disc-desc">{d.desc}</div>
              </div>
              <span className="da-pill" data-on={d.state === "later" ? "later" : "active"} data-state={d.state}>{PILL[d.state]}</span>
            </>
          );
          return linked ? (
            <Link key={d.id} href={d.href!} className="da-disc" data-active="true" data-state={d.state}>{inner}<ArrowRight size={16} style={{ color: "var(--agent-coral)", flexShrink: 0 }} /></Link>
          ) : (
            <div key={d.id} className="da-disc" data-active="false">{inner}</div>
          );
        })}

        <AcceptanceStandard />
      </div>
      {children}
    </div>
  );
}
