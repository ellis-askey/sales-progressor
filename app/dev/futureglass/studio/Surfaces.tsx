"use client";

// Surfaces.tsx — Menus/Tooltips, Cards & Rows, Accordions, and the operational
// Table. Reuses realistic TSP content from the composition lab so comparisons
// stay honest. The Table mirrors production's real architecture (CSS layout +
// tabular numerals + distinct stage / health / action), not an oversized card list.

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CaretDown, CaretUp, DotsThreeVertical, Info, Check } from "@phosphor-icons/react";
import { PROPERTY as P, FILES, MILESTONES } from "../composition/comp-data";
import { SxButton, SxIconButton, SxMenu, SxTooltip, SxCheckbox } from "./primitives";
import { SPRING, DUR } from "./motion";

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

/* ════════════════════════════ MENUS / TOOLTIPS ═════════════════════════════ */
export function MenusSection() {
  return (
    <div>
      <Group title="Menu from a trigger" note="The surface grows from the corner nearest its trigger and collapses back toward it — you can see where it came from. Arrow keys, Enter, Escape, outside-click, focus returns to the trigger.">
        <div className="sx-surface" style={{ padding: "var(--sp-card)" }}>
          <div style={{ display: "flex", gap: 40, flexWrap: "wrap" }}>
            <SxMenu trigger={({ open }) => <span className="sx-btn sx-btn-sec">Actions <CaretDown size={13} weight="bold" style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 160ms" }} /></span>}
              items={[{ label: "Send update" }, { label: "Log a note" }, { label: "Reassign owner" }, { sep: true, label: "" }, { label: "Withdraw sale", danger: true }]} />
            <SxMenu trigger={() => <span className="sx-btn sx-btn-sec" data-icon="only"><DotsThreeVertical size={18} weight="bold" /></span>}
              items={[{ label: "Rename" }, { label: "Duplicate" }, { sep: true, label: "" }, { label: "Remove", danger: true }]} />
          </div>
        </div>
      </Group>

      <Group title="Tooltips" note="One open at a time: moving between adjacent controls re-points instantly instead of replaying. A short intent delay before the first appears, none between neighbours.">
        <div className="sx-surface" style={{ padding: "var(--sp-card)" }}>
          <div style={{ display: "flex", gap: 10 }}>
            {[["Bold", "⌘B"], ["Italic", "⌘I"], ["Underline", "⌘U"], ["Link", "⌘K"]].map(([a, k]) => (
              <SxTooltip key={a} label={`${a}  ${k}`}><span className="sx-btn sx-btn-sec" data-icon="only" aria-label={a}><span style={{ fontWeight: 700 }}>{a[0]}</span></span></SxTooltip>
            ))}
            <SxTooltip label="This sale is on hold, so chasing is paused"><span className="sx-btn sx-btn-ter" data-icon="only" aria-label="Why is this disabled"><Info size={16} /></span></SxTooltip>
          </div>
        </div>
      </Group>
    </div>
  );
}

/* ════════════════════════════ CARDS / ROWS ═════════════════════════════════ */
export function SurfacesSection() {
  const [selected, setSelected] = useState<string | null>("14 Maple Court");
  return (
    <div>
      <Group title="Information vs interactive" note="A static card has no hover; an interactive card gets a calm neutral wash and a press; a selectable card shows a persistent coral-tinted state. The user can tell which is which without guessing.">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 14 }}>
          <div className="sx-surface" style={{ padding: "var(--sp-card)" }}>
            <div className="sx-meta" style={{ marginBottom: 8 }}>Static information</div>
            <div className="sx-num sx-tnum">£485,000</div><div className="sx-secondary" style={{ marginTop: 3 }}>Agreed price</div>
          </div>
          <motion.div className="sx-soft" style={{ padding: "var(--sp-card)", cursor: "pointer" }} whileHover={{ y: -2 }} whileTap={{ scale: 0.99 }} transition={SPRING.press}>
            <div className="sx-meta" style={{ marginBottom: 8 }}>Interactive (opens the file)</div>
            <div className="sx-card-t">14 Maple Court</div><div className="sx-secondary" style={{ marginTop: 3 }}>Chelmsford · At exchange</div>
          </motion.div>
          {/* restrained selection: a subtle tonal lift + a clear coral check, not a heavy wash */}
          <div onClick={() => setSelected((s) => s ? null : "14 Maple Court")} className="sx-surface" style={{ padding: "var(--sp-card)", cursor: "pointer", background: selected ? "color-mix(in srgb, var(--coral) 4%, var(--sx-surface))" : undefined, borderColor: selected ? "color-mix(in srgb, var(--coral) 32%, transparent)" : undefined, transition: "background-color 140ms, border-color 140ms" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div className="sx-meta">Selectable</div>
              <span aria-hidden style={{ width: 18, height: 18, borderRadius: 999, display: "inline-flex", alignItems: "center", justifyContent: "center", background: selected ? "var(--coral)" : "transparent", border: selected ? "none" : "1.5px solid var(--sx-border)", color: "#211a12", transition: "all 140ms" }}>{selected && <Check size={12} weight="bold" />}</span>
            </div>
            <div className="sx-card-t" style={{ marginTop: 8 }}>14 Maple Court</div><div className="sx-secondary" style={{ marginTop: 3 }}>{selected ? "Selected" : "Tap to select"}</div>
          </div>
        </div>
      </Group>

      <Group title="List rows with revealed actions" note="Row actions appear on hover/focus but stay reachable by keyboard and on touch (they don't vanish entirely). The hover wash carries no colour.">
        <div className="sx-soft" style={{ overflow: "hidden" }}>
          {FILES.slice(0, 4).map((f, i) => <HoverRow key={f.address} f={f} first={i === 0} />)}
        </div>
      </Group>
    </div>
  );
}

function HoverRow({ f, first }: { f: { address: string; locality: string; stage: string; price: string }; first: boolean }) {
  const [hover, setHover] = useState(false);
  return (
    <div className={first ? "" : "sx-hair"} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      style={{ display: "flex", alignItems: "center", gap: 12, padding: "var(--sp-row) var(--sp-card)", background: hover ? "var(--sx-hover)" : "transparent", transition: "background-color 120ms" }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="sx-body" style={{ fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{f.address}</div>
        <div className="sx-meta" style={{ display: "flex", gap: 10 }}><span>{f.locality}</span><span style={{ opacity: 0.72 }}>{f.stage}</span></div>
      </div>
      <span className="sx-secondary sx-tnum" style={{ color: "var(--sx-text)" }}>{f.price}</span>
      {/* actions stay legible at rest (never disabled-looking) and keyboard-reachable;
          hover only adds the row wash + a quiet surface behind the actions */}
      <motion.div animate={{ backgroundColor: hover ? "var(--sx-sunken)" : "rgba(0,0,0,0)" }} transition={{ duration: DUR.fast }} style={{ display: "flex", gap: 6, borderRadius: 8, padding: "2px" }}>
        <SxButton variant="text">Reply</SxButton>
        <SxIconButton size="sm" variant="tertiary" label="More"><DotsThreeVertical size={15} weight="bold" /></SxIconButton>
      </motion.div>
    </div>
  );
}

/* ════════════════════════════ ACCORDION ════════════════════════════════════ */
export function AccordionSection() {
  const [open, setOpen] = useState<string | null>("Conveyancing");
  const groups = [
    { name: "Onboarding", items: ["Instruct your solicitor", "Receive memorandum of sale", "Complete ID & AML checks"] },
    { name: "Conveyancing", items: ["Searches ordered", "Initial enquiries raised", "All enquiries satisfied"] },
    { name: "Exchange & completion", items: ["Solicitor confirms ready to exchange", "Contracts exchanged", "Completion"] },
  ];
  return (
    <div>
      <Group title="Expandable milestone groups" note="Height springs open to make room; the chevron rotates with it; interrupting mid-animation reverses from the current height rather than snapping. One open at a time here, but multiple is supported.">
        <div className="sx-soft" style={{ overflow: "hidden" }}>
          {groups.map((g, i) => {
            const isOpen = open === g.name;
            return (
              <div key={g.name} className={i ? "sx-hair" : ""}>
                <button className="sx-focusable" onClick={() => setOpen(isOpen ? null : g.name)}
                  style={{ all: "unset", boxSizing: "border-box", cursor: "pointer", width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "var(--sp-row) var(--sp-card)" }}>
                  <span className="sx-card-t" style={{ fontSize: 14 }}>{g.name}</span>
                  <motion.span animate={{ rotate: isOpen ? 180 : 0 }} transition={SPRING.snappy} style={{ color: "var(--sx-text-3)", display: "inline-flex" }}><CaretDown size={15} weight="bold" /></motion.span>
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                      transition={{ height: SPRING.layout, opacity: { duration: DUR.fast } }} style={{ overflow: "hidden" }}>
                      <div style={{ padding: "0 var(--sp-card) var(--sp-card)", display: "flex", flexDirection: "column", gap: 9 }}>
                        {g.items.map((it) => (
                          <div key={it} style={{ display: "flex", alignItems: "center", gap: 9 }}>
                            <span className="sx-dot" style={{ background: "var(--sx-text-3)" }} /><span className="sx-secondary">{it}</span>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </Group>
    </div>
  );
}

/* ════════════════════════════ TABLE ════════════════════════════════════════ */
type SortKey = "address" | "stage" | "completion" | "price";
const STATE: Record<string, { s: string; sem: string }> = {
  "14 Maple Court": { s: "On track", sem: "ok" }, "8 Harbour View": { s: "Replies overdue", sem: "warn" },
  "Flat 2, Elm House": { s: "Awaiting replies", sem: "pend" }, "Rose Cottage": { s: "At risk", sem: "attn" },
  "27 Kingfisher Road": { s: "On track", sem: "ok" }, "The Old Granary, Mill Lane": { s: "Exchanged", sem: "ok" },
};
const semColor = (k: string) => k === "ok" ? "var(--sx-ok)" : k === "warn" ? "var(--sx-warn)" : k === "attn" ? "var(--sx-attn)" : k === "pend" ? "var(--sx-pend)" : "var(--sx-text-3)";

export function TableSection() {
  const [sort, setSort] = useState<{ k: SortKey; dir: 1 | -1 }>({ k: "price", dir: -1 });
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);

  const priceNum = (p: string) => parseInt(p.replace(/[£,]/g, ""), 10);
  const rows = [...FILES].sort((a, b) => {
    const dir = sort.dir;
    if (sort.k === "price") return (priceNum(a.price) - priceNum(b.price)) * dir;
    const av = a[sort.k] ?? ""; const bv = b[sort.k] ?? "";
    return av.localeCompare(bv) * dir;
  });
  const toggle = (addr: string) => setSel((s) => { const n = new Set(s); n.has(addr) ? n.delete(addr) : n.add(addr); return n; });
  const header = (k: SortKey, label: string, num?: boolean) => (
    <th data-num={num} onClick={() => setSort((s) => ({ k, dir: s.k === k ? (s.dir === 1 ? -1 : 1) : (num ? -1 : 1) }))}>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>{label}
        {sort.k === k && (sort.dir === 1 ? <CaretUp size={9} weight="fill" /> : <CaretDown size={9} weight="fill" />)}</span>
    </th>
  );

  return (
    <div>
      <Group title="Operational table" note="Dense, sortable, selectable, tabular figures. Stage, health and the outstanding action stay three distinct things. Click a header to sort; tick rows for the selection toolbar.">
        <div style={{ display: "flex", gap: 10, marginBottom: 10, flexWrap: "wrap", alignItems: "center" }}>
          <SxButton size="sm" variant="secondary" onRun={async () => { setLoading(true); await new Promise((r) => setTimeout(r, 1100)); setLoading(false); return true; }}>Refresh</SxButton>
          <AnimatePresence>
            {sel.size > 0 && (
              <motion.div initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -6 }}
                className="sx-soft" style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "4px 6px 4px 12px" }}>
                <span className="sx-secondary sx-tnum">{sel.size} selected</span>
                <SxButton size="sm" variant="tertiary">Send update</SxButton>
                <SxButton size="sm" variant="tertiary">Reassign</SxButton>
                <SxButton size="sm" variant="text" onRun={async () => { setSel(new Set()); return true; }}>Clear</SxButton>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="sx-soft" style={{ overflow: "hidden" }}>
          <div style={{ maxHeight: 340, overflow: "auto" }}>
            <table className="sx-table">
              <thead><tr>
                <th style={{ width: 40 }}></th>
                {header("address", "Property")}
                <th>Status</th>
                {header("stage", "Stage")}
                {header("completion", "Completion", true)}
                {header("price", "Price", true)}
              </tr></thead>
              <tbody>
                {loading
                  ? Array.from({ length: 6 }).map((_, i) => (
                    <tr key={i}><td></td><td><div className="sx-sk" style={{ height: 13, width: "70%" }} /></td><td><div className="sx-sk" style={{ height: 13, width: 70 }} /></td><td><div className="sx-sk" style={{ height: 13, width: 60 }} /></td><td data-num><div className="sx-sk" style={{ height: 13, width: 44, marginLeft: "auto" }} /></td><td data-num><div className="sx-sk" style={{ height: 13, width: 56, marginLeft: "auto" }} /></td></tr>
                  ))
                  : rows.map((f) => {
                    const st = STATE[f.address] ?? { s: "On track", sem: "ok" };
                    return (
                      <tr key={f.address} data-interactive data-selected={sel.has(f.address)}>
                        <td onClick={(e) => { e.stopPropagation(); toggle(f.address); }} style={{ cursor: "pointer" }}>
                          <SxCheckbox checked={sel.has(f.address)} onChange={() => toggle(f.address)} />
                        </td>
                        <td><div style={{ maxWidth: 200, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontWeight: 500 }}>{f.address}</div><div className="sx-meta">{f.locality}</div></td>
                        <td><span className="sx-status" style={{ color: semColor(st.sem) }}><span className="sx-dot" style={{ background: semColor(st.sem) }} /> {st.s}</span></td>
                        <td><span className="sx-secondary">{f.stage}</span></td>
                        <td data-num><span className="sx-secondary sx-tnum">{f.completion}</span></td>
                        <td data-num><span className="sx-tnum" style={{ fontWeight: 500 }}>{f.price}</span></td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      </Group>
    </div>
  );
}
