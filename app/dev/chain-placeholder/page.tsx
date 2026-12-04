"use client";

// THROWAWAY /dev PROTOTYPE (Law 22) — proposal for the chain "placeholder" node.
// Purpose: show how a "looking for a property" node should look + its logic, so it
// reads as a SEARCHING PARTY, not an empty property card (no fake address, no
// property milestones, no dropdown). Delete once the design is approved and ported
// into ChainMapPanel, or dropped.

import { useState } from "react";
import {
  MagnifyingGlass, Plus, PencilSimple, Phone, EnvelopeSimple, User, Note,
  ArrowRight, CheckCircle, DotsThree, HouseLine,
} from "@phosphor-icons/react";

// ── Design tokens local to the prototype ────────────────────────────────────
const CARD: React.CSSProperties = {
  border: "1px solid var(--agent-border-subtle)",
  borderRadius: 16,
  background: "var(--agent-surface)",
  boxShadow: "0 1px 2px rgba(var(--agent-shadow-rgb),0.06), 0 6px 18px rgba(var(--agent-shadow-rgb),0.07)",
  overflow: "hidden",
};
// The searching accent — a calm indigo/blue, deliberately NOT the property coral,
// so a placeholder reads as "different kind of thing" at a glance.
const ACCENT = "var(--agent-info)";
const ACCENT_WASH = "color-mix(in srgb, var(--agent-info) 10%, transparent)";

// ── Proceedability tags — the real signal on a searching party ───────────────
const SUGGESTED_TAGS = ["Chain-free", "Cash buyer", "Mortgage approved", "First-time buyer", "Sold STC", "Under offer elsewhere"];

// ── Search status — the little lifecycle that REPLACES property milestones ───
const STATUSES = ["Not yet looking", "Actively looking", "Viewing · offers out", "Found a property"] as const;
type SearchStatus = (typeof STATUSES)[number];

function StatusTrack({ value, onChange }: { value: SearchStatus; onChange: (s: SearchStatus) => void }) {
  const idx = STATUSES.indexOf(value);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 0 }}>
      {STATUSES.map((s, i) => {
        const done = i < idx;
        const now = i === idx;
        return (
          <div key={s} style={{ display: "flex", alignItems: "center", flex: i < STATUSES.length - 1 ? 1 : "0 0 auto", minWidth: 0 }}>
            <button
              type="button"
              onClick={() => onChange(s)}
              title={s}
              style={{
                display: "flex", flexDirection: "column", alignItems: "center", gap: 6, background: "none", border: "none",
                cursor: "pointer", padding: 0, flexShrink: 0, width: 92,
              }}
            >
              <span style={{
                width: 22, height: 22, borderRadius: "50%", display: "grid", placeItems: "center", flexShrink: 0,
                background: done ? ACCENT : now ? "var(--agent-surface)" : "var(--agent-surface)",
                border: now ? `2px solid ${ACCENT}` : done ? "none" : "1.5px solid var(--agent-border-default)",
                color: done ? "#fff" : now ? ACCENT : "var(--agent-text-muted)",
              }}>
                {done ? <CheckCircle size={14} weight="fill" /> : now ? <span style={{ width: 7, height: 7, borderRadius: "50%", background: ACCENT }} /> : null}
              </span>
              <span style={{ fontSize: 10.5, fontWeight: now ? 700 : 500, color: now ? ACCENT : done ? "var(--agent-text-secondary)" : "var(--agent-text-muted)", textAlign: "center", lineHeight: 1.25 }}>{s}</span>
            </button>
            {i < STATUSES.length - 1 && (
              <span style={{ flex: 1, height: 1.5, background: i < idx ? ACCENT : "var(--agent-border-default)", margin: "0 -8px", marginBottom: 22 }} />
            )}
          </div>
        );
      })}
    </div>
  );
}

function Pill({ label, onRemove }: { label: string; onRemove?: () => void }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11.5, fontWeight: 600, padding: "3px 4px 3px 10px", borderRadius: 999, background: "var(--agent-hover-shade)", color: "var(--agent-text-secondary)", border: "0.5px solid var(--agent-border-default)", whiteSpace: "nowrap" }}>
      {label}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={`Remove ${label}`} style={{ display: "grid", placeItems: "center", width: 16, height: 16, borderRadius: "50%", border: "none", background: "transparent", color: "var(--agent-text-muted)", cursor: "pointer" }}>×</button>
      )}
    </span>
  );
}

function SectionLabel({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
      <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--agent-text-muted)" }}>{children}</span>
      {action}
    </div>
  );
}

function AddLink({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12.5, fontWeight: 600, color: ACCENT, background: "none", border: "none", cursor: "pointer", padding: 0 }}>
      <Plus size={12} weight="bold" /> {children}
    </button>
  );
}

// ── The placeholder card ─────────────────────────────────────────────────────
function PlaceholderCard({ position }: { position: "top" | "bottom" }) {
  const [status, setStatus] = useState<SearchStatus>("Actively looking");
  const [tags, setTags] = useState<string[]>(["Chain-free", "Mortgage approved"]);
  const [notes, setNotes] = useState<{ date: string; body: string }[]>([
    { date: "4 Dec", body: "Viewing 3 this weekend — keen on one in Old Harlow. Will update Monday." },
    { date: "2 Dec", body: "AIP confirmed with Halifax, £480k. Ready to offer once they find the right place." },
  ]);
  const [brief, setBrief] = useState("Harlow & Old Harlow · up to £500k · 3-bed house · hoping to be in by spring");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");

  const found = status === "Found a property";

  return (
    <div style={CARD}>
      {/* A slim accent rail on the left edge so it's visibly a different kind of node. */}
      <div style={{ display: "flex" }}>
        <div style={{ width: 4, flexShrink: 0, background: `linear-gradient(180deg, ${ACCENT}, color-mix(in srgb, ${ACCENT} 55%, transparent))` }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          {/* Header */}
          <div style={{ display: "flex", alignItems: "flex-start", gap: 13, padding: "16px 16px 12px" }}>
            <span style={{ flexShrink: 0, width: 46, height: 46, borderRadius: 13, display: "grid", placeItems: "center", background: ACCENT_WASH, color: ACCENT, border: `1px solid color-mix(in srgb, ${ACCENT} 30%, transparent)` }}>
              <MagnifyingGlass size={22} weight="bold" />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 16, fontWeight: 700, color: "var(--agent-text-primary)", lineHeight: 1.25 }}>Mr &amp; Mrs Haque</span>
                <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase", color: ACCENT, background: ACCENT_WASH, padding: "2px 7px", borderRadius: 999 }}>Searching</span>
              </div>
              <div style={{ fontSize: 12.5, color: "var(--agent-text-muted)", marginTop: 2 }}>
                {position === "top" ? "Looking for their onward purchase" : "A buyer entering the chain · looking for a property"}
              </div>
            </div>
            <button type="button" aria-label="More" style={{ flexShrink: 0, width: 28, height: 28, borderRadius: 8, display: "grid", placeItems: "center", border: "none", background: "transparent", color: "var(--agent-text-muted)", cursor: "pointer" }}><DotsThree size={18} weight="bold" /></button>
          </div>

          {/* Search status track — replaces the property milestone steps */}
          <div style={{ padding: "6px 18px 16px" }}>
            <StatusTrack value={status} onChange={setStatus} />
          </div>

          <div style={{ height: 1, background: "var(--agent-border-subtle)", margin: "0 16px" }} />

          {/* Proceedability tags */}
          <div style={{ padding: "14px 16px 4px" }}>
            <SectionLabel action={<AddLink>Add tag</AddLink>}>How they&rsquo;re placed</SectionLabel>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {tags.map((t) => <Pill key={t} label={t} onRemove={() => setTags((p) => p.filter((x) => x !== t))} />)}
              {SUGGESTED_TAGS.filter((s) => !tags.includes(s)).slice(0, 2).map((s) => (
                <button key={s} type="button" onClick={() => setTags((p) => [...p, s])} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11.5, fontWeight: 600, padding: "3px 10px", borderRadius: 999, background: "transparent", color: "var(--agent-text-muted)", border: "1px dashed var(--agent-border-default)", cursor: "pointer", whiteSpace: "nowrap" }}>
                  <Plus size={10} weight="bold" /> {s}
                </button>
              ))}
            </div>
          </div>

          {/* Search brief */}
          <div style={{ padding: "16px 16px 4px" }}>
            <SectionLabel action={<button type="button" aria-label="Edit brief" style={{ border: "none", background: "transparent", color: "var(--agent-text-muted)", cursor: "pointer", display: "grid", placeItems: "center" }}><PencilSimple size={13} /></button>}>What they&rsquo;re after</SectionLabel>
            <p style={{ margin: 0, fontSize: 13, color: "var(--agent-text-secondary)", lineHeight: 1.5 }}>{brief}</p>
          </div>

          {/* Notes log — the heart of a searching party */}
          <div style={{ padding: "16px 16px 4px" }}>
            <SectionLabel action={!adding ? <AddLink onClick={() => setAdding(true)}>Add a note</AddLink> : undefined}>Search notes</SectionLabel>
            {adding && (
              <div style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 12 }}>
                <textarea autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Where are they up to? (e.g. 'viewed 2 today, offering on the Old Harlow one')"
                  style={{ flex: 1, minHeight: 56, resize: "vertical", borderRadius: 10, border: "1px solid var(--agent-border-default)", background: "var(--agent-surface-elevated)", padding: "9px 11px", fontSize: 13, color: "var(--agent-text-primary)", fontFamily: "inherit", lineHeight: 1.5 }} />
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <button type="button" onClick={() => { if (draft.trim()) { setNotes((p) => [{ date: "Today", body: draft.trim() }, ...p]); } setDraft(""); setAdding(false); }} style={{ padding: "7px 12px", borderRadius: 9, border: "none", background: ACCENT, color: "#fff", fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}>Save</button>
                  <button type="button" onClick={() => { setDraft(""); setAdding(false); }} style={{ padding: "7px 12px", borderRadius: 9, border: "1px solid var(--agent-border-default)", background: "transparent", color: "var(--agent-text-secondary)", fontSize: 12.5, cursor: "pointer" }}>Cancel</button>
                </div>
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
              {notes.map((n, i) => (
                <div key={i} style={{ display: "flex", gap: 12, padding: "10px 0", borderTop: i === 0 ? "none" : "1px solid var(--agent-border-subtle)" }}>
                  <span style={{ flexShrink: 0, width: 46, fontSize: 11, fontWeight: 700, color: "var(--agent-text-muted)", paddingTop: 1 }}>{n.date}</span>
                  <span style={{ fontSize: 13, color: "var(--agent-text-secondary)", lineHeight: 1.5 }}>{n.body}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Who to chase */}
          <div style={{ padding: "14px 16px 4px" }}>
            <SectionLabel>Who to chase for updates</SectionLabel>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "var(--agent-text-secondary)" }}><User size={13} /> Abdullah Haque</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "var(--agent-text-secondary)", fontVariantNumeric: "tabular-nums" }}><Phone size={13} /> 07534 632791</span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "var(--agent-text-secondary)" }}><EnvelopeSimple size={13} /> asim95@hotmail.co.uk</span>
            </div>
          </div>

          {/* Footer */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "16px", marginTop: 6, flexWrap: "wrap" }}>
            <span style={{ fontSize: 12, color: "var(--agent-text-muted)" }}>Last update 2 days ago</span>
            <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
              <button type="button" style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 13px", borderRadius: 10, border: "1px solid var(--agent-border-default)", background: "transparent", color: "var(--agent-text-primary)", fontSize: 12.5, fontWeight: 600, cursor: "pointer" }}><Note size={14} /> Chase for an update</button>
              <button type="button" style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 10, border: "none", background: found ? ACCENT : "color-mix(in srgb, var(--agent-info) 14%, transparent)", color: found ? "#fff" : ACCENT, fontSize: 12.5, fontWeight: 700, cursor: "pointer", transition: "background .2s ease" }}>
                <HouseLine size={15} weight="bold" /> They&rsquo;ve found a property <ArrowRight size={13} weight="bold" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Fresh state (just clicked "+ Add placeholder") ───────────────────────────
function FreshPlaceholderCard() {
  return (
    <div style={CARD}>
      <div style={{ display: "flex" }}>
        <div style={{ width: 4, flexShrink: 0, background: `linear-gradient(180deg, ${ACCENT}, color-mix(in srgb, ${ACCENT} 55%, transparent))` }} />
        <div style={{ flex: 1, minWidth: 0, padding: "16px" }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 13 }}>
            <span style={{ flexShrink: 0, width: 46, height: 46, borderRadius: 13, display: "grid", placeItems: "center", background: ACCENT_WASH, color: ACCENT, border: `1px solid color-mix(in srgb, ${ACCENT} 30%, transparent)` }}>
              <MagnifyingGlass size={22} weight="bold" />
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <span style={{ fontSize: 16, fontWeight: 700, color: "var(--agent-text-primary)" }}>Looking for a property</span>
              <div style={{ fontSize: 12.5, color: "var(--agent-text-muted)", marginTop: 2 }}>Not found yet — add what you know as you hear it.</div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 18, paddingLeft: 59 }}>
            <AddLink>Name the party (and who to chase)</AddLink>
            <div>
              <div style={{ fontSize: 11.5, color: "var(--agent-text-muted)", marginBottom: 7 }}>How are they placed?</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {SUGGESTED_TAGS.map((s) => (
                  <span key={s} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11.5, fontWeight: 600, padding: "3px 10px", borderRadius: 999, background: "transparent", color: "var(--agent-text-muted)", border: "1px dashed var(--agent-border-default)", cursor: "pointer" }}><Plus size={10} weight="bold" /> {s}</span>
                ))}
              </div>
            </div>
            <AddLink>Add a note about their search</AddLink>
            <AddLink>Set what they&rsquo;re after (area, budget, type)</AddLink>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ChainPlaceholderPrototype() {
  const [pos, setPos] = useState<"top" | "bottom">("top");
  return (
    <div style={{ minHeight: "100vh", background: "var(--agent-app-bg, #faf7f4)", padding: "40px 24px 80px" }}>
      <div style={{ maxWidth: 680, margin: "0 auto" }}>
        <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: ACCENT, margin: "0 0 8px" }}>Prototype · chain placeholder</p>
        <h1 style={{ fontSize: 26, fontWeight: 800, color: "var(--agent-text-primary)", margin: "0 0 12px", letterSpacing: "-0.01em" }}>A placeholder is a searching party, not a property.</h1>
        <p style={{ fontSize: 14.5, color: "var(--agent-text-secondary)", lineHeight: 1.6, margin: "0 0 10px" }}>
          When an agent adds a placeholder (at the top or bottom of the chain), they&rsquo;re noting a buyer who is <strong>looking</strong> — not a property. So it drops the property furniture (photo, address, milestone steps, the add-details dropdown) and answers the only questions that matter about someone searching:
        </p>
        <ul style={{ fontSize: 13.5, color: "var(--agent-text-secondary)", lineHeight: 1.7, margin: "0 0 26px", paddingLeft: 20 }}>
          <li><strong>How placed are they?</strong> — proceedability tags (chain-free, cash, mortgage approved, FTB, sold STC).</li>
          <li><strong>Where are they up to?</strong> — a search status, not property milestones.</li>
          <li><strong>What are they after?</strong> — a light brief (area · budget · type · timeline).</li>
          <li><strong>What&rsquo;s happening?</strong> — a dated notes log (the heart of it).</li>
          <li><strong>Who do I chase?</strong> — a contact + last-heard + a chase button.</li>
          <li><strong>When they find one</strong> → one action turns it into a real property node.</li>
        </ul>

        {/* Position toggle (top vs bottom of chain — same card, different subtitle) */}
        <div style={{ display: "inline-flex", gap: 2, padding: 3, borderRadius: 11, background: "var(--agent-hover-shade)", marginBottom: 16 }}>
          {(["top", "bottom"] as const).map((p) => (
            <button key={p} type="button" onClick={() => setPos(p)} style={{ padding: "6px 14px", borderRadius: 8, border: "none", background: pos === p ? "var(--agent-surface)" : "transparent", color: pos === p ? "var(--agent-text-primary)" : "var(--agent-text-muted)", fontSize: 12.5, fontWeight: 600, cursor: "pointer", boxShadow: pos === p ? "0 1px 3px rgba(0,0,0,0.08)" : "none" }}>
              {p === "top" ? "Top of chain (their onward)" : "Bottom of chain (new buyer)"}
            </button>
          ))}
        </div>

        <p style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--agent-text-muted)", margin: "10px 0 10px" }}>Worked example</p>
        <PlaceholderCard position={pos} />

        <p style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--agent-text-muted)", margin: "34px 0 10px" }}>Just created (empty state)</p>
        <FreshPlaceholderCard />

        <p style={{ fontSize: 12.5, color: "var(--agent-text-muted)", lineHeight: 1.6, margin: "28px 0 0" }}>
          Try it: click the status steps, add/remove a tag, add a note. The &ldquo;They&rsquo;ve found a property&rdquo; action is where it converts into a normal chain property node — carrying its tags + notes across.
        </p>
      </div>
    </div>
  );
}
