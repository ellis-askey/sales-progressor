"use client";

// First-run welcome for an EXTERNAL progression-business OWNER. 3-step: what TSP
// does → choose which chases run → add your first client. Morphs its width/height
// between steps (centred modal ≥1200px, bottom drawer below), cross-fades the step
// content, and is theme-aware. Shared styles + structure with SelfManagedWelcomeModal.

import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Users, BellRinging, WarningCircle, Storefront, Plus, ArrowRight, ArrowLeft, X } from "@/components/icons/ph";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { markProgressorWelcomeSeenAction } from "@/app/actions/profile";
import { saveProgressorChasePrefsAction } from "@/app/actions/progression-clients";
import { useDarkMode } from "@/lib/agent/use-theme";
import type { ThemeMode } from "@/lib/agent/theme-mode";
import type { ProgressorChasePrefs } from "@/lib/services/progressor-chase-prefs";
import { extractFirstName } from "@/lib/contacts/displayName";
import { WELCOME_STEPS_CSS } from "@/components/agent/welcome-steps-styles";
import { LiquidToggle } from "@/components/ui/LiquidToggle";

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

type Pref = keyof ProgressorChasePrefs;

const CHASES: Array<{ key: Pref; title: string; desc: string }> = [
  { key: "client",    title: "Buyer & seller chases", desc: "When something’s waiting on a buyer or seller, we’ll follow up through their portal and keep nudging where needed." },
  { key: "solicitor", title: "Solicitor chases",      desc: "When something’s sitting with a solicitor, we’ll follow up for confirmation, including getting enquiries raised. If it stays outstanding, we’ll bring it back to you." },
  { key: "enquiries", title: "Enquiry chases",        desc: "When a solicitor owes replies to the other side’s enquiries, we’ll keep following up until they come back." },
  { key: "weekly",    title: "Weekly client updates", desc: "Buyers and sellers get a clear weekly update on where things stand and what happens next, sent from your business." },
  { key: "chain",     title: "Chain updates",         desc: "Connected agents are kept updated as things move, helping you keep the whole chain informed without repeating the same update to everyone." },
];

export function ProgressorWelcomeModal({
  businessName,
  userName = "",
  initialPrefs,
  themeMode,
  glass = false,
}: {
  businessName: string;
  userName?: string;
  initialPrefs: ProgressorChasePrefs;
  themeMode: ThemeMode;
  // Forward GlassDrawer surface (critique #271). Defaults off so production is
  // byte-for-byte unchanged; only the drawers-compare workspace passes it true.
  glass?: boolean;
}) {
  void businessName; // heading is "Welcome to TSP"; kept for call-site stability
  const router = useRouter();
  const firstName = extractFirstName(userName);
  const { isDark } = useDarkMode(themeMode);

  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(true);
  const [closing, setClosing] = useState(false);
  const [step, setStep] = useState(0);
  const [prefs, setPrefs] = useState<ProgressorChasePrefs>(initialPrefs);
  const [phase, setPhase] = useState<"in" | "out">("in");

  const cardRef = useRef<HTMLDivElement>(null);
  const colRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number | null; h: number } | null>(null);
  useIsoLayoutEffect(() => {
    function targetWidth(s: number): string {
      if (s === 1) return "min(1280px, calc(100vw - 288px))"; // chases
      if (s === 2) return "min(600px, calc(100vw - 288px))"; // ready
      return "min(864px, calc(100vw - 72px))";
    }
    function measure() {
      const card = cardRef.current, col = colRef.current;
      if (!card || !col) return;
      const isModal = window.innerWidth >= 1200;
      const prevT = card.style.transition, savedH = card.style.height, savedW = card.style.width;
      card.style.transition = "none";
      card.style.height = "auto";
      if (isModal) card.style.width = targetWidth(step);
      void card.offsetHeight;
      const h = Math.min(col.offsetHeight + 1, window.innerHeight - 56);
      const w = isModal ? card.offsetWidth : null;
      card.style.height = savedH;
      card.style.width = savedW;
      void card.offsetHeight;
      card.style.transition = prevT;
      setSize({ w, h });
    }
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [step]);

  // Reset scroll to the top on every step change — on mobile you scroll down to
  // reach the button, so without this the next step opens mid-content (#review).
  useEffect(() => {
    if (cardRef.current) cardRef.current.scrollTop = 0;
  }, [step]);

  useEffect(() => {
    setMounted(true);
    markProgressorWelcomeSeenAction().catch(() => {});
    document.documentElement.classList.add("welcome-modal-open");
    return () => document.documentElement.classList.remove("welcome-modal-open");
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") close(); }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  function close() {
    if (closing) return;
    // Glass surface owns its own exit; unmount directly (the legacy zoom-out is
    // driven by the card's onAnimationEnd, which glass doesn't have).
    if (glass || (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
      setVisible(false);
      return;
    }
    setClosing(true);
  }

  function savePrefs() {
    // Fire-and-forget: the welcome must never block on the network. Owner-gated server-side.
    saveProgressorChasePrefsAction(prefs).catch(() => {});
  }

  function transitionTo(next: number) {
    if (next === step || phase === "out") return;
    setPhase("out");
    window.setTimeout(() => {
      setStep(next);
      window.setTimeout(() => setPhase("in"), 300);
    }, 220);
  }
  function goChases() { transitionTo(1); }
  function goReady() { savePrefs(); transitionTo(2); }
  function handleAddClient() { setVisible(false); router.push("/agent/clients"); }

  if (!mounted || !visible) return null;

  // The step indicator + the three morphing steps, hoisted so the legacy card and
  // the forward GlassDrawer render the identical bespoke step content.
  const stepsInner = (
    <>
      <div className="pw-dots">
        {[0, 1, 2].map((n) => <span key={n} className={`pw-dot${n === step ? " on" : ""}`} />)}
      </div>

      <div className={`pw-stepbody${phase === "out" ? " is-out" : ""}`}>
      {step === 0 && (
        <>
          <h2 className="pw-title">Welcome to TSP{firstName ? `, ${firstName}` : ""}.</h2>
          <p className="pw-lede">Your workspace is ready. Here’s how TSP helps you manage your clients, their sales and the chasing that comes with them.</p>

          <ul className="pw-points pw-badges">
            <li>
              <span className="pw-chip"><Users size={24} weight="regular" /></span>
              <span><span className="pw-pt-t">Keep every client in one place</span><span className="pw-pt-d">Add the agencies you work with and manage all of their sales from one workspace. Each agency only sees their own.</span></span>
            </li>
            <li>
              <span className="pw-chip"><BellRinging size={24} weight="regular" /></span>
              <span><span className="pw-pt-t">Let TSP handle the routine chasing</span><span className="pw-pt-d">Buyers, sellers and solicitors are automatically followed up for updates, giving you more time for the conversations that actually need you.</span></span>
            </li>
            <li>
              <span className="pw-chip"><WarningCircle size={24} weight="regular" /></span>
              <span><span className="pw-pt-t">Know exactly what needs you</span><span className="pw-pt-d">If something stalls or needs your attention, we’ll bring it to the surface so you know where to step in next.</span></span>
            </li>
            <li>
              <span className="pw-chip"><Storefront size={24} weight="regular" /></span>
              <span><span className="pw-pt-t">Your business stays front and centre</span><span className="pw-pt-d">Your clients see your business across their emails and portals. TSP works quietly in the background.</span></span>
            </li>
          </ul>

          <div className="pw-foot">
            <button className="pw-ghost" onClick={goReady}>Skip for now</button>
            <button className="pw-cta" onClick={goChases}>
              Next: Choose your chases
              <ArrowRight size={18} weight="bold" />
            </button>
          </div>
        </>
      )}

      {step === 1 && (
        <>
          <h2 className="pw-title">We&apos;ll handle the routine chasing.</h2>
          <p className="pw-lede">These run automatically across the sales you’re progressing. They’re all switched on, but you can turn off anything you’d rather handle yourself.</p>

          <div className="pw-toggles">
            {CHASES.map((c) => (
              <div className="pw-trow" key={c.key}>
                <div className="pw-tx">
                  <span className="pw-tr-t">{c.title}</span>
                  <span className="pw-tr-d">{c.desc}</span>
                </div>
                <LiquidToggle
                  checked={prefs[c.key]}
                  onChange={(next) => setPrefs((p) => ({ ...p, [c.key]: next }))}
                  width={38}
                  height={22}
                  color="var(--agent-coral, #FF8A65)"
                  aria-label={c.title}
                />
              </div>
            ))}
          </div>

          <p className="pw-footnote">You stay in control. Change any of these at any time in Settings. We’ll never chase more than twice for the same step.</p>

          <div className="pw-foot">
            <button className="pw-back" onClick={() => transitionTo(0)}><ArrowLeft size={15} weight="bold" /> Back</button>
            <button className="pw-cta" onClick={goReady}>
              Save and continue
              <ArrowRight size={18} weight="bold" />
            </button>
          </div>
        </>
      )}

      {step === 2 && (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand-icon.png" alt="TSP" className="pw-ready-logo" width={54} height={54} />
          <h2 className="pw-title">You&apos;re ready to go.</h2>
          <p className="pw-lede">Add your first client to get started, or have a quick look around first.</p>

          <div className="pw-foot" style={{ justifyContent: "center" }}>
            <button className="pw-secondary" onClick={close}>Explore first</button>
            <button className="pw-cta" onClick={handleAddClient}>
              <Plus size={18} weight="bold" /> Add your first client
            </button>
          </div>
          <div className="pw-linkrow" style={{ justifyContent: "center" }}>
            <button className="pw-back" onClick={() => transitionTo(1)}><ArrowLeft size={15} weight="bold" /> Back to chases</button>
          </div>
        </>
      )}
      </div>
    </>
  );

  // Forward GlassDrawer surface (critique #271). JUDGEMENT: the 3-step card morphs
  // its width (864 / 1280 / 600) between steps; the GlassDrawer holds a single
  // 600 width (fits all three steps) and frames the existing step content. The
  // pw-card wrapper is neutralised to a bare token carrier so the pw-* palette
  // resolves without a nested card.
  if (glass) {
    const pwVars: React.CSSProperties = {
      width: "100%", maxWidth: "none", border: "none", boxShadow: "none",
      borderRadius: 0, background: "transparent", animation: "none", overflow: "visible",
    };
    return (
      <>
        <style dangerouslySetInnerHTML={{ __html: WELCOME_STEPS_CSS }} />
        <GlassDrawer
          open
          mode="modal"
          width={600}
          theme={isDark ? "dark" : "light"}
          zLayer="escalated"
          flush
          title="Welcome"
          onClose={close}
        >
          <div className="pw-card" data-pw-theme={isDark ? "dark" : "light"} style={pwVars}>
            <div className="pw-col">{stepsInner}</div>
          </div>
        </GlassDrawer>
      </>
    );
  }

  return createPortal(
    <div
      className="pw-overlay"
      style={{
        position: "fixed", inset: 0, zIndex: 1000,
        ["--agent-backdrop-bg" as string]: "rgba(0, 0, 0, 0.55)",
      } as React.CSSProperties}
      onClick={close}
    >
      <style dangerouslySetInnerHTML={{ __html: WELCOME_STEPS_CSS }} />
      <div className={`agent-backdrop-overlay welcome-backdrop${closing ? " welcome-backdrop-closing" : ""}`} />

      <div
        ref={cardRef}
        className={`pw-card${closing ? " pw-closing" : ""}`}
        data-pw-theme={isDark ? "dark" : "light"}
        style={{
          width: size?.w ?? undefined,
          height: size?.h ?? undefined,
          maxHeight: "calc(100vh - 56px)",
          transition: "width 300ms cubic-bezier(0.4,0,0.2,1), height 300ms cubic-bezier(0.4,0,0.2,1)",
        }}
        onClick={(e) => e.stopPropagation()}
        onAnimationEnd={() => { if (closing) setVisible(false); }}
        role="dialog"
        aria-modal="true"
        aria-label="Welcome"
      >
        {/* Peach street-sketch backdrop on the final step — fades in after the
            card's resize settles (founder note, 2026-10-13). */}
        {step === 2 && <div className="pw-ready-bg" aria-hidden />}

        {/* Canonical circular icon button (md 28px); positioned in the modal corner. */}
        <button onClick={close} aria-label="Close" className="agent-icon-btn agent-icon-btn-md" style={{ position: "absolute", top: 14, right: 14, zIndex: 4 }}>
          <X size={16} weight="bold" />
        </button>

        <div className="pw-col" ref={colRef}>
          {stepsInner}
        </div>
      </div>
    </div>,
    document.body
  );
}
