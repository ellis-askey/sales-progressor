"use client";

// First-run welcome for a SELF-MANAGED agency DIRECTOR. 3-step: what TSP does →
// choose which chases run → add your first sale (with the quick tour as an option).
// The chases map to the agency's own chase flags (director-only, already enforced).
// Shares structure + styles with ProgressorWelcomeModal. Shown only to self-managed
// directors; negotiators and progressor-managed agents get the simple WelcomeModal.
//
// variant="claim" (critique #237): the same welcome re-cut for an agent who just
// CLAIMED a chain sale. They already have a file, so the copy speaks to that sale,
// the final step closes back onto it instead of pushing to new-sale, and the
// chases step is the settings set-up they were previously never shown (claim
// signup marks the welcome seen, so the first-login path never fires for them).
// Mounted by ClaimFirstRunFlow after the chain welcome / reconcile closes.

import { useState, useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { House, BellRinging, WarningCircle, Eye, Plus, ArrowRight, ArrowLeft, X, Play } from "@phosphor-icons/react";
import { TourSlides } from "@/components/agent/TourSlides";
import { GlassDrawer } from "@/components/ui/GlassDrawer";
import { markWelcomeSeenAction } from "@/app/actions/profile";
import { saveAgentChasePrefsAction } from "@/app/actions/automation";
import { useDarkMode } from "@/lib/agent/use-theme";
import type { ThemeMode } from "@/lib/agent/theme-mode";
import type { ProgressorChasePrefs } from "@/lib/services/progressor-chase-prefs";
import { extractFirstName } from "@/lib/contacts/displayName";
import { WELCOME_STEPS_CSS } from "@/components/agent/welcome-steps-styles";
import { LiquidToggle } from "@/components/ui/LiquidToggle";

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

type AgencyModeProfile = "self_progressed" | "progressor_managed" | "mixed";
type Pref = keyof ProgressorChasePrefs;

const CHASES: Array<{ key: Pref; title: string; desc: string }> = [
  { key: "client",    title: "Client chases",         desc: "When something’s waiting on a buyer or seller, we’ll ask them to confirm it through their portal and follow up if needed, so nothing gets forgotten." },
  { key: "solicitor", title: "Solicitor chases",      desc: "When something’s sitting with a solicitor, we’ll follow up for confirmation and bring it to your attention if it stays outstanding." },
  { key: "enquiries", title: "Enquiry chases",        desc: "When enquiries need raising or a solicitor owes replies, we’ll keep following up until they come back." },
  { key: "weekly",    title: "Weekly client updates", desc: "Your buyers and sellers get a simple weekly update on where things stand and what happens next, without you having to write a thing." },
  { key: "chain",     title: "Chain updates",         desc: "When something changes on a linked sale, connected agents are kept updated, helping everyone stay on the same page as the chain moves towards exchange." },
];

export function SelfManagedWelcomeModal({
  agencyModeProfile = "self_progressed",
  userName = "",
  initialPrefs,
  themeMode,
  variant = "self",
  propertyAddress,
  onClosed,
  glass = false,
}: {
  agencyModeProfile?: AgencyModeProfile;
  userName?: string;
  initialPrefs: ProgressorChasePrefs;
  themeMode: ThemeMode;
  variant?: "self" | "claim";
  propertyAddress?: string;
  onClosed?: () => void;
  // Forward GlassDrawer surface (critique #271). Defaults off so production is
  // byte-for-byte unchanged; only the drawers-compare workspace passes it true.
  glass?: boolean;
}) {
  const router = useRouter();
  const firstName = extractFirstName(userName);
  const { isDark } = useDarkMode(themeMode);
  const isClaim = variant === "claim";
  const shortAddress = (propertyAddress ?? "").split(",")[0]?.trim() || "your sale";

  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(true);
  const [closing, setClosing] = useState(false);
  const [step, setStep] = useState(0);
  const [prefs, setPrefs] = useState<ProgressorChasePrefs>(initialPrefs);
  const [showTour, setShowTour] = useState(false);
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
  }, [step, showTour]);

  // Reset scroll to the top on every step change — on mobile you scroll down to
  // reach the button, so without this the next step opens mid-content (#review).
  useEffect(() => {
    if (cardRef.current) cardRef.current.scrollTop = 0;
  }, [step]);

  useEffect(() => {
    setMounted(true);
    markWelcomeSeenAction().catch(() => {});
    document.documentElement.classList.add("welcome-modal-open");
    return () => document.documentElement.classList.remove("welcome-modal-open");
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") close(); }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  function finish() {
    setVisible(false);
    onClosed?.();
  }

  function close() {
    if (closing) return;
    // Glass surface owns its own exit; finish directly (the legacy zoom-out is
    // driven by the card's onAnimationEnd, which glass doesn't have).
    if (glass || (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
      finish();
      return;
    }
    setClosing(true);
  }

  function savePrefs() {
    // Fire-and-forget: never block the welcome on the network. Director-gated server-side.
    saveAgentChasePrefsAction(prefs).catch(() => {});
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
  function handleAddSale() { finish(); router.push("/agent/transactions/new"); }

  if (!mounted || !visible) return null;

  // The quick tour, shared by the legacy card and the forward GlassDrawer.
  const tourNode = (
    <TourSlides
      agencyModeProfile={agencyModeProfile}
      progressorName={null}
      onClose={() => setShowTour(false)}
      onFinish={() => { if (isClaim) { finish(); } else { finish(); router.push("/agent/transactions/new"); } }}
    />
  );

  // The step indicator + the three morphing steps, hoisted so both shells render
  // the identical bespoke step content.
  const stepsInner = (
    <>
      <div className="pw-dots">
        {[0, 1, 2].map((n) => <span key={n} className={`pw-dot${n === step ? " on" : ""}`} />)}
      </div>

      <div className={`pw-stepbody${phase === "out" ? " is-out" : ""}`}>
      {step === 0 && (
        <>
          <h2 className="pw-title">Welcome to TSP{firstName ? `, ${firstName}` : ""}.</h2>
          <p className="pw-lede">
            {isClaim
              ? <><strong>{shortAddress}</strong> is set up on your new workspace. Here’s how TSP makes progression easier, and what we’ll pick up for you from here.</>
              : <>Your workspace is ready. Here’s how TSP makes progression easier, then we’ll get your first sale set up.</>}
          </p>

          <ul className="pw-points pw-badges">
            <li>
              <span className="pw-chip"><House size={24} weight="regular" /></span>
              {isClaim
                ? <span><span className="pw-pt-t">Your sale is mapped out</span><span className="pw-pt-d">The journey from offer accepted to completion is tracked on your file, so you always know what needs to happen next.</span></span>
                : <span><span className="pw-pt-t">Add a sale. We’ll take it from there.</span><span className="pw-pt-d">We’ll map out the journey from offer accepted to completion and keep track of what needs to happen next.</span></span>}
            </li>
            <li>
              <span className="pw-chip"><BellRinging size={24} weight="regular" /></span>
              <span><span className="pw-pt-t">Let us do the chasing</span><span className="pw-pt-d">Buyers, sellers and solicitors are automatically followed up for updates, so you don’t have to keep picking up the phone.</span></span>
            </li>
            <li>
              <span className="pw-chip"><WarningCircle size={24} weight="regular" /></span>
              <span><span className="pw-pt-t">Know what needs you</span><span className="pw-pt-d">If something’s holding a sale up or needs your attention, we’ll bring it to the surface.</span></span>
            </li>
            <li>
              <span className="pw-chip"><Eye size={24} weight="regular" /></span>
              <span><span className="pw-pt-t">Keep clients in the loop</span><span className="pw-pt-d">Buyers and sellers can follow their sale from their own portal, with updates along the way. Fewer “any news?” calls for you.</span></span>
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
          <h2 className="pw-title">We&apos;ll do the chasing.</h2>
          <p className="pw-lede">
            {isClaim
              ? <>These run automatically on {shortAddress} and any sale you add. They’re all switched on. Once you’ve told us where the sale’s up to, we’ll follow up on whatever’s still outstanding.</>
              : <>These run automatically on every sale. They’re all switched on, but you can turn off anything you’d rather handle yourself.</>}
          </p>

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

          <p className="pw-footnote">You’re always in control. Change any of these at any time in Settings. We’ll never chase more than twice for the same step.</p>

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
          <h2 className="pw-title" style={{ marginTop: 16 }}>You&apos;re ready to go.</h2>
          <p className="pw-lede">
            {isClaim
              ? <>We’ll follow up on whatever’s still outstanding on {shortAddress} and bring anything that needs you to the surface. Change your chases any time in Settings.</>
              : <>Add your first sale to get started, and we&apos;ll take it from there. Or take a quick look around first.</>}
          </p>

          <div className="pw-foot" style={{ justifyContent: "center" }}>
            <button className="pw-ghost" onClick={() => setShowTour(true)}>
              <Play size={15} weight="fill" /> Take a quick tour
            </button>
            {isClaim ? (
              <button className="pw-cta" onClick={close}>
                Explore your sale
                <ArrowRight size={18} weight="bold" />
              </button>
            ) : (
              <button className="pw-cta" onClick={handleAddSale}>
                <Plus size={18} weight="bold" /> Add your first sale
              </button>
            )}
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
  // 720 width and frames the existing step content (which keeps its own dots,
  // per-step heading and footer). The pw-card wrapper is neutralised to a bare
  // token carrier so the pw-* palette resolves without a nested card.
  if (glass) {
    const pwVars: React.CSSProperties = {
      width: "100%", maxWidth: "none", border: "none", boxShadow: "none",
      borderRadius: 0, background: "transparent", animation: "none", overflow: "visible",
    };
    return showTour ? (
      <>
        <style dangerouslySetInnerHTML={{ __html: WELCOME_STEPS_CSS }} />
        <GlassDrawer
          open
          mode="modal"
          width={720}
          theme={isDark ? "dark" : "light"}
          zLayer="escalated"
          flush
          showClose={false}
          title="Quick tour"
          onClose={() => setShowTour(false)}
        >
          <div style={{ padding: 24 }}>{tourNode}</div>
        </GlassDrawer>
      </>
    ) : (
      <>
        <style dangerouslySetInnerHTML={{ __html: WELCOME_STEPS_CSS }} />
        <GlassDrawer
          open
          mode="modal"
          width={720}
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

      {showTour ? (
        <div
          className="agent-modal"
          style={{ maxWidth: 720, width: "calc(100vw - 48px)", position: "relative", padding: 24, overflow: "hidden", background: "#ffffff", animation: "agent-modal-in 240ms cubic-bezier(0.25,0,0,1) both" }}
          onClick={(e) => e.stopPropagation()}
        >
          {tourNode}
        </div>
      ) : (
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
          onAnimationEnd={() => { if (closing) finish(); }}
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
      )}
    </div>,
    document.body
  );
}
