"use client";

// Register.tsx — the design decision register + completeness report. Accounts for
// the full component inventory from the audit: what has a proposed demo here, what
// is recommended for RETENTION (an existing production primitive is already good),
// and what needs further work. Plus the carried-forward foundation and the
// genuinely OUTSTANDING decisions for review. Honest status labels throughout —
// nothing here is "approved".

type Status = "Provisional" | "Retain" | "Reconcile" | "Further work";
const dot: Record<Status, string> = { Provisional: "var(--sx-ok)", Retain: "var(--sx-info)", Reconcile: "var(--sx-warn)", "Further work": "var(--sx-text-3)" };

type Family = { name: string; status: Status; coverage: string; basis: string };
const FAMILIES: Family[] = [
  { name: "Buttons", status: "Provisional", coverage: "Full demo — 5 treatments, variants, sizes, icon/split, width-stable lifecycle + working retry + green success", basis: "Consolidate 3 systems onto arc.button; ink primary + accessible-coral; per-variant in-identity hover (no universal dark hover); success morphs green (SuccessButton)" },
  { name: "Inputs & fields", status: "Retain", coverage: "Floating-label demo — text/email/tel/password/number/currency/date/textarea + states", basis: "REUSES the approved LabelInput floating behaviour (label lifts on focus/value); crisp border focus, NO halo; required=quiet neutral mark, not red" },
  { name: "Selection / toggles", status: "Retain", coverage: "Reuses the REAL Future Glass controls — GlassTabs lens (03), glass Switch (08) + Checkbox; indeterminate = accessible variant; chips + radios", basis: "Reuse the vendored glass primitives, not approximations; retire the duplicate ui/* switches/segmented" },
  { name: "Menus / popovers", status: "Retain", coverage: "Demo of the choreography; recommend retaining production primitive", basis: "components/ui/Popover + useAnchoredPosition is already the one unified floating layer" },
  { name: "Tooltips", status: "Retain", coverage: "Demo — delay + singleton + re-point", basis: "Popover tooltip preset + InfoTip already singleton & touch-aware; keep" },
  { name: "Drawers / sheets / dialogs", status: "Reconcile", coverage: "Choreography demo only (did NOT build a competing drawer)", basis: "GlassDrawer is the migration-canonical surface (~52/53 migrated); reconcile with the Modal/Drawer spec & lock one timing" },
  { name: "Cards & rows", status: "Provisional", coverage: "Demo — static vs interactive vs selectable; row-action reveal", basis: "Establish the interactive-vs-static distinction + keyboard-reachable row actions" },
  { name: "Accordions / disclosure", status: "Provisional", coverage: "Demo — smooth height, reversible, chevron", basis: "One disclosure primitive; spring height, interrupt-safe" },
  { name: "Tables / data lists", status: "Provisional", coverage: "Demo — sort, select, toolbar, sticky header, truncation, skeleton", basis: "Keep production's grid + tabular-nums + distinct stage/health/action; formalise as one primitive" },
  { name: "Feedback / toasts", status: "Retain", coverage: "Demo — concurrent toasts, placement rules, undo", basis: "AgentToaster is solid; formalise the placement rules (button vs toast vs top bar)" },
  { name: "Inline alerts", status: "Retain", coverage: "Demo — bordered-not-washed, 4 kinds", basis: "InlineAlert already correct; fix its semantic hexes to the tokens" },
  { name: "Loading / skeletons", status: "Retain", coverage: "Demo — card/table skeleton, background refresh, progress", basis: "Skeleton primitive is good; standardise skeleton-mirrors-content + no-blank-refresh" },
  { name: "Motion system", status: "Provisional", coverage: "Full vocabulary + live primitives + interruption playground", basis: "Adopt ONE source (lib/motion-tokens) app-wide; many ui/* & CSS components ignore it today" },
  { name: "Iconography", status: "Reconcile", coverage: "Standards documented; not a separate demo", basis: "Two libraries split agent (Phosphor) vs command (lucide); set an IconContext default size/weight; apply the /dist/ssr rule by lint" },
  { name: "Nav & top bar", status: "Retain", coverage: "Standalone prototypes preserved earlier in this page", basis: "Reuse the existing nav & contextual top-bar labs; share tokens/motion/focus" },
  { name: "Date picker / combobox / multi-select", status: "Further work", coverage: "Not demoed here", basis: "Build on Popover/AnchoredPanel; Add-New-Sale's specialised inputs need their own pass" },
  { name: "File upload / FAB / contact & property selectors", status: "Further work", coverage: "Not demoed here", basis: "Specialised; depend on real data wiring — flagged for a follow-up lab" },
];

type Decision = { q: string; options: string; lean: string };
const DECISIONS: Decision[] = [
  { q: "Primary button: coral or ink?", options: "Coral gradient (agent-btn) vs ink slab (arc.button)", lean: "Ink by default — white-on-coral fails AA (2.8:1); keep an accessible coral (dark text, 6.3:1) for brand moments" },
  { q: "Drawer lineage: GlassDrawer or the Modal/Drawer spec?", options: "Both self-describe as canonical", lean: "GlassDrawer in practice (55+ consumers, migration ~complete); update the spec to match, don't rebuild" },
  { q: "Overlay timing: 240ms / 280ms / ~300ms?", options: "Shipped 240ms vs locked 280ms spring vs GlassDrawer ~300ms", lean: "Lock one spring (this lab uses the overlay spring); retire the 240ms outlier" },
  { q: "Icon library: Phosphor, lucide, or both?", options: "Phosphor (agent) + lucide (command/boardwalk)", lean: "Phosphor for the agent surfaces with an IconContext default; leave command as a separate surface decision" },
  { q: "SheetBand header vs frosted GlassDrawer header?", options: "Two live header treatments", lean: "Being reconciled in drawers-compare; pick the frosted header, retire the coral band" },
];

const RULES: [string, string][] = [
  ["Hover stays in identity", "A control's hover keeps its own look — a solid button tones subtly, an outline keeps its outline, a text action stays text, glass responds through material. Never an opaque dark hover background behind an arbitrary button."],
  ["Crisp focus, no halo", "Inputs express focus through a single crisp border colour plus the lifting label. Prohibited: diffuse outer glows, blurred rings, translucent 2–3px focus shadows, concentric decorative borders, generic ring utilities."],
  ["Required is not an error", "Required and optional use quiet neutral marks; error colours are reserved for genuine validation failures."],
  ["No decorative middle-dots", "Property metadata groups by whitespace and structure, not · separators."],
  ["No habitual uppercase eyebrows", "Labels are sentence-case; no uppercase kicker eyebrow over every section."],
  ["Reuse the real material", "Where an approved production, /dev/components or Future Glass primitive is stronger, reuse its actual implementation — never ship an ordinary approximation of it."],
];

const FOUNDATION = [
  ["Typography", "Geist; direction E with B's restraint; semantic roles; lighter numerals; simplified scale; strong secondary contrast"],
  ["Spacing", "Semantic spacing relationships, whitespace-first grouping, balanced default density with a compact variant"],
  ["Colour", "Refined warm neutrals; ink primary by default + accessible coral; coral kept as the signature; semantic set for real states"],
  ["Material", "Reuse Future Glass; expressive glass for floating chrome, stable surfaces for dense content; controlled opacity"],
  ["Motion", "One vocabulary built on lib/motion-tokens; role-named; interruptible springs; reduced-motion fallbacks"],
];

function Dot({ s }: { s: Status }) { return <span className="sx-dot" style={{ background: dot[s] }} />; }

export function Register() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-section)" }}>
      <div>
        <h4 className="sx-section" style={{ marginBottom: "var(--sp-related)" }}>Carried forward — the agreed foundation</h4>
        <div className="sx-surface" style={{ padding: "var(--sp-card)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "var(--sp-group) var(--sp-gutter)" }}>
          {FOUNDATION.map(([k, v]) => (<div key={k}><div className="sx-body" style={{ fontWeight: 560 }}>{k}</div><p className="sx-use" style={{ marginTop: 3 }}>{v}</p></div>))}
        </div>
      </div>

      <div>
        <h4 className="sx-section" style={{ marginBottom: "var(--sp-related)" }}>Completeness — component coverage</h4>
        <p className="sx-use" style={{ marginBottom: "var(--sp-related)", maxWidth: 640 }}>
          Every family from the audit is accounted for: a proposed demo, a recommendation to retain an existing primitive, a reconciliation to decide, or honestly flagged for further work. Status is colour- and word-coded.
        </p>
        <div className="sx-surface" style={{ padding: 0, overflow: "hidden" }}>
          <div style={{ overflowX: "auto" }}>
            <table className="sx-table" style={{ minWidth: 760 }}>
              <thead><tr><th>Family</th><th>Status</th><th>Coverage in this lab</th><th>Basis / recommendation</th></tr></thead>
              <tbody>
                {FAMILIES.map((f) => (
                  <tr key={f.name}>
                    <td style={{ fontWeight: 540, whiteSpace: "nowrap" }}>{f.name}</td>
                    <td><span className="sx-status"><Dot s={f.status} /> {f.status}</span></td>
                    <td><span className="sx-secondary">{f.coverage}</span></td>
                    <td><span className="sx-use">{f.basis}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: 10 }}>
          {(["Provisional", "Retain", "Reconcile", "Further work"] as Status[]).map((s) => (
            <span key={s} className="sx-status" style={{ color: "var(--sx-text-2)" }}><Dot s={s} /> {s === "Provisional" ? "Proposed demo (for review)" : s === "Retain" ? "Keep the existing primitive" : s === "Reconcile" ? "Decision needed" : "Not yet built"}</span>
          ))}
        </div>
      </div>

      <div>
        <h4 className="sx-section" style={{ marginBottom: "var(--sp-related)" }}>Design-system rules &amp; prohibitions</h4>
        <p className="sx-use" style={{ marginBottom: "var(--sp-related)", maxWidth: 640 }}>To eventually make the consistent implementation the easiest one. Not enforced in production yet — recorded here so the canonical system can encode them.</p>
        <div className="sx-surface" style={{ padding: "var(--sp-card)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "var(--sp-group) var(--sp-gutter)" }}>
          {RULES.map(([k, v]) => (<div key={k}><div className="sx-body" style={{ fontWeight: 560 }}>{k}</div><p className="sx-use" style={{ marginTop: 3 }}>{v}</p></div>))}
        </div>
      </div>

      <div>
        <h4 className="sx-section" style={{ marginBottom: "var(--sp-related)" }}>Outstanding decisions</h4>
        <div className="sx-surface" style={{ padding: "var(--sp-card)", display: "flex", flexDirection: "column", gap: "var(--sp-group)" }}>
          {DECISIONS.map((d) => (
            <div key={d.q}>
              <div className="sx-body" style={{ fontWeight: 560 }}>{d.q}</div>
              <p className="sx-use" style={{ marginTop: 2 }}><span className="sx-tok">Options</span> {d.options}</p>
              <p className="sx-secondary" style={{ marginTop: 3 }}><span style={{ color: "var(--coral-ink)", fontWeight: 540 }}>Lean</span> {d.lean}</p>
            </div>
          ))}
          <p className="sx-use" style={{ marginTop: 4, borderTop: "1px solid var(--sx-hair)", paddingTop: "var(--sp-related)" }}>
            None of this is approved. Everything is Explored or Provisionally preferred, pending your review. No production component, token, default, layout, workflow or permission was changed.
          </p>
        </div>
      </div>
    </div>
  );
}
