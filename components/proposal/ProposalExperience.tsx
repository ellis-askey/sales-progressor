"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PROPOSAL_SECTIONS, CLOSING_SECTION_ID } from "@/lib/proposal/config";
import { ProposalAnalyticsProvider, useBeacon } from "./analytics-client";
import { ThemeToggle } from "./ThemeToggle";

import { Cover } from "./sections/cover";
import { Opening } from "./sections/opening";
import { WhyNow } from "./sections/why-now";
import { Enterprise } from "./sections/enterprise";
import { Platform } from "./sections/platform";
import { Partnership } from "./sections/partnership";
import { BuildOnce } from "./sections/build-once";
import { Crm } from "./sections/crm";
import { Flywheel } from "./sections/flywheel";
import { Chain } from "./sections/chain";
import { Ai } from "./sections/ai";
import { Commercial } from "./sections/commercial";
import { Network } from "./sections/network";
import { Investment } from "./sections/investment";
import { Development } from "./sections/development";
import { Equity } from "./sections/equity";
import { Roadmap } from "./sections/roadmap";
import { Closing } from "./sections/closing";

const NAV = PROPOSAL_SECTIONS.filter((s) => s.inNav);

function Shell({ pdfAvailable }: { pdfAvailable: boolean }) {
  const { trackSectionView, track } = useBeacon();
  const [active, setActive] = useState("cover");
  const [progress, setProgress] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const closeReached = useRef(false);

  useEffect(() => {
    const els = PROPOSAL_SECTIONS.map((s) => document.getElementById(`sec-${s.id}`)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = e.target.id.replace("sec-", "");
          if (e.isIntersecting) {
            trackSectionView(id);
            if (id === CLOSING_SECTION_ID && !closeReached.current) { closeReached.current = true; track("reached_close", { sectionId: CLOSING_SECTION_ID }); }
          }
        }
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id.replace("sec-", ""));
      },
      { rootMargin: "-45% 0px -45% 0px", threshold: 0 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [trackSectionView, track]);

  useEffect(() => {
    const onScroll = () => {
      const h = document.documentElement;
      const max = h.scrollHeight - h.clientHeight;
      setProgress(max > 0 ? Math.min(100, (h.scrollTop / max) * 100) : 0);
      setScrolled(h.scrollTop > 12);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [menuOpen]);

  const goto = useCallback((id: string) => {
    setMenuOpen(false);
    document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const onDownload = () => track("pdf_download", { detail: "topbar" });
  const activeIndex = PROPOSAL_SECTIONS.find((s) => s.id === active)?.index ?? 0;

  return (
    <>
      <div className="prop-progress" style={{ width: `${progress}%` }} aria-hidden />

      <header className="prop-topbar" data-scrolled={scrolled}>
        <button type="button" onClick={() => goto("cover")} style={{ display: "flex", alignItems: "center", gap: 9, background: "none", border: 0, cursor: "pointer", padding: 0 }} aria-label="Back to top">
          <span className="prop-brandmark">T</span>
          <span style={{ fontSize: 13, fontWeight: 700, color: "var(--prop-ink)", letterSpacing: "0.01em" }}>TSP <span style={{ color: "var(--prop-ink-3)", fontWeight: 600 }}>× Boardwalk</span></span>
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {pdfAvailable && (
            <a className="prop-btn prop-btn--ghost prop-btn--sm" href="/api/proposal/pdf" onClick={onDownload} style={{ textDecoration: "none" }}>
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden><path d="M8 2v8m0 0L5 7m3 3 3-3M3 13h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              <span className="prop-pdf-label">PDF</span>
            </a>
          )}
          <ThemeToggle />
          <button type="button" className="prop-btn prop-btn--ghost prop-btn--sm" aria-haspopup="dialog" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
            <span className="prop-tabular" style={{ color: "var(--prop-ink-3)", fontSize: "0.78rem" }}>{String(activeIndex).padStart(2, "0")}<span style={{ opacity: 0.5 }}>/{String(NAV.length).padStart(2, "0")}</span></span>
            <span style={{ marginLeft: 2 }}>Contents</span>
          </button>
        </div>
      </header>

      <main>
        <Cover onExplore={() => goto("opening")} />
        <Opening />
        <WhyNow />
        <Enterprise />
        <Platform />
        <Partnership />
        <BuildOnce />
        <Crm />
        <Flywheel />
        <Chain />
        <Ai />
        <Commercial />
        <Network />
        <Investment />
        <Development />
        <Equity />
        <Roadmap />
        <Closing pdfAvailable={pdfAvailable} onDownload={onDownload} />
      </main>

      {menuOpen && (
        <div className="prop-contents" role="dialog" aria-modal="true" aria-label="Contents">
          <div className="prop-frame" style={{ paddingTop: "1.4rem", paddingBottom: "3rem", flex: 1, display: "flex", flexDirection: "column" }}>
            <div className="prop-between" style={{ marginBottom: "2rem" }}>
              <span className="prop-eyebrow" style={{ color: "var(--prop-coral-soft)" }}>Contents</span>
              <button className="prop-iconbtn" aria-label="Close contents" onClick={() => setMenuOpen(false)} style={{ background: "rgba(255,255,255,0.06)", borderColor: "var(--prop-night-line)", color: "var(--prop-night-ink)" }}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
              </button>
            </div>
            <ul className="prop-contents-list">
              {NAV.map((s) => (
                <li key={s.id}>
                  <button className="prop-contents-item" data-active={active === s.id} onClick={() => goto(s.id)}>
                    <span className="prop-contents-num">{String(s.index).padStart(2, "0")}</span>
                    <span className="prop-contents-label">{s.nav}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <style>{`
        main { padding-top: 0; }
        @media (max-width: 520px) { .prop-pdf-label { display: none; } }
      `}</style>
    </>
  );
}

export function ProposalExperience({ pdfAvailable }: { pdfAvailable: boolean }) {
  return (
    <ProposalAnalyticsProvider>
      <Shell pdfAvailable={pdfAvailable} />
    </ProposalAnalyticsProvider>
  );
}
