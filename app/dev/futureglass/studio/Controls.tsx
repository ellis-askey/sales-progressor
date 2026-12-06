"use client";

// Controls.tsx — the control families: Buttons, Inputs & form controls, and
// Selection/toggle controls. Every specimen is the REAL primitive (primitives.tsx)
// in a realistic TSP context, with its lifecycle states. "Current" baselines are
// described honestly (the three button systems etc.) without being made to look
// worse than they are.

import { useState } from "react";
import { Plus, PaperPlaneTilt, DotsThree, MagnifyingGlass, Export, Trash, PencilSimple } from "@phosphor-icons/react";
import { SxButton, SxIconButton, SxField, SxInput, SxSwitch, SxCheckbox, SxRadio, SxSegmented, SxChip, SxMenu } from "./primitives";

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
            <SxIconButton size="sm" label="More"><DotsThree size={16} weight="bold" /></SxIconButton>
            <SxIconButton size="md" label="More"><DotsThree size={18} weight="bold" /></SxIconButton>
            <SxIconButton size="md" label="Edit" variant="tertiary"><PencilSimple size={16} /></SxIconButton>
            <SxIconButton size="md" label="Export" variant="tertiary"><Export size={16} /></SxIconButton>
            {/* split button: primary + menu */}
            <span style={{ display: "inline-flex" }}>
              <SxButton style={{ borderTopRightRadius: 0, borderBottomRightRadius: 0 }}>Reply</SxButton>
              <SxMenu trigger={() => <span className="sx-btn" style={{ borderTopLeftRadius: 0, borderBottomLeftRadius: 0, paddingLeft: 8, paddingRight: 8, marginLeft: 1 }}><DotsThree size={16} weight="bold" /></span>}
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
              <SxButton onRun={() => wait(1300, false)} variant="secondary">Sync now</SxButton>
              <div className="sx-use" style={{ marginTop: 8 }}>Fails — offers a retry in place.</div>
            </div>
          </Row>
        </div>
      </Group>

      <Group title="In a repeated list row" note="A coral fill repeated twenty times becomes wallpaper; repeated actions use a quiet text action, the primary stays for the one hero action.">
        <div className="sx-soft" style={{ overflow: "hidden" }}>
          {["8 Harbour View", "Flat 2, Elm House", "Rose Cottage"].map((a, i) => (
            <div key={a} className={i ? "sx-hair" : ""} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "11px var(--sp-card)" }}>
              <span className="sx-secondary" style={{ color: "var(--sx-text)" }}>{a}</span>
              <Row gap={8}><SxButton variant="text">Reply</SxButton><SxIconButton size="sm" label="More" variant="tertiary"><DotsThree size={15} weight="bold" /></SxIconButton></Row>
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
  const [price, setPrice] = useState("485,000");
  const [q, setQ] = useState("");
  const emailErr = email.length > 0 && !email.includes("@") ? "Enter a valid email address" : null;

  return (
    <div>
      <Group title="Field anatomy" note="Label, value, placeholder, helper and validation in one stable column. The message row reserves its line, so validation never pushes the form around.">
        <div className="sx-surface" style={{ padding: "var(--sp-card)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "var(--sp-group)" }}>
          <SxField label="Seller name" required help="As it should appear on the file."><SxInput value={name} onChange={setName} /></SxField>
          <SxField label="Email" required error={emailErr} help="We'll send the portal invite here."><SxInput value={email} onChange={setEmail} placeholder="name@example.com" invalid={!!emailErr} type="email" /></SxField>
          <SxField label="Agreed price" required><SxInput value={price} onChange={setPrice} prefix="£" /></SxField>
          <SxField label="Reference" optional help="Your internal file reference, if any."><SxInput value="SP-10428" readOnly /></SxField>
        </div>
      </Group>

      <Group title="Input states" note="Resting, hover, focus, typing, valid, invalid, disabled, read-only — one consistent focus ring (coral at low opacity) everywhere.">
        <div className="sx-surface" style={{ padding: "var(--sp-card)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--sp-group) var(--sp-gutter)" }}>
          <Specimen label="Resting"><SxInput value="" placeholder="Search sales" /></Specimen>
          <Specimen label="Populated"><SxInput value="14 Maple Court" /></Specimen>
          <Specimen label="Search (adornment)"><SxInput value={q} onChange={setQ} placeholder="Search" leftIcon={<MagnifyingGlass size={15} />} /></Specimen>
          <Specimen label="Invalid"><SxInput value="not-an-email" invalid /></Specimen>
          <Specimen label="Disabled"><SxInput value="Locked field" disabled /></Specimen>
          <Specimen label="Read-only"><SxInput value="SP-10428" readOnly /></Specimen>
        </div>
      </Group>

      <Group title="Textarea" note="Vertical resize only; grows without shifting the label.">
        <div className="sx-surface" style={{ padding: "var(--sp-card)", maxWidth: 460 }}>
          <SxField label="Note" optional help="Visible to your team, not the client.">
            <textarea className="sx-input sx-ta" defaultValue="Chased the seller's solicitor about the lease enquiries; expecting replies by Friday." />
          </SxField>
        </div>
      </Group>
    </div>
  );
}

function Specimen({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><div className="sx-meta" style={{ marginBottom: 7 }}>{label}</div>{children}</div>;
}

/* ════════════════════════════ SELECTION ════════════════════════════════════ */
export function SelectionSection() {
  const [seg, setSeg] = useState("balanced");
  const [tab, setTab] = useState("active");
  const [chips, setChips] = useState<string[]>(["At risk"]);
  const [sw1, setSw1] = useState(true);
  const [sw2, setSw2] = useState(false);
  const [cb, setCb] = useState<boolean[]>([true, false, false]);
  const [radio, setRadio] = useState("email");
  const allChecked = cb.every(Boolean); const someChecked = cb.some(Boolean);

  const toggleChip = (c: string) => setChips((s) => s.includes(c) ? s.filter((x) => x !== c) : [...s, c]);

  return (
    <div>
      <Group title="Segmented control" note="The selection indicator travels between options with object constancy — it never fades out and back in. Retargets mid-flight if you click fast.">
        <div className="sx-surface" style={{ padding: "var(--sp-card)", display: "flex", gap: "var(--sp-group)", flexWrap: "wrap", alignItems: "center" }}>
          <SxSegmented value={seg} onChange={setSeg} options={[{ value: "compact", label: "Compact" }, { value: "balanced", label: "Balanced" }, { value: "comfortable", label: "Comfortable" }]} />
          <SxSegmented value={tab} onChange={setTab} options={[{ value: "active", label: "Active" }, { value: "exchanged", label: "Exchanged" }, { value: "completed", label: "Completed" }]} />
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

      <Group title="Switches, checkboxes, radios" note="One switch, one checkbox, one radio — consolidating the several implementations in production. Checkbox covers unchecked / checked / indeterminate.">
        <div className="sx-surface" style={{ padding: "var(--sp-card)", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "var(--sp-group)" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-related)" }}>
            <div className="sx-meta">Switches</div>
            <SxSwitch checked={sw1} onChange={setSw1} label="Email updates" />
            <SxSwitch checked={sw2} onChange={setSw2} label="Push alerts" />
            <SxSwitch checked={false} onChange={() => {}} label="Disabled" disabled />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-related)" }}>
            <div className="sx-meta">Checkboxes</div>
            <SxCheckbox checked={allChecked} indeterminate={someChecked && !allChecked} onChange={(v) => setCb([v, v, v])} label={<span className="sx-strong">Select all parties</span>} />
            {["Seller", "Seller's solicitor", "Buyer's solicitor"].map((p, i) => (
              <SxCheckbox key={p} checked={cb[i]} onChange={(v) => setCb((s) => s.map((x, j) => j === i ? v : x))} label={p} />
            ))}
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
