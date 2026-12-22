"use client";

// Controls.tsx — the control families: Buttons, Inputs & form controls, and
// Selection/toggle controls. Every specimen is the REAL primitive (primitives.tsx)
// in a realistic TSP context, with its lifecycle states. "Current" baselines are
// described honestly (the three button systems etc.) without being made to look
// worse than they are.

import { useRef, useState } from "react";
import { Plus, PaperPlaneTilt, DotsThreeVertical, MagnifyingGlass, Export, PencilSimple } from "@phosphor-icons/react";
import { SxButton, SxIconButton, SxInput, SxFloatField, SxCheckbox, SxRadio, SxChip, SxMenu } from "./primitives";
// Reuse the REAL Future Glass controls (the travelling lens, physical switch,
// material checkbox) rather than re-implementing them. These are the vendored
// kit primitives from the top of /dev/futureglass. `color` takes a hex, not a var.
import { GlassTabs } from "../liquid-glass";
import { Switch as GlassSwitch } from "../liquid-glass/controls/Switch";
import { Checkbox as GlassCheckbox } from "../liquid-glass/controls/Checkbox";

const CORAL = "#FF6B4A";

function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: "var(--sp-group)" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: "var(--sp-related)", flexWrap: "wrap" }}>
        <span className="sx-card-t" style={{ fontSize: 14 }}>{title}</span>
        {note && <span className="sx-use">{note}</span>}
      </div>
      {children}
    </div>
  );
}
const Row = ({ children, gap = 12 }: { children: React.ReactNode; gap?: number }) =>
  <div style={{ display: "flex", flexWrap: "wrap", gap, alignItems: "center" }}>{children}</div>;

const wait = (ms: number, ok = true) => new Promise<boolean>((r) => setTimeout(() => r(ok), ms));

/* ════════════════════════════ BUTTONS ══════════════════════════════════════ */
export function ButtonsSection() {
  // deterministic retry demo: first attempt fails, the retry succeeds, then resets
  const attempt = useRef(0);
  return (
    <div>
      <Group title="Primary treatments" note="Five accessible routes to the one action. White-on-coral is kept only as the baseline it replaces — it measures 2.8:1.">
        <div className="sx-surface" style={{ padding: "var(--sp-card)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 14 }}>
          {[
            ["ink", "Neutral dark", "17:1 — the default primary"],
            ["raised", "Neutral elevated", "Lifts by material"],
            ["glass", "Glass", "Floating chrome only"],
            ["coral", "Coral · dark text", "6.3:1 — brand, accessible"],
            ["deep", "Deep coral · white", "5.1:1 — a warmer brand fill"],
            ["white", "Coral · white (baseline)", "2.8:1 — fails AA, not for adoption"],
          ].map(([t, label, note]) => (
            <div key={t}>
              <SxButton treatment={t} variant={t === "white" || t === "deep" || t === "coral" ? "primary" : "glass"} icon={<PaperPlaneTilt size={15} weight="fill" />}>Send update</SxButton>
              <div className="sx-body" style={{ fontWeight: 540, marginTop: 10 }}>{label}</div>
              <div className="sx-use" style={{ marginTop: 1 }}>{note}</div>
            </div>
          ))}
        </div>
      </Group>

      <Group title="Variants & hierarchy" note="Primary, secondary (outline), tertiary (quiet), text, destructive — at most one primary per view.">
        <div className="sx-surface" style={{ padding: "var(--sp-card)" }}>
          <Row>
            <SxButton>Primary</SxButton>
            <SxButton variant="secondary">Secondary</SxButton>
            <SxButton variant="tertiary">Tertiary</SxButton>
            <SxButton variant="text">Text action</SxButton>
            <SxButton variant="danger">Withdraw sale</SxButton>
            <SxButton disabled>Disabled</SxButton>
          </Row>
        </div>
      </Group>

      <Group title="Sizes & icons" note="sm for dense rows and toolbars, md default, lg for primary moments. Icon-only carries a label for assistive tech.">
        <div className="sx-surface" style={{ padding: "var(--sp-card)", display: "flex", flexDirection: "column", gap: "var(--sp-related)" }}>
          <Row>
            <SxButton size="sm" icon={<Plus size={14} weight="bold" />}>Add sale</SxButton>
            <SxButton size="md" icon={<Plus size={15} weight="bold" />}>Add sale</SxButton>
            <SxButton size="lg" icon={<Plus size={16} weight="bold" />}>Add sale</SxButton>
          </Row>
          <Row>
            <SxIconButton size="sm" label="More"><DotsThreeVertical size={16} weight="bold" /></SxIconButton>
            <SxIconButton size="md" label="More"><DotsThreeVertical size={18} weight="bold" /></SxIconButton>
            <SxIconButton size="md" label="Edit" variant="tertiary"><PencilSimple size={16} /></SxIconButton>
            <SxIconButton size="md" label="Export" variant="tertiary"><Export size={16} /></SxIconButton>
            {/* split button: primary + menu */}
            <span style={{ display: "inline-flex" }}>
              <SxButton style={{ borderTopRightRadius: 0, borderBottomRightRadius: 0 }}>Reply</SxButton>
              <SxMenu trigger={() => <span className="sx-btn sx-btn-pri" style={{ borderTopLeftRadius: 0, borderBottomLeftRadius: 0, paddingLeft: 8, paddingRight: 8, marginLeft: 1 }}><DotsThreeVertical size={16} weight="bold" /></span>}
                items={[{ label: "Reply all" }, { label: "Forward" }, { sep: true, label: "" }, { label: "Snooze" }]} />
            </span>
          </Row>
        </div>
      </Group>

      <Group title="Lifecycle: loading → success / error" note="The width is frozen before morphing, so neighbours never move. A second click while pending is ignored.">
        <div className="sx-surface" style={{ padding: "var(--sp-card)" }}>
          <Row gap={24}>
            <div>
              <SxButton onRun={() => wait(1300, true)} successLabel="Sent" icon={<PaperPlaneTilt size={15} weight="fill" />}>Send update</SxButton>
              <div className="sx-use" style={{ marginTop: 8 }}>Succeeds — label morphs to a tick.</div>
            </div>
            <div>
              <SxButton variant="secondary" errorLabel="Retry" successLabel="Synced"
                onRun={async () => { attempt.current += 1; await wait(1000); const ok = attempt.current >= 2; if (ok) attempt.current = 0; return ok; }}>Sync now</SxButton>
              <div className="sx-use" style={{ marginTop: 8 }}>First attempt fails, then becomes a working Retry that recovers.</div>
            </div>
          </Row>
        </div>
      </Group>

      <Group title="In a repeated list row" note="A coral fill repeated twenty times becomes wallpaper; repeated actions use a quiet text action, the primary stays for the one hero action.">
        <div className="sx-soft" style={{ overflow: "hidden" }}>
          {["8 Harbour View", "Flat 2, Elm House", "Rose Cottage"].map((a, i) => (
            <div key={a} className={i ? "sx-hair" : ""} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "11px var(--sp-card)" }}>
              <span className="sx-secondary" style={{ color: "var(--sx-text)" }}>{a}</span>
              <Row gap={8}><SxButton variant="text">Reply</SxButton><SxIconButton size="sm" label="More" variant="tertiary"><DotsThreeVertical size={15} weight="bold" /></SxIconButton></Row>
            </div>
          ))}
        </div>
      </Group>
    </div>
  );
}

/* ════════════════════════════ INPUTS ═══════════════════════════════════════ */
export function InputsSection() {
  const [name, setName] = useState("Sarah Mitchell");
  const [email, setEmail] = useState("");
  const [tel, setTel] = useState("");
  const [pw, setPw] = useState("");
  const [price, setPrice] = useState("485,000");
  const [num, setNum] = useState("");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("Chased the seller's solicitor about the lease enquiries; expecting replies by Friday.");
  const [q, setQ] = useState("");
  const emailErr = email.length > 0 && !email.includes("@") ? "Enter a valid email address" : null;

  return (
    <div>
      <Group title="Floating-label fields" note="The approved LabelInput behaviour: the title sits in the field and lifts onto the border on focus or when filled. The title IS the label. Focus a field to watch it lift. Required is a quiet neutral mark; optional a muted suffix — a required field is not an error.">
        <div className="sx-surface" style={{ padding: "calc(var(--sp-card) + 4px)", maxWidth: 760, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: "var(--sp-group) var(--sp-gutter)" }}>
          <SxFloatField label="Seller name" value={name} onChange={setName} required />
          <SxFloatField label="Email" type="email" value={email} onChange={setEmail} required error={emailErr} help="We'll send the portal invite here." />
          <SxFloatField label="Phone" type="tel" value={tel} onChange={setTel} optional />
          <SxFloatField label="Password" type="password" value={pw} onChange={setPw} required help="At least 8 characters." />
          <SxFloatField label="Agreed price" value={price} onChange={setPrice} prefix="£" required />
          <SxFloatField label="Bedrooms" type="number" value={num} onChange={setNum} optional />
          <SxFloatField label="Completion date" type="date" value={date} onChange={setDate} optional />
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center" }}>
            <div className="sx-meta" style={{ marginBottom: 5 }}>Search keeps its own model</div>
            <SxInput value={q} onChange={setQ} placeholder="Search sales" leftIcon={<MagnifyingGlass size={15} />} />
          </div>
        </div>
      </Group>

      <Group title="Adjacent spacing & states" note="Stacked fields keep a consistent, considered gap — the lifting label stays within the field box, so neighbours never shift. Resting, focus, invalid, disabled and read-only shown together.">
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "var(--sp-gutter)" }}>
          <div className="sx-surface" style={{ padding: "calc(var(--sp-card) + 2px)", display: "flex", flexDirection: "column", gap: "var(--sp-related)" }}>
            <SxFloatField label="Solicitor firm" value="Oakfield Legal" onChange={() => {}} required />
            <SxFloatField label="Reference" value="SP-10428" onChange={() => {}} readOnly optional />
            <SxFloatField label="Fee" value="" onChange={() => {}} prefix="£" disabled />
          </div>
          <div className="sx-surface" style={{ padding: "calc(var(--sp-card) + 2px)", display: "flex", flexDirection: "column", gap: "var(--sp-related)" }}>
            <SxFloatField label="Buyer email" type="email" value="not-an-email" onChange={() => {}} error="Enter a valid email address" required />
            <SxFloatField label="Notes to the team" value={note} onChange={setNote} optional multiline rows={3} help="Visible to your team, not the client." />
          </div>
        </div>
      </Group>
    </div>
  );
}

/* ════════════════════════════ SELECTION ════════════════════════════════════ */
export function SelectionSection() {
  const [seg, setSeg] = useState<"compact" | "balanced" | "comfortable">("balanced");
  const [tab, setTab] = useState<"active" | "exchanged" | "completed">("active");
  const [chips, setChips] = useState<string[]>(["At risk"]);
  const [sw1, setSw1] = useState(true);
  const [sw2, setSw2] = useState(false);
  const [cb, setCb] = useState<boolean[]>([true, false, false]);
  const [radio, setRadio] = useState("email");
  const allChecked = cb.every(Boolean); const someChecked = cb.some(Boolean);

  const toggleChip = (c: string) => setChips((s) => s.includes(c) ? s.filter((x) => x !== c) : [...s, c]);

  return (
    <div>
      <Group title="Segmented control — the travelling glass lens" note="Reuses the actual Future Glass lens (03 Tabs TRAVEL): real glass material, optical magnification, spring travel and mid-flight retargeting — not a white pill. Reduced effects falls back to the kit's CSS material.">
        <div className="sx-surface" style={{ padding: "var(--sp-card)", display: "flex", gap: "var(--sp-group)", flexWrap: "wrap", alignItems: "center" }}>
          <GlassTabs aria-label="Density" value={seg} onValueChange={setSeg} options={[{ value: "compact", label: "Compact" }, { value: "balanced", label: "Balanced" }, { value: "comfortable", label: "Comfortable" }]} />
          <GlassTabs aria-label="Status" value={tab} onValueChange={setTab} options={[{ value: "active", label: "Active" }, { value: "exchanged", label: "Exchanged" }, { value: "completed", label: "Completed" }]} />
        </div>
      </Group>

      <Group title="Filter chips" note="Multi-select; the active state is a coral-tinted surface + coral-ink label, not a loud fill.">
        <div className="sx-surface" style={{ padding: "var(--sp-card)" }}>
          <Row gap={8}>
            {["At risk", "Gone quiet", "Completing this week", "No solicitor", "On hold"].map((c) => (
              <SxChip key={c} active={chips.includes(c)} onClick={() => toggleChip(c)}>{c}</SxChip>
            ))}
          </Row>
        </div>
      </Group>

      <Group title="Switches, checkboxes, radios" note="The switch and checkbox reuse the real Future Glass physical controls (08 Switch FLIP + checkbox). Indeterminate uses the lightweight accessible variant where the glass primitive doesn't cover it; radios are the satisfactory existing treatment.">
        <div className="sx-surface" style={{ padding: "var(--sp-card)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: "var(--sp-group)" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-related)" }}>
            <div className="sx-meta">Switches — glass</div>
            <GlassSwitch checked={sw1} onChange={setSw1} label="Email updates" color={CORAL} />
            <GlassSwitch checked={sw2} onChange={setSw2} label="Push alerts" color={CORAL} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-related)" }}>
            <div className="sx-meta">Checkboxes — glass</div>
            {["Seller", "Seller's solicitor", "Buyer's solicitor"].map((p, i) => (
              <GlassCheckbox key={p} checked={cb[i]} onChange={(v) => setCb((s) => s.map((x, j) => j === i ? v : x))} label={p} color={CORAL} />
            ))}
            <div style={{ marginTop: 6 }}>
              <div className="sx-meta" style={{ marginBottom: 6 }}>Indeterminate (accessible variant)</div>
              <SxCheckbox checked={allChecked} indeterminate={someChecked && !allChecked} onChange={(v) => setCb([v, v, v])} label={<span className="sx-strong">Select all parties</span>} />
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-related)" }}>
            <div className="sx-meta">Radios — how to notify</div>
            {[["email", "Email"], ["sms", "Text message"], ["none", "Don't notify"]].map(([v, l]) => (
              <SxRadio key={v} selected={radio === v} onSelect={() => setRadio(v)} label={l} />
            ))}
          </div>
        </div>
      </Group>
    </div>
  );
}
