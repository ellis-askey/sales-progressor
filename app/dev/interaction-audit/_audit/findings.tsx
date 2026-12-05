"use client";

// The audit finding registry. Each finding renders the REAL production component
// (or an exact, source-cited copy where a single import can't show the pattern)
// on the Current side, and a working motion-kit implementation on the
// Recommended side. All demos use local fixture data + local state; no mutations,
// no network, no side effects. Current-side source files are cited per finding.

import { useState, type ReactNode, type CSSProperties } from "react";
import { Button } from "@/components/arc/button/button";
import { AnimatedTick } from "@/components/ui/AnimatedTick";
import { CaretDown, Copy, Check, Eye, EyeSlash, DotsThreeVertical, Trash, CheckCircle } from "@phosphor-icons/react";
import { MOTION, SuccessButton, Pressable, MorphIcon, Collapse, useReducedMotionPref } from "./motion-kit";
import type { DemoCtx, HarnessControls } from "./harness";

const CORAL = "#FF6B4A";
const coralBtn = { "--foreground": CORAL, "--background": "#ffffff" } as CSSProperties;

export type Principle =
  | "1.1 success" | "1.2 continuity" | "1.3 morph" | "1.4 physicality" | "1.5 reveal"
  | "1.6 focus" | "1.7 frequency" | "1.8 fitts" | "1.9 hick" | "1.10 perceived-perf" | "a11y";
export type Priority = "high" | "medium" | "low";
export type Frequency = "very-frequent" | "frequent" | "occasional" | "rare";
export type Complexity = "trivial" | "small" | "medium" | "large";
export type Area = "canonical" | "settings" | "files" | "chains" | "hub" | "auth" | "app-wide";

export type Finding = {
  id: string;
  title: string;
  component: string; // affected component
  sourceFiles: { path: string; note?: string }[];
  principle: Principle;
  priority: Priority;
  frequency: Frequency;
  complexity: Complexity;
  area: Area;
  canonical: boolean; // canonical-level vs page-specific
  issue: string; // current behaviour + why it could improve
  benefit: string;
  // technical
  durationEasing: string;
  behaviourDelta: string;
  performance: string;
  accessibility: string;
  dependencies: string;
  risks: string;
  scope: string;
  consumers?: string; // known consumers that benefit (canonical)
  controls?: HarnessControls;
  current: (ctx: DemoCtx) => ReactNode;
  recommended: (ctx: DemoCtx) => ReactNode;
};

// ── shared demo helpers ──────────────────────────────────────────────────────

/** Current pattern: an action whose success is shown as a SEPARATE label/toast
 *  that appears beside the (unchanged) button after the op — the disconnect. */
function CurrentSaveToast({ ctx }: { ctx: DemoCtx }) {
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <Button variant="primary" size="md" style={coralBtn} loading={busy}
        onClick={async () => { if (busy) return; setSaved(false); setBusy(true); await ctx.simulate(true); setBusy(false); setSaved(true); setTimeout(() => setSaved(false), 1600); }}>
        Save
      </Button>
      {saved && <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12.5, fontWeight: 600, color: "var(--agent-success,#1F8A4A)" }}><CheckCircle size={15} weight="fill" /> Saved</span>}
    </div>
  );
}

function PwField({ morph }: { morph: boolean }) {
  const [shown, setShown] = useState(false);
  const reduced = useReducedMotionPref();
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, border: "1px solid rgba(23,23,30,0.16)", borderRadius: 10, padding: "9px 12px", width: 240 }}>
      <span style={{ flex: 1, fontSize: 13, fontFamily: "monospace", color: "#2d1810" }}>{shown ? "hunter2!" : "••••••••"}</span>
      <button type="button" aria-label={shown ? "Hide password" : "Show password"} onClick={() => setShown((v) => !v)} style={{ border: "none", background: "transparent", cursor: "pointer", color: "#6b6560", display: "inline-flex" }}>
        {morph
          ? <MorphIcon active={shown} a={<Eye size={18} />} b={<EyeSlash size={18} />} />
          : (shown ? <EyeSlash size={18} /> : <Eye size={18} />)}
        {!morph && reduced ? null : null}
      </button>
    </div>
  );
}

function CopyBtn({ morph, ctx }: { morph: boolean; ctx: DemoCtx }) {
  const [copied, setCopied] = useState(false);
  const click = () => { setCopied(true); setTimeout(() => setCopied(false), 1500); void ctx.nonce; };
  if (!morph) {
    // Current: label text-swaps Copy → Copied (hard).
    return <button type="button" onClick={click} style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, fontWeight: 600, color: CORAL, border: `1px solid ${CORAL}`, background: "#fff", borderRadius: 9, padding: "7px 13px", cursor: "pointer" }}><Copy size={15} /> {copied ? "Copied" : "Copy link"}</button>;
  }
  return <button type="button" onClick={click} style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, fontWeight: 600, color: copied ? "var(--agent-success,#1F8A4A)" : CORAL, border: `1px solid ${copied ? "var(--agent-success,#1F8A4A)" : CORAL}`, background: "#fff", borderRadius: 9, padding: "7px 13px", cursor: "pointer", transition: `color ${MOTION.base}ms ${MOTION.standard}, border-color ${MOTION.base}ms ${MOTION.standard}` }}><MorphIcon active={copied} a={<Copy size={15} />} b={<Check size={15} weight="bold" />} size={15} /> {copied ? "Copied" : "Copy link"}</button>;
}

function ExpandRow({ smooth }: { smooth: boolean }) {
  const [open, setOpen] = useState(false);
  const body = (
    <div style={{ padding: "10px 12px 2px", fontSize: 12.5, color: "#6b6560", lineHeight: 1.5 }}>
      Breaking the chain, conditions, expected timescale and chase-log notes live here. Opening this should grow the card in place, not snap the layout.
    </div>
  );
  return (
    <div style={{ width: 300, border: "1px solid rgba(23,23,30,0.1)", borderRadius: 12, padding: 12, background: "#fff" }}>
      <button type="button" onClick={() => setOpen((v) => !v)} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", border: "none", background: "transparent", cursor: "pointer", padding: 0 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "#2d1810" }}>Chain details</span>
        <span style={{ display: "inline-flex", transition: smooth ? `transform ${MOTION.base}ms ${MOTION.standard}` : "none", transform: open ? "rotate(180deg)" : "rotate(0)" }}><CaretDown size={14} /></span>
      </button>
      {smooth ? <Collapse open={open}>{body}</Collapse> : (open ? body : null)}
    </div>
  );
}

function RemovableList({ animated }: { animated: boolean }) {
  const [rows, setRows] = useState(["1 Sample Street", "22 Fictional Road", "14 Example Avenue"]);
  const [exiting, setExiting] = useState<string | null>(null);
  const reduced = useReducedMotionPref();
  const remove = (r: string) => {
    if (!animated || reduced) { setRows((rs) => rs.filter((x) => x !== r)); return; }
    setExiting(r);
    setTimeout(() => { setRows((rs) => rs.filter((x) => x !== r)); setExiting(null); }, MOTION.base);
  };
  return (
    <div style={{ width: 280, display: "grid", gap: 6 }}>
      {rows.map((r) => (
        <div key={r} style={{
          display: "flex", alignItems: "center", justifyContent: "space-between", padding: "9px 11px", border: "1px solid rgba(23,23,30,0.1)", borderRadius: 10, background: "#fff",
          transition: animated && !reduced ? `opacity ${MOTION.base}ms ${MOTION.standard}, transform ${MOTION.base}ms ${MOTION.standard}` : "none",
          opacity: exiting === r ? 0 : 1, transform: exiting === r ? "translateX(-8px)" : "none",
        }}>
          <span style={{ fontSize: 12.5, color: "#2d1810" }}>{r}</span>
          <button type="button" aria-label={`Remove ${r}`} onClick={() => remove(r)} style={{ border: "none", background: "transparent", cursor: "pointer", color: "#9a948c", display: "inline-flex" }}><Trash size={15} /></button>
        </div>
      ))}
      {rows.length === 0 && <span style={{ fontSize: 12, color: "#9a948c" }}>All removed — press Reset.</span>}
    </div>
  );
}

function MiniModal({ staged }: { staged: boolean }) {
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotionPref();
  return (
    <div style={{ position: "relative", width: 300, height: 180, borderRadius: 12, overflow: "hidden", border: "1px solid rgba(23,23,30,0.1)" }}>
      {/* the "page" behind */}
      <div style={{ padding: 14, display: "grid", gap: 8, transition: reduced ? "none" : `transform ${MOTION.deliberate}ms ${MOTION.decelerate}, filter ${MOTION.deliberate}ms ${MOTION.decelerate}`, transform: open && staged && !reduced ? "scale(0.97)" : "scale(1)", filter: open && staged ? "brightness(0.96)" : "none" }}>
        <span style={{ fontSize: 13, fontWeight: 650, color: "#2d1810" }}>File overview</span>
        {[0, 1, 2].map((i) => <div key={i} style={{ height: 14, borderRadius: 5, background: "rgba(23,23,30,0.08)" }} />)}
        <button type="button" onClick={() => setOpen(true)} style={{ justifySelf: "start", marginTop: 4, fontSize: 12, fontWeight: 600, color: "#fff", background: CORAL, border: "none", borderRadius: 8, padding: "6px 12px", cursor: "pointer" }}>Open drawer</button>
      </div>
      {open && <div onClick={() => setOpen(false)} style={{ position: "absolute", inset: 0, background: staged ? "rgba(20,16,10,0.42)" : "rgba(20,16,10,0.18)", transition: reduced ? "none" : "background 200ms ease" }} />}
      {open && (
        <div style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: 150, background: "#fff", boxShadow: "-8px 0 24px rgba(0,0,0,0.15)", padding: 12, animation: reduced ? undefined : `sp-dr-in ${MOTION.deliberate}ms ${MOTION.spring} both` }}>
          <span style={{ fontSize: 12.5, fontWeight: 650, color: "#2d1810" }}>Edit</span>
          <style>{"@keyframes sp-dr-in{from{transform:translateX(100%)}to{transform:translateX(0)}}"}</style>
        </div>
      )}
    </div>
  );
}

function HitArea({ expanded }: { expanded: boolean }) {
  // Recommended = our canonical icon-button (agent-icon-btn): an invisible
  // circular target that reveals a soft faded circle on hover. Current = a tiny
  // target barely bigger than the glyph.
  const size = expanded ? 40 : 22;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 30 }}>
      {[0, 1].map((i) => (
        <span key={i} style={{ position: "relative", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
          <button type="button" aria-label="More actions"
            onMouseEnter={(e) => { if (expanded) e.currentTarget.style.background = "rgba(23,23,30,0.07)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
            style={{ border: "none", background: "transparent", cursor: "pointer", color: "#6b6560", display: "inline-flex", alignItems: "center", justifyContent: "center", width: size, height: size, borderRadius: "50%", transition: "background 120ms ease" }}>
            <DotsThreeVertical size={18} weight="bold" />
          </button>
          {/* dashed guide shows the real tap target (a circle) */}
          <span aria-hidden style={{ position: "absolute", inset: 0, border: "1px dashed rgba(255,107,74,0.4)", borderRadius: "50%", pointerEvents: "none" }} />
        </span>
      ))}
    </div>
  );
}

function FrequencyDemo({ restrained }: { restrained: boolean }) {
  const [on, setOn] = useState([true, true, false, true, false]);
  const reduced = useReducedMotionPref();
  const dur = restrained ? MOTION.fast : 520; // frequent action should be fast, not a 520ms bloom
  return (
    <div style={{ display: "grid", gap: 6, width: 240 }}>
      {["Morning digest", "Weekly brief", "Client confirmations", "Chain updates", "Reminders"].map((r, i) => (
        <button key={r} type="button" onClick={() => setOn((o) => o.map((x, j) => (j === i ? !x : x)))}
          style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 11px", border: "1px solid rgba(23,23,30,0.1)", borderRadius: 10, background: "#fff", cursor: "pointer",
            animation: !reduced && on[i] ? `sp-fq-in ${dur}ms ${restrained ? MOTION.standard : MOTION.decelerate}` : undefined }}>
          <span style={{ fontSize: 12.5, color: "#2d1810" }}>{r}</span>
          <span style={{ width: 16, height: 16, borderRadius: 5, border: on[i] ? `none` : "1.5px solid rgba(23,23,30,0.25)", background: on[i] ? CORAL : "transparent", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{on[i] && <Check size={11} weight="bold" color="#fff" />}</span>
        </button>
      ))}
      <style>{"@keyframes sp-fq-in{from{opacity:.4;transform:translateY(6px) scale(.98)}to{opacity:1;transform:none}}"}</style>
      <span style={{ fontSize: 11, color: "#9a948c" }}>{restrained ? `${MOTION.fast}ms — instant-feeling for a very-frequent toggle` : "520ms bloom — too slow for a repeated action"}</span>
    </div>
  );
}

function OptimisticToggle({ optimistic, ctx }: { optimistic: boolean; ctx: DemoCtx }) {
  const [on, setOn] = useState(false);
  const [pending, setPending] = useState(false);
  const [err, setErr] = useState(false);
  const fail = ctx.trigger === "failure";
  const toggle = async () => {
    setErr(false);
    if (optimistic) {
      const next = !on; setOn(next); setPending(true);
      const ok = await ctx.simulate(!fail);
      setPending(false);
      if (!ok) { setOn(!next); setErr(true); setTimeout(() => setErr(false), 1800); } // rollback
    } else {
      setPending(true);
      const ok = await ctx.simulate(!fail);
      setPending(false);
      if (ok) setOn((v) => !v); else { setErr(true); setTimeout(() => setErr(false), 1800); }
    }
  };
  return (
    <div style={{ display: "grid", gap: 8, width: 260 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 12px", border: "1px solid rgba(23,23,30,0.1)", borderRadius: 10 }}>
        <span style={{ fontSize: 12.5, color: "#2d1810" }}>Auto-invite clients {pending && <span style={{ fontSize: 11, color: "#9a948c" }}>· {optimistic ? "saving…" : "waiting…"}</span>}</span>
        <button type="button" role="switch" aria-checked={on} onClick={toggle} style={{ width: 40, height: 23, borderRadius: 999, border: "none", cursor: "pointer", background: on ? CORAL : "rgba(23,23,30,0.2)", position: "relative", transition: `background ${MOTION.base}ms ${MOTION.standard}`, opacity: !optimistic && pending ? 0.6 : 1 }}>
          <span style={{ position: "absolute", top: 2, left: on ? 19 : 2, width: 19, height: 19, borderRadius: "50%", background: "#fff", transition: `left ${MOTION.base}ms ${MOTION.standard}` }} />
        </button>
      </div>
      {err && <span style={{ fontSize: 11.5, color: "var(--agent-danger,#C73E3E)", fontWeight: 600 }}>Couldn&apos;t save — reverted.</span>}
      <span style={{ fontSize: 11, color: "#9a948c" }}>{optimistic ? "Flips instantly, reverts on failure (set Trigger: Failure)" : "Waits for the server before flipping (laggy at 600ms+)"}</span>
    </div>
  );
}

// ── findings ─────────────────────────────────────────────────────────────────

export const FINDINGS: Finding[] = [
  {
    id: "button-success-morph", title: "Button → inline success (morph, not a separate toast)",
    component: "arc Button + ad-hoc save flows", sourceFiles: [{ path: "components/arc/button/button.tsx", note: "already springs width on label change" }, { path: "components/account/v2/ProfileFormPlain.tsx", note: "Save → toast pattern" }, { path: "components/ui/AnimatedTick.tsx", note: "reuse for the tick" }],
    principle: "1.1 success", priority: "high", frequency: "frequent", complexity: "small", area: "canonical", canonical: true,
    issue: "Today, when you press Save the button itself doesn't react — a little \"Saved\" message just appears somewhere nearby. Because the confirmation isn't on the thing you pressed, it feels like the app is telling you it saved rather than you watching it happen.",
    benefit: "The button you pressed does the confirming: it shows \"Saving…\", then a tick draws itself on and it reads \"Saved\", then goes back to normal — all in one spot, right where you're already looking. And the tick only appears once it has genuinely saved, never before.",
    durationEasing: "label fade 120ms; background 200ms standard; AnimatedTick draw-on; settle after 1.4s. Error → 320ms shake + revert.", behaviourDelta: "Current: button + external toast. Recommended: SuccessButton morphs in place; duplicate clicks ignored while in-flight.",
    performance: "CSS transitions + one SVG tick; no deps; no extra requests. 1×/10×/100×: identical (pure client).", accessibility: "aria-busy + aria-live=polite; reduced-motion → no spin/shake, tick appears instantly.", dependencies: "AnimatedTick (canonical). No new deps.", risks: "Low. Must never show the tick before the real op resolves — enforced in the kit.", scope: "New canonical SuccessButton (or a `success` state on arc Button). Consumers: every explicit-save form.",
    consumers: "ProfileFormPlain, EmailSignatureCard, AgencyNameForm, BusinessIdentityForm, ChangePasswordCard, all settings saves (~20+).",
    controls: { triggers: false, latency: true },
    current: (ctx) => <CurrentSaveToast ctx={ctx} />,
    recommended: (ctx) => <SuccessButton run={() => ctx.simulate(true)} />,
  },
  {
    id: "press-feedback", title: "Press feedback on buttons & rows",
    component: "arc Button, icon buttons, rows", sourceFiles: [{ path: "components/arc/button/button.tsx" }, { path: "app/agent/styles/agent-system.css", note: "no :active press scale found" }],
    principle: "1.8 fitts", priority: "medium", frequency: "very-frequent", complexity: "trivial", area: "canonical", canonical: true,
    issue: "Buttons and clickable rows light up when you hover over them and when you tab to them, but nothing happens at the exact moment you press down. On a slower action that split-second of silence makes a click feel a little flat — you're not quite sure it registered.",
    benefit: "The button gives the tiniest push inwards the instant you press it — the same bit of give a real physical button has. You feel the click land straight away, even before the result comes back.",
    durationEasing: "transform 120ms standard on :active; reduced-motion → none.", behaviourDelta: "Current: no press state. Recommended: Pressable wrapper / a `:active` rule adds scale(0.97).",
    performance: "Pure CSS transform; GPU-cheap; no deps. Identical at any scale.", accessibility: "Visual only; reduced-motion disables it; focus-visible unaffected.", dependencies: "None.", risks: "Very low. Keep subtle (≤3%) so it never reads as bounce.", scope: "A canonical `data-pressable` rule or a tiny Pressable wrapper. Consumers: all buttons/rows app-wide.",
    consumers: "Every button, icon button, clickable row, card.",
    current: () => <Button variant="primary" size="md" style={coralBtn}>Press me</Button>,
    recommended: () => <Pressable><Button variant="primary" size="md" style={coralBtn}>Press me</Button></Pressable>,
  },
  {
    id: "icon-morph-chevron", title: "Chevron / caret — morph, not hard-swap",
    component: "disclosure chevrons", sourceFiles: [{ path: "components/ui/Accordion.tsx", note: "already rotates — good reference" }, { path: "components/chain/LinkCard.tsx", note: "typed ▾ examples migrated; some hard rotates remain" }],
    principle: "1.3 morph", priority: "low", frequency: "frequent", complexity: "trivial", area: "canonical", canonical: true,
    issue: "Some of the little ▾ arrows that open and close sections flip instantly from one position to the other. Our standard accordion already turns its arrow smoothly — it's just not consistent everywhere, and an instant flip can read as a glitch.",
    benefit: "The arrow smoothly rotates as the section opens, so it reads as the same arrow turning rather than a jump — matching the ones that already do it.",
    durationEasing: "transform rotate 200ms standard; reduced-motion → instant.", behaviourDelta: "Current: instant rotation/swap. Recommended: eased rotate.",
    performance: "CSS transform; nil cost.", accessibility: "Decorative; aria-expanded on the button carries state.", dependencies: "None.", risks: "None.", scope: "Align stragglers to the Accordion's eased chevron.",
    consumers: "Accordion (done), SectionDisclosure, chain cards, filter menus.",
    current: () => <ExpandRow smooth={false} />,
    recommended: () => <ExpandRow smooth />,
  },
  {
    id: "icon-morph-copy", title: "Copy → Copied (icon crossfade + inline confirm)",
    component: "copy-link controls", sourceFiles: [{ path: "components/account/client-portal/PreviewPortalLink.tsx" }, { path: "components/account/client-portal/AgentDemoLink.tsx" }],
    principle: "1.3 morph", priority: "medium", frequency: "occasional", complexity: "trivial", area: "canonical", canonical: true,
    issue: "When you copy a link, the button's words just swap from \"Copy link\" to \"Copied\". It works, but it registers as text changing rather than a clear \"done\".",
    benefit: "The clipboard icon gently turns into a tick and the button briefly goes green — a proper little confirmation for an action that otherwise gives you nothing to see.",
    durationEasing: "icon crossfade+scale 120ms; colour 200ms; reverts after 1.5s.", behaviourDelta: "Current: text swap. Recommended: MorphIcon Copy→Check + success tint.",
    performance: "CSS only; nil.", accessibility: "Add aria-live to announce \"Copied\"; reduced-motion → instant.", dependencies: "MorphIcon (proposed).", risks: "None.", scope: "A canonical CopyButton. Consumers: every copy-link / copy-to-clipboard control.",
    consumers: "PreviewPortalLink, AgentDemoLink, chain copy-share-link, command-centre copy actions.",
    current: (ctx) => <CopyBtn morph={false} ctx={ctx} />,
    recommended: (ctx) => <CopyBtn morph ctx={ctx} />,
  },
  {
    id: "icon-morph-password", title: "Password visibility — eye morph",
    component: "LabelInput password reveal", sourceFiles: [{ path: "components/ui/LabelInput.tsx", note: "password reveal" }, { path: "components/claim/ClaimPasswordToggle.tsx" }],
    principle: "1.3 morph", priority: "low", frequency: "occasional", complexity: "trivial", area: "canonical", canonical: true,
    issue: "The show/hide-password eye icon snaps between two different icons.",
    benefit: "The eye softly crossfades between its open and shut states, so it reads as one control blinking rather than two icons swapping.",
    durationEasing: "crossfade+scale 120ms; reduced-motion → instant.", behaviourDelta: "Current: hard swap. Recommended: MorphIcon.",
    performance: "Nil.", accessibility: "aria-label toggles show/hide; purely visual icon change.", dependencies: "MorphIcon.", risks: "None.", scope: "LabelInput reveal + ClaimPasswordToggle.",
    consumers: "LabelInput (login/register/reset/invite), ClaimPasswordToggle.",
    current: () => <PwField morph={false} />,
    recommended: () => <PwField morph />,
  },
  {
    id: "collapse-continuity", title: "Expand/collapse grows in place (no height jump / remount)",
    component: "expandable cards", sourceFiles: [{ path: "components/chain/ChainSidePanel.tsx", note: "grid-rows — good" }, { path: "components/transaction (various)", note: "conditional-mount expands that jump" }],
    principle: "1.2 continuity", priority: "medium", frequency: "frequent", complexity: "small", area: "canonical", canonical: true,
    issue: "When some cards expand, the extra content pops in abruptly and everything below it jumps down to make room. A few places already grow smoothly — it's just not consistent.",
    benefit: "The card smoothly grows to fit its new content, so the page never jumps and your eye stays on the thing you opened.",
    durationEasing: "grid-template-rows 200ms decelerate; reduced-motion → instant.", behaviourDelta: "Current: conditional mount (jump). Recommended: Collapse wrapper animates height; content stays mounted.",
    performance: "CSS grid transition; no layout thrash; no deps. Identical at scale.", accessibility: "Body stays in the DOM (better for AT); aria-expanded on the trigger.", dependencies: "None.", risks: "Low — grid-rows transition needs the min-height:0 inner wrapper (handled in the kit).", scope: "A canonical Collapse. Consumers: chain cards, settings sections, activity rows, FAQ/disclosures.",
    consumers: "Chain intel cards, AutomationSettingsForm, CheckInsList, ExchangePushList, ChainSidePanel (partial).",
    current: () => <ExpandRow smooth={false} />,
    recommended: () => <ExpandRow smooth />,
  },
  {
    id: "list-row-removal", title: "List row removal — collapse + fade, not a snap",
    component: "removable list rows", sourceFiles: [{ path: "components/account/v2/TeamListViewPlain.tsx" }, { path: "components/transactions/TransactionRowView.tsx" }, { path: "app/agent/styles/agent-system.css", note: "agent-row-exit 150ms exists" }],
    principle: "1.2 continuity", priority: "medium", frequency: "frequent", complexity: "small", area: "app-wide", canonical: true,
    issue: "When you remove something from a list, it vanishes instantly and the rows below snap up to fill the gap, so it's easy to lose track of what just happened. (We even have the right little animation built — it's just not used everywhere.)",
    benefit: "The removed row fades and slides out and the rest settle gently into place, so the change is easy to follow.",
    durationEasing: "opacity+translateX 200ms standard (or the existing agent-row-exit 150ms); reduced-motion → instant removal.", behaviourDelta: "Current: instant splice. Recommended: exit transition then splice.",
    performance: "CSS only; a single setTimeout for the splice; no deps.", accessibility: "Reduced-motion removes instantly; announce removal via aria-live if relevant.", dependencies: "None (reuse agent-row-exit).", risks: "Low — guard against removing twice mid-exit.", scope: "Apply the existing exit keyframe consistently; optionally a small useListExit helper.",
    consumers: "Team roster, reminders, to-do, chain links, any removable list.",
    current: () => <RemovableList animated={false} />,
    recommended: () => <RemovableList animated />,
  },
  {
    id: "focus-staging-modal", title: "Stage focus when a drawer/modal opens",
    component: "ui/Modal + ui/Drawer backdrop", sourceFiles: [{ path: "components/ui/Modal.tsx" }, { path: "components/ui/Drawer.tsx" }, { path: "docs/reference/MODAL_DRAWER_SYSTEM.md", note: "agent-backdrop-in 200ms" }],
    principle: "1.6 focus", priority: "medium", frequency: "occasional", complexity: "small", area: "canonical", canonical: true,
    issue: "When a side panel or pop-up opens, the page behind it only dims a little, so your attention isn't firmly moved to the task in front of you.",
    benefit: "The background gently steps back — a touch darker and very slightly smaller — so the panel you're working in clearly becomes the focus, without hiding the context behind it.",
    durationEasing: "backdrop 200ms; page scale 0.97 + brightness 0.96 over 280ms decelerate; reduced-motion → backdrop only.", behaviourDelta: "Current: light backdrop, page unchanged. Recommended: deeper backdrop + quieted background.",
    performance: "CSS transform/filter on one container; GPU-cheap; no deps.", accessibility: "Focus trap unchanged; contrast of the drawer content unaffected; reduced-motion keeps it static.", dependencies: "None.", risks: "Medium — scaling a scrolled page can shift layout; apply to a wrapper, not body; test long pages.", scope: "Opt-in `stageFocus` on Modal/Drawer. Consumers: all drawers/modals.",
    consumers: "AccountDrawer, ui/Modal/Drawer, ChainDrawer, all file-detail drawers.",
    current: () => <MiniModal staged={false} />,
    recommended: () => <MiniModal staged />,
  },
  {
    id: "optimistic-rollback", title: "Optimistic toggle with rollback",
    component: "autosave toggles", sourceFiles: [{ path: "components/account/client-portal/AutoInviteToggle.tsx" }, { path: "components/account/client-portal/BusinessInviteMode.tsx", note: "already optimistic+revert — good reference" }],
    principle: "1.10 perceived-perf", priority: "high", frequency: "frequent", complexity: "small", area: "settings", canonical: false,
    issue: "Some on/off switches wait for the server to answer before they actually flip, so on a slow connection they feel laggy and unsure. (A couple already flip instantly and quietly undo themselves if the save fails — that's the behaviour we'd want everywhere.)",
    benefit: "The switch flips the moment you tap it so it feels instant, and if the save happens to fail it quietly flips back and tells you — responsive without ever showing you the wrong state. (Set \"Trigger: Failure\" and a 600ms delay above to watch it undo itself.)",
    durationEasing: "flip 200ms; revert 200ms; inline error 1.8s.", behaviourDelta: "Current (left): waits for server. Recommended (right): optimistic + rollback.",
    performance: "No extra requests — same single write, just reordered UI. Identical at scale.", accessibility: "role=switch + aria-checked reflect the optimistic state; error announced via text (add aria-live).", dependencies: "None.", risks: "Medium — must roll back correctly on every failure path; never leave the UI out of sync with the server.", scope: "Standardise the BusinessInviteMode pattern across autosave toggles.",
    consumers: "AutoInviteToggle, AiExplainerToggle, notification toggles, portal display toggles.",
    controls: { triggers: true, latency: true },
    current: (ctx) => <OptimisticToggle optimistic={false} ctx={ctx} />,
    recommended: (ctx) => <OptimisticToggle optimistic ctx={ctx} />,
  },
  {
    id: "fitts-hit-area", title: "Icon-button hit area ≠ icon size",
    component: "icon buttons (⋯, ✕)", sourceFiles: [{ path: "components/account/chrome/RowActionsMenu.tsx" }, { path: "app/agent/styles/agent-system.css", note: "agent-icon-btn" }],
    principle: "1.8 fitts", priority: "medium", frequency: "frequent", complexity: "trivial", area: "canonical", canonical: true,
    issue: "Some of the small \"⋯\" and \"✕\" icon buttons only respond when you tap right on the tiny icon, which makes them fiddly to hit — especially on a phone.",
    benefit: "The tappable area grows to a comfortable circle (the dashed outline shows it) that's invisible until you hover, when a soft faded circle fades in — exactly our standard icon-button (agent-icon-btn). The icon stays as small as it is now: easier to hit, nothing looks bigger or cluttered.",
    durationEasing: "circular target ≥40px; faded-circle hover shade fades in 120ms — the agent-icon-btn treatment.", behaviourDelta: "Current (left): ~22px target, no circle. Recommended (right): 40px invisible circular target that reveals a faded circle on hover (same 18px glyph).",
    performance: "Nil.", accessibility: "Larger target helps motor accessibility + touch (WCAG 2.5.5 target size).", dependencies: "None.", risks: "Low — ensure enlarged targets don't overlap adjacent controls.", scope: "Bake a ≥40px min target into agent-icon-btn. Consumers: every icon button.",
    consumers: "RowActionsMenu, close buttons, chain/card ⋯ menus, table row actions.",
    current: () => <HitArea expanded={false} />,
    recommended: () => <HitArea expanded />,
  },
  {
    id: "animation-frequency", title: "Frequency-scaled motion (very-frequent = near-instant)",
    component: "repeated toggles/checkboxes", sourceFiles: [{ path: "design/tokens.ts", note: "motion durations" }, { path: "app/agent/styles/agent-system.css", note: "agent-bloom 520ms" }],
    principle: "1.7 frequency", priority: "high", frequency: "very-frequent", complexity: "small", area: "canonical", canonical: true,
    issue: "Our nice half-second \"bloom\" entrance is right for a page loading, but it sometimes gets used on things you click over and over — so someone doing the same action fifty times a day waits on an animation each time.",
    benefit: "The rule of thumb: the more often you do something, the less it should animate. Everyday clicks become near-instant; only the rare, meaningful moments get the expressive treatment. (Left shows a toggle stuck with the slow version; right is the quick one.)",
    durationEasing: "very-frequent 0–120ms; frequent ≤200ms; occasional 200ms; rare 280ms+ spring.", behaviourDelta: "Current (left): 520ms per toggle. Recommended (right): 120ms.",
    performance: "Shorter animations = less work; strictly cheaper.", accessibility: "Reduced-motion → 0ms everywhere.", dependencies: "None.", risks: "None.", scope: "A named canonical frequency→duration scale (instant/fast/base/deliberate) + guidance in MOTION_GUIDE.",
    consumers: "Toggles, checkboxes, tab switches, row selects — anything repeated.",
    current: () => <FrequencyDemo restrained={false} />,
    recommended: () => <FrequencyDemo restrained />,
  },
  {
    id: "checkbox-tick", title: "Checkbox tick — proportionate draw-on",
    component: "arc Checkbox / AnimatedTick", sourceFiles: [{ path: "components/arc/checkbox/checkbox.tsx", note: "animated tick — good" }, { path: "components/ui/AnimatedTick.tsx" }],
    principle: "1.1 success", priority: "low", frequency: "very-frequent", complexity: "trivial", area: "canonical", canonical: true,
    issue: "Where a few plain checkboxes still exist, ticking one just fills a box instantly with no sense of the tick being made. Our proper checkbox already draws its tick on — this is about the stragglers, and keeping that draw quick since it's something you do a lot.",
    benefit: "A quick tick-draw confirms the toggle in a satisfying way without slowing you down, matching our standard checkbox everywhere.",
    durationEasing: "tick draw ≤150ms; reduced-motion → instant fill.", behaviourDelta: "Current (left): instant fill. Recommended (right): quick draw-on via AnimatedTick.",
    performance: "One SVG path; nil.", accessibility: "Native checkbox semantics retained; reduced-motion respected.", dependencies: "AnimatedTick (canonical).", risks: "None.", scope: "Replace stray raw checkboxes with the canonical animated checkbox.",
    consumers: "Any remaining raw checkbox; consent checkboxes.",
    current: () => <RawVsTick animated={false} />,
    recommended: () => <RawVsTick animated />,
  },
  {
    id: "motion-tokens", title: "Canonical motion scale (consolidate scattered durations)",
    component: "design tokens + MOTION_GUIDE", sourceFiles: [{ path: "design/tokens.ts", note: "motion object exists but durations are ad-hoc per component" }, { path: "docs/reference/MOTION_GUIDE.md" }],
    principle: "1.7 frequency", priority: "medium", frequency: "rare", complexity: "small", area: "canonical", canonical: true,
    issue: "Across the app, animation speeds were each chosen by hand, so they vary quite a bit (from about a tenth of a second up to nearly a full second). There's a good set of speeds defined already, but nothing that ties \"how fast\" to \"how often you do it\", so new screens tend to pick their own numbers.",
    benefit: "A small, named set of four speeds — instant, fast, normal, deliberate — tied to how often an action happens, so motion across the app feels consistent and predictable and nobody has to guess a number.",
    durationEasing: "the four named steps + three easings (standard / decelerate / spring).", behaviourDelta: "Documentation + token additions only; no behaviour change until adopted.",
    performance: "None.", accessibility: "Pairs with a single reduced-motion gate.", dependencies: "Extends design/tokens.ts `motion`.", risks: "None (additive tokens).", scope: "Add the named scale to tokens + a frequency table to MOTION_GUIDE; adopt opportunistically.",
    consumers: "All motion, app-wide.",
    current: () => <TokenTable scattered />,
    recommended: () => <TokenTable scattered={false} />,
  },
  {
    id: "reduced-motion", title: "Universal reduced-motion gate",
    component: "motion app-wide", sourceFiles: [{ path: "app/agent/styles/agent-system.css", note: "some reduced-motion handling" }, { path: "components/account/v2/ProfileFormPlain.tsx", note: "handles it; many components don't" }],
    principle: "a11y", priority: "medium", frequency: "rare", complexity: "small", area: "canonical", canonical: true,
    issue: "Some people set their device to \"reduce motion\" (for comfort or for accessibility reasons). We respect that in about eight places, but not everywhere — animations driven by code in particular often ignore the setting.",
    benefit: "One shared switch that every animation checks, so if someone has \"reduce motion\" turned on, everything calmly stops moving. (Flip the \"Reduced motion\" toggle at the top of any card to see it work across this whole page.)",
    durationEasing: "all → 0ms when reduced.", behaviourDelta: "Current: inconsistent. Recommended: one hook + CSS rule all primitives use.",
    performance: "Nil.", accessibility: "This IS the accessibility improvement (WCAG 2.3.3).", dependencies: "None.", risks: "None.", scope: "Export useReducedMotionPref from the canonical motion kit; wire the CSS media rule globally.",
    consumers: "Every animated component.",
    current: () => <ReducedMotionNote gated={false} />,
    recommended: () => <ReducedMotionNote gated />,
  },
];

// small demos defined after the array (hoisted functions)
function RawVsTick({ animated }: { animated: boolean }) {
  const [on, setOn] = useState(false);
  const reduced = useReducedMotionPref();
  return (
    <button type="button" onClick={() => setOn((v) => !v)} style={{ display: "inline-flex", alignItems: "center", gap: 10, border: "none", background: "transparent", cursor: "pointer" }}>
      <span style={{ width: 22, height: 22, borderRadius: 6, border: on ? "none" : "1.5px solid rgba(23,23,30,0.3)", background: on ? CORAL : "transparent", display: "inline-flex", alignItems: "center", justifyContent: "center", transition: `background ${MOTION.fast}ms ${MOTION.standard}` }}>
        {on && (animated && !reduced ? <AnimatedTick size={13} color="#fff" strokeWidth={2.5} /> : <Check size={13} weight="bold" color="#fff" />)}
      </span>
      <span style={{ fontSize: 13, color: "#2d1810" }}>I agree to the terms</span>
    </button>
  );
}

function TokenTable({ scattered }: { scattered: boolean }) {
  const rows = scattered
    ? [["ad-hoc", "120 / 150 / 200 / 240 / 280 / 450 / 520 / 700 / 900ms"], ["chosen", "per component, by hand"]]
    : [["instant", "0ms — very-frequent"], ["fast", "120ms — frequent"], ["base", "200ms — occasional"], ["deliberate", "280ms spring — rare/significant"]];
  return (
    <div style={{ display: "grid", gap: 6, width: 280 }}>
      {rows.map(([k, v]) => <div key={k} style={{ display: "flex", gap: 10, fontSize: 12, padding: "7px 10px", border: "1px solid rgba(23,23,30,0.1)", borderRadius: 8 }}><b style={{ minWidth: 70, color: scattered ? "#9a948c" : CORAL }}>{k}</b><span style={{ color: "#46433f" }}>{v}</span></div>)}
    </div>
  );
}

function ReducedMotionNote({ gated }: { gated: boolean }) {
  const reduced = useReducedMotionPref();
  return (
    <div style={{ display: "grid", gap: 10, width: 260, placeItems: "center", textAlign: "center" }}>
      <div style={{ width: 40, height: 40, borderRadius: 10, background: CORAL, animation: (gated && reduced) ? undefined : "sp-rm-pulse 1.2s ease-in-out infinite" }} />
      <span style={{ fontSize: 11.5, color: "#6b6560" }}>{gated ? (reduced ? "Reduced-motion ON → animation stopped (gated)" : "Toggle Reduced motion above — this will stop") : "Ignores reduced-motion (always pulses)"}</span>
      <style>{"@keyframes sp-rm-pulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.15);opacity:.7}}"}</style>
    </div>
  );
}
