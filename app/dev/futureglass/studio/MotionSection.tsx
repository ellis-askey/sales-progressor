"use client";

// MotionSection.tsx — the canonical motion vocabulary (the centre of the
// exercise) and the interruption playground. The vocabulary builds on what's
// already in the codebase (lib/motion-tokens.ts, design/tokens.ts, the spring
// physics lib, use-reduced-motion) — the recommendation is to ADOPT one source
// app-wide, not invent a new one. Each primitive is shown live and documented
// with its contract; the playground proves the system stays stable when the user
// interrupts, which is where motion quality really shows.

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowsClockwise, Plus } from "@phosphor-icons/react";
import { MOTION_CATALOGUE, SPRING, DUR, EASE } from "./motion";
import { SxButton, SxMenu, SxTooltip, useStudio } from "./primitives";
import { GlassTabs } from "../liquid-glass";

function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: "var(--sp-group)" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: "var(--sp-related)", flexWrap: "wrap" }}>
        <span className="sx-card-t" style={{ fontSize: 14 }}>{title}</span>{note && <span className="sx-use">{note}</span>}
      </div>
      {children}
    </div>
  );
}

export function MotionSection() {
  const { motion: ml } = useStudio();
  const [seg, setSeg] = useState<"a" | "b" | "c">("b");
  const [items, setItems] = useState(["Rose Cottage", "8 Harbour View", "14 Maple Court", "Flat 2, Elm House"]);
  const [listKey, setListKey] = useState(0);

  const shuffle = () => setItems((s) => [...s].sort(() => Math.random() - 0.5));

  return (
    <div>
      <Group title="The vocabulary" note="Named by role, built on the existing motion tokens. Each has one job, a defined timing, and a reduced-motion fallback. Don't pick a duration — pick a role.">
        <div className="sx-surface" style={{ padding: 0, overflow: "hidden" }}>
          <div style={{ overflowX: "auto" }}>
            <table className="sx-table" style={{ minWidth: 720 }}>
              <thead><tr><th>Primitive</th><th>Purpose</th><th>Timing</th><th>Interruptible</th><th>Affects layout</th><th>Reduced motion</th></tr></thead>
              <tbody>
                {MOTION_CATALOGUE.map((m) => (
                  <tr key={m.name}>
                    <td style={{ fontWeight: 540, whiteSpace: "nowrap" }}>{m.name}</td>
                    <td><span className="sx-secondary">{m.purpose}</span></td>
                    <td><span className="sx-tok">{m.timing}</span></td>
                    <td><span style={{ color: m.interruptible ? "var(--sx-ok)" : "var(--sx-text-3)" }}>{m.interruptible ? "Yes" : "No"}</span></td>
                    <td><span style={{ color: m.layout ? "var(--sx-warn)" : "var(--sx-text-3)" }}>{m.layout ? "Yes" : "No"}</span></td>
                    <td><span className="sx-secondary">{m.reduced}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Group>

      <Group title="Live primitives" note="The same springs the components use. Press them, click fast, interrupt them.">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 14 }}>
          <Demo label="Press response"><SxButton>Press me</SxButton><span className="sx-use">Width-aware inward scale, spring-settled.</span></Demo>
          <Demo label="Active indicator — glass lens"><GlassTabs aria-label="Range" value={seg} onValueChange={setSeg} options={[{ value: "a", label: "Day" }, { value: "b", label: "Week" }, { value: "c", label: "Month" }]} /><span className="sx-use">The real travelling glass lens; retargets mid-flight.</span></Demo>
          <Demo label="Surface from trigger"><SxMenu trigger={() => <span className="sx-btn sx-btn-sec">Open menu</span>} items={[{ label: "First" }, { label: "Second" }, { label: "Third" }]} /><span className="sx-use">Grows from its corner; collapses back.</span></Demo>
          <Demo label="Success morph"><SxButton onRun={() => new Promise((r) => setTimeout(() => r(true), 1100))} successLabel="Saved">Save</SxButton><span className="sx-use">Label becomes the confirmation in place.</span></Demo>
        </div>
      </Group>

      <Group title="Staggered appearance & layout reorder" note="Entrance arrives in order; reordering moves rows to new positions instead of teleporting. Both retarget to the latest intent.">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 14 }}>
          <div className="sx-surface" style={{ padding: "var(--sp-card)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <span className="sx-meta">Staggered entrance</span>
              <button className="sx-btn sx-btn-sec" data-size="sm" onClick={() => setListKey((k) => k + 1)}><Plus size={13} weight="bold" /> Replay</button>
            </div>
            <div key={listKey} style={{ display: "flex", flexDirection: "column", gap: 7 }}>
              {["On track", "Watch", "At risk", "Gone quiet"].map((s, i) => (
                <motion.div key={s} initial={ml === "reduced" ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: ml === "reduced" ? 0 : i * 0.028, duration: DUR.base, ease: EASE.out as number[] }}
                  className="sx-sunken" style={{ padding: "8px 11px" }}><span className="sx-secondary">{s}</span></motion.div>
              ))}
            </div>
          </div>
          <div className="sx-surface" style={{ padding: "var(--sp-card)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <span className="sx-meta">Layout reorder</span>
              <button className="sx-btn sx-btn-sec" data-size="sm" onClick={shuffle}><ArrowsClockwise size={13} weight="bold" /> Shuffle</button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
              {items.map((it) => (
                <motion.div key={it} layout transition={ml === "reduced" ? { duration: 0 } : SPRING.layout}
                  className="sx-sunken" style={{ padding: "8px 11px" }}><span className="sx-secondary" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", display: "block" }}>{it}</span></motion.div>
              ))}
            </div>
          </div>
        </div>
      </Group>

      <Group title="Interruption playground" note="Quality shows under interruption. Hammer these — the system should stay coherent: no accumulation, no flicker, no stuck states. User intent beats any unfinished animation.">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 14 }}>
          <Demo label="Rapid menu open/close"><SxMenu trigger={({ open }) => <span className="sx-btn sx-btn-sec">{open ? "Close" : "Open"} repeatedly</span>} items={[{ label: "Alpha" }, { label: "Beta" }, { label: "Gamma" }]} /></Demo>
          <Demo label="Rapid tab switching"><GlassTabs aria-label="Letters" value={seg} onValueChange={setSeg} options={[{ value: "a", label: "A" }, { value: "b", label: "B" }, { value: "c", label: "C" }]} /><span className="sx-use">Click fast — the lens retargets, never restarts.</span></Demo>
          <Demo label="Adjacent tooltips"><div style={{ display: "flex", gap: 8 }}>{["Reply", "Snooze", "Open", "More"].map((t) => <SxTooltip key={t} label={t}><span className="sx-btn sx-btn-sec" data-size="sm">{t[0]}</span></SxTooltip>)}</div><span className="sx-use">Sweep across — one tooltip, re-pointed, no replay.</span></Demo>
          <Demo label="Reversible expand"><ReverseBox ml={ml} /></Demo>
        </div>
      </Group>
    </div>
  );
}

function Demo({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="sx-surface" style={{ padding: "var(--sp-card)", display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start" }}><span className="sx-meta">{label}</span>{children}</div>;
}

function ReverseBox({ ml }: { ml: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ width: "100%" }}>
      <button className="sx-btn sx-btn-sec" data-size="sm" onClick={() => setOpen((o) => !o)}>Toggle fast</button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={ml === "reduced" ? { duration: 0 } : { height: SPRING.layout, opacity: { duration: DUR.fast } }} style={{ overflow: "hidden" }}>
            <div className="sx-sunken" style={{ padding: 11, marginTop: 8 }}><span className="sx-secondary">Reverses from its current height — interrupt it and it springs back smoothly.</span></div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
