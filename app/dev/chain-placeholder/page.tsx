"use client";

// THROWAWAY /dev PROTOTYPE (Law 22) — proposal for the chain "placeholder" node.
// A "looking for a property" node reads as a SEARCHING PARTY, not a property card.
// Uses the real canonical components (TagInput + MorphConfirm, ContactAvatar /
// UserAvatar, arc Button) under the agent light theme (data-theme set on mount,
// since /dev sits outside the agent shell). Review locally; delete once approved +
// ported into ChainMapPanel, or dropped.

import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  MagnifyingGlass, Plus, PencilSimple, Phone, EnvelopeSimple, Note,
  ArrowRight, Check, DotsThreeVertical, HouseLine, X,
} from "@phosphor-icons/react";
import { TagInput } from "@/components/ui/TagInput";
import { MorphConfirm } from "@/components/chain/LinkCard";
import { ContactAvatar, UserAvatar } from "@/components/ui/Avatar";
import { Button } from "@/components/arc/button/button";

// Agent tokens with sensible fallbacks, so it renders whether or not every token
// resolves on /dev.
const T = {
  pageBg: "var(--agent-app-bg, #f5f2ec)",
  card: "var(--agent-surface, #ffffff)",
  borderSubtle: "var(--agent-border-subtle, #ece7e0)",
  border: "var(--agent-border-default, #ddd5cb)",
  textPrimary: "var(--agent-text-primary, #2a2420)",
  textSecondary: "var(--agent-text-secondary, #675d54)",
  textMuted: "var(--agent-text-muted, #a69c91)",
  hoverShade: "var(--agent-hover-shade, #f3efe9)",
  chipBg: "var(--agent-hover-shade, #f4f0ea)",
  accent: "var(--agent-coral-deep, #FF6B4A)",
  accentWash: "color-mix(in srgb, var(--agent-coral-deep, #FF6B4A) 12%, transparent)",
};

const SUGGESTED_TAGS = ["Chain-free", "Cash buyer", "Mortgage approved", "First-time buyer", "Sold STC", "Under offer elsewhere"];
const STATUSES = ["Not yet looking", "Actively looking", "Viewing · offers out", "Found a property"] as const;
type SearchStatus = (typeof STATUSES)[number];

const eyebrow: CSSProperties = { fontSize: 11.5, fontWeight: 600, letterSpacing: 0, color: T.textMuted, lineHeight: 1.2 };

// ── Search status track ──────────────────────────────────────────────────────
function StatusTrack({ value, onChange }: { value: SearchStatus; onChange: (s: SearchStatus) => void }) {
  const idx = STATUSES.indexOf(value);
  const [hover, setHover] = useState<number | null>(null);
  return (
    <div style={{ display: "flex", alignItems: "flex-start" }}>
      {STATUSES.map((s, i) => {
        const done = i < idx;
        const now = i === idx;
        const hot = hover === i;
        return (
          <div key={s} style={{ display: "flex", alignItems: "center", flex: i < STATUSES.length - 1 ? 1 : "0 0 auto", minWidth: 0 }}>
            <button type="button" onClick={() => onChange(s)} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover((h) => (h === i ? null : h))} title={s}
              style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 7, background: "none", border: "none", cursor: "pointer", padding: 0, flexShrink: 0, width: 96 }}>
              <span style={{
                width: 24, height: 24, borderRadius: "50%", display: "grid", placeItems: "center", flexShrink: 0, color: "#fff",
                background: done ? T.accent : "var(--agent-surface, #fff)",
                border: now ? `2px solid ${T.accent}` : done ? "none" : `1.5px solid ${hot ? T.accent : T.border}`,
                boxShadow: now ? `0 0 0 4px ${T.accentWash}` : "none",
                transition: "border-color .15s ease, box-shadow .15s ease, transform .15s ease",
                transform: hot && !now && !done ? "scale(1.08)" : "none",
              }}>
                {done ? <Check size={13} weight="bold" /> : now ? <span style={{ width: 8, height: 8, borderRadius: "50%", background: T.accent }} /> : hot ? <span style={{ width: 6, height: 6, borderRadius: "50%", background: T.accent }} /> : null}
              </span>
              <span style={{ fontSize: 10.5, fontWeight: now ? 700 : 500, color: now ? T.accent : (done || hot) ? T.textSecondary : T.textMuted, textAlign: "center", lineHeight: 1.25, transition: "color .15s ease" }}>{s}</span>
            </button>
            {i < STATUSES.length - 1 && (
              <span style={{ flex: 1, height: 2, borderRadius: 2, background: i < idx ? T.accent : T.borderSubtle, margin: "0 -6px", marginBottom: 24 }} />
            )}
          </div>
        );
      })}
    </div>
  );
}

function SectionLabel({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 9, minHeight: 20 }}>
      <span style={eyebrow}>{children}</span>
      {action}
    </div>
  );
}

// Canonical auth-page link: primary coral, darkening on hover.
function AddLink({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  const [h, setH] = useState(false);
  return (
    <button type="button" onClick={onClick} onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)}
      style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12.5, fontWeight: 600, color: h ? "#E55B3D" : "var(--agent-coral-deep, #FF6B4A)", background: "none", border: "none", cursor: "pointer", padding: 0, transition: "color .15s ease" }}>
      <Plus size={12} weight="bold" /> {children}
    </button>
  );
}

function Divider() { return <div style={{ height: 1, background: T.borderSubtle, margin: "4px 18px" }} />; }

function Chip({ label }: { label: string }) {
  return <span style={{ display: "inline-flex", alignItems: "center", minHeight: 28, boxSizing: "border-box", padding: "0 12px", borderRadius: 999, border: `1px solid ${T.border}`, background: T.chipBg, color: T.textPrimary, fontSize: 13, whiteSpace: "nowrap" }}>{label}</span>;
}

// ── Email modal (stands in for the compose modal in the prototype) ───────────
function EmailModal({ to, onClose }: { to: { name: string; email: string }; onClose: () => void }) {
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(20,14,10,0.42)", display: "grid", placeItems: "center", zIndex: 100, padding: 20 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: "min(520px, 100%)", background: T.card, borderRadius: 16, border: `1px solid ${T.borderSubtle}`, boxShadow: "0 20px 60px rgba(20,14,10,0.3)", overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 18px", borderBottom: `1px solid ${T.borderSubtle}` }}>
          <span style={{ fontSize: 15, fontWeight: 700, color: T.textPrimary }}>New email</span>
          <button type="button" onClick={onClose} aria-label="Close" style={{ border: "none", background: "transparent", color: T.textMuted, cursor: "pointer", display: "grid", placeItems: "center", width: 28, height: 28 }}><X size={16} weight="bold" /></button>
        </div>
        <div style={{ padding: 18 }}>
          <div style={{ fontSize: 13, color: T.textSecondary, marginBottom: 12 }}>To <strong style={{ color: T.textPrimary }}>{to.name}</strong> · {to.email}</div>
          <div style={{ height: 150, borderRadius: 12, border: `1px solid ${T.border}`, background: "var(--agent-surface-elevated, #fff)", display: "grid", placeItems: "center", color: T.textMuted, fontSize: 12.5 }}>The canonical email composer opens here</div>
        </div>
      </div>
    </div>
  );
}

// ── Worked example ───────────────────────────────────────────────────────────
function PlaceholderCard({ position }: { position: "top" | "bottom" }) {
  const [status, setStatus] = useState<SearchStatus>("Actively looking");
  const [savedTags, setSavedTags] = useState<string[]>(["Chain-free", "Mortgage approved"]);
  const [tagEditing, setTagEditing] = useState(false);
  const [tagDraft, setTagDraft] = useState<string[]>(savedTags);
  const tagsDirty = tagDraft.join("|") !== savedTags.join("|");
  const [notes, setNotes] = useState<{ author: string; date: string; body: string }[]>([
    { author: "Ellis Askey", date: "4 Dec", body: "Viewing 3 this weekend, keen on one in Old Harlow. Will update Monday." },
    { author: "Danny Bailey", date: "2 Dec", body: "AIP confirmed with Halifax, £480k. Ready to offer once they find the right place." },
  ]);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const noteRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (adding) noteRef.current?.focus(); }, [adding]);
  const [editingBrief, setEditingBrief] = useState(false);
  const [brief, setBrief] = useState("Harlow & Old Harlow · up to £500k · 3-bed house · hoping to be in by spring");
  const [emailTo, setEmailTo] = useState<{ name: string; email: string } | null>(null);
  const found = status === "Found a property";

  function openTags() { setTagDraft(savedTags); setTagEditing(true); }
  function closeTags() { setTagDraft(savedTags); setTagEditing(false); }
  function saveTags() { setSavedTags(tagDraft); setTagEditing(false); }

  return (
    <>
      <div style={{ borderRadius: 16, background: T.card, border: `1px solid ${T.borderSubtle}`, boxShadow: "0 1px 2px rgba(40,30,20,0.05), 0 8px 24px rgba(40,30,20,0.06)", overflow: "hidden" }}>
        {/* Header — bare search icon (no backer), name, no searching pill */}
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "16px 16px 12px" }}>
          <span style={{ flexShrink: 0, marginTop: 2, color: T.textSecondary }}><MagnifyingGlass size={26} weight="bold" /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <span style={{ fontSize: 16.5, fontWeight: 700, color: T.textPrimary, lineHeight: 1.25 }}>Mr &amp; Mrs Haque</span>
            <div style={{ fontSize: 12.5, color: T.textMuted, marginTop: 3 }}>
              {position === "top" ? "Looking for their onward purchase" : "A buyer entering the chain · looking for a property"}
            </div>
          </div>
          <button type="button" aria-label="More" style={{ flexShrink: 0, width: 28, height: 28, borderRadius: 8, display: "grid", placeItems: "center", border: "none", background: "transparent", color: T.textMuted, cursor: "pointer" }}><DotsThreeVertical size={18} weight="bold" /></button>
        </div>

        {/* Status track */}
        <div style={{ padding: "2px 18px 18px" }}><StatusTrack value={status} onChange={setStatus} /></div>
        <Divider />

        {/* Proceedability tags — "Add tag" opens the exact TagInput + morph editor */}
        <div style={{ padding: "16px 16px 6px" }}>
          <SectionLabel action={!tagEditing ? <AddLink onClick={openTags}>Add tag</AddLink> : undefined}>How they&rsquo;re placed</SectionLabel>
          {!tagEditing && savedTags.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
              {savedTags.map((t) => <Chip key={t} label={t} />)}
            </div>
          )}
          <div style={{ display: "grid", gridTemplateRows: tagEditing ? "1fr" : "0fr", transition: "grid-template-rows .32s cubic-bezier(.22,1,.36,1)" }}>
            <div style={{ overflow: "hidden", minHeight: 0, opacity: tagEditing ? 1 : 0, transition: "opacity .22s ease" }}>
              <div style={{ display: "flex", gap: 10, alignItems: "center", paddingBottom: 6 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <TagInput value={tagDraft} onValueChange={setTagDraft} placeholder="Add a tag (chain-free, cash buyer…)" />
                </div>
                <MorphConfirm mode={tagsDirty ? "save" : "cancel"} onSave={saveTags} onCancel={closeTags} />
              </div>
            </div>
          </div>
        </div>

        {/* Brief — editable */}
        <div style={{ padding: "16px 18px 6px" }}>
          <SectionLabel action={!editingBrief ? <button type="button" onClick={() => setEditingBrief(true)} aria-label="Edit brief" style={{ border: "none", background: "transparent", color: T.textMuted, cursor: "pointer", display: "grid", placeItems: "center" }}><PencilSimple size={14} /></button> : undefined}>What they&rsquo;re after</SectionLabel>
          {editingBrief ? (
            <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
              <textarea autoFocus value={brief} onChange={(e) => setBrief(e.target.value)} style={{ flex: 1, minHeight: 56, resize: "vertical", borderRadius: 10, border: `1px solid ${T.border}`, background: "var(--agent-surface-elevated, #fff)", padding: "9px 11px", fontSize: 13.5, color: T.textPrimary, fontFamily: "inherit", lineHeight: 1.5, outline: "none" }} />
              <Button variant="primary" size="sm" onClick={() => setEditingBrief(false)}>Save</Button>
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: 13.5, color: T.textSecondary, lineHeight: 1.5 }}>{brief}</p>
          )}
        </div>

        {/* Notes — each entry headed by who wrote it + the date (right-aligned) */}
        <div style={{ padding: "16px 18px 6px" }}>
          <SectionLabel action={!adding ? <AddLink onClick={() => setAdding(true)}>Add a note</AddLink> : undefined}>Search notes</SectionLabel>
          <div style={{ display: "grid", gridTemplateRows: adding ? "1fr" : "0fr", transition: "grid-template-rows .3s cubic-bezier(.22,1,.36,1)" }}>
            <div style={{ overflow: "hidden", minHeight: 0, opacity: adding ? 1 : 0, transition: "opacity .22s ease" }}>
              <div style={{ display: "flex", gap: 8, alignItems: "stretch", paddingBottom: 14 }}>
                <textarea ref={noteRef} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Where are they up to? (e.g. 'viewed 2 today, offering on the Old Harlow one')"
                  style={{ flex: 1, resize: "none", borderRadius: 10, border: `1px solid ${T.border}`, background: "var(--agent-surface-elevated, #fff)", padding: "9px 11px", fontSize: 13.5, color: T.textPrimary, fontFamily: "inherit", lineHeight: 1.5, outline: "none" }} />
                <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 8 }}>
                  <Button variant="primary" size="sm" onClick={() => { if (draft.trim()) setNotes((p) => [{ author: "Ellis Askey", date: "Today", body: draft.trim() }, ...p]); setDraft(""); setAdding(false); }}>Save</Button>
                  <Button variant="secondary" size="sm" onClick={() => { setDraft(""); setAdding(false); }}>Cancel</Button>
                </div>
              </div>
            </div>
          </div>
          <div>
            {notes.map((n, i) => (
              <div key={i} style={{ padding: "12px 0", borderTop: i === 0 ? "none" : `1px solid ${T.borderSubtle}` }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  <UserAvatar user={{ name: n.author, image: null }} size={20} />
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: T.textPrimary }}>{n.author}</span>
                  <span style={{ marginLeft: "auto", fontSize: 11.5, color: T.textMuted }}>{n.date}</span>
                </div>
                <p style={{ margin: 0, paddingLeft: 28, fontSize: 13.5, color: T.textSecondary, lineHeight: 1.5 }}>{n.body}</p>
              </div>
            ))}
          </div>
        </div>

        <Divider />

        {/* Who to chase — colour-coded ContactAvatar + clickable email */}
        <div style={{ padding: "16px 18px 6px" }}>
          <SectionLabel>Who to chase for updates</SectionLabel>
          <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
            <ContactAvatar contact={{ name: "Abdullah Haque", roleType: position === "top" ? "vendor" : "purchaser" }} size={34} sideTint={position === "top" ? "vendor" : "purchaser"} />
            <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: T.textPrimary }}>Abdullah Haque</span>
              <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                <a href="tel:07534632791" style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12.5, color: T.textSecondary, textDecoration: "none", fontVariantNumeric: "tabular-nums" }}><Phone size={13} color={T.textMuted} /> 07534 632791</a>
                <button type="button" onClick={() => setEmailTo({ name: "Abdullah Haque", email: "asim95@hotmail.co.uk" })} style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12.5, color: T.textSecondary, background: "none", border: "none", cursor: "pointer", padding: 0 }}><EnvelopeSimple size={13} color={T.textMuted} /> asim95@hotmail.co.uk</button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer — canonical secondary + primary (flat) */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "18px", marginTop: 8, flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, color: T.textMuted }}>Last update 2 days ago</span>
          <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <Button variant="secondary" size="sm"><Note size={15} /> Chase for an update</Button>
            <Button variant="primary" size="sm">{found ? "Add the property" : "They've found a property"} <ArrowRight size={13} weight="bold" /></Button>
          </div>
        </div>
      </div>
      {emailTo && <EmailModal to={emailTo} onClose={() => setEmailTo(null)} />}
    </>
  );
}

// ── Fresh state ──────────────────────────────────────────────────────────────
function FreshPlaceholderCard() {
  return (
    <div style={{ borderRadius: 16, background: T.card, border: `1px solid ${T.borderSubtle}`, boxShadow: "0 1px 2px rgba(40,30,20,0.05), 0 8px 24px rgba(40,30,20,0.06)", padding: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        <span style={{ flexShrink: 0, marginTop: 2, color: T.textSecondary }}><MagnifyingGlass size={26} weight="bold" /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <span style={{ fontSize: 16.5, fontWeight: 700, color: T.textPrimary }}>Looking for a property</span>
          <div style={{ fontSize: 12.5, color: T.textMuted, marginTop: 3 }}>Not found yet — add what you know as you hear it.</div>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 18, paddingLeft: 38 }}>
        <AddLink>Name the party (and who to chase)</AddLink>
        <div>
          <div style={{ fontSize: 11.5, fontWeight: 600, color: T.textMuted, marginBottom: 8 }}>How are they placed?</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
            {SUGGESTED_TAGS.map((s) => (
              <span key={s} style={{ display: "inline-flex", alignItems: "center", gap: 5, minHeight: 28, boxSizing: "border-box", fontSize: 12.5, fontWeight: 600, padding: "0 12px", borderRadius: 999, background: "transparent", color: T.textMuted, border: `1px dashed ${T.border}`, cursor: "pointer" }}><Plus size={11} weight="bold" /> {s}</span>
            ))}
          </div>
        </div>
        <AddLink>Add a note about their search</AddLink>
        <AddLink>Set what they&rsquo;re after (area, budget, type)</AddLink>
      </div>
    </div>
  );
}

export default function ChainPlaceholderPrototype() {
  const [pos, setPos] = useState<"top" | "bottom">("top");
  // /dev sits outside the agent shell — set the light theme so the --agent-* tokens
  // (and the canonical components) resolve, then restore on unmount.
  useEffect(() => {
    const html = document.documentElement;
    const prev = html.getAttribute("data-theme");
    html.setAttribute("data-theme", "light");
    return () => { if (prev) html.setAttribute("data-theme", prev); else html.removeAttribute("data-theme"); };
  }, []);

  const seg = (p: "top" | "bottom", label: string) => (
    <button type="button" onClick={() => setPos(p)} style={{ padding: "7px 15px", borderRadius: 9, border: "none", background: pos === p ? T.card : "transparent", color: pos === p ? T.textPrimary : T.textMuted, fontSize: 12.5, fontWeight: 600, cursor: "pointer", boxShadow: pos === p ? "0 1px 3px rgba(40,30,20,0.1)" : "none" }}>{label}</button>
  );
  return (
    <div style={{ minHeight: "100vh", background: T.pageBg, padding: "44px 24px 90px", fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" }}>
      <div style={{ maxWidth: 700, margin: "0 auto" }}>
        <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.09em", textTransform: "uppercase", color: T.accent, margin: "0 0 10px" }}>Prototype · chain placeholder</p>
        <h1 style={{ fontSize: 27, fontWeight: 800, color: T.textPrimary, margin: "0 0 14px", letterSpacing: "-0.015em", lineHeight: 1.2 }}>A placeholder is a searching party, not a property.</h1>
        <p style={{ fontSize: 14.5, color: T.textSecondary, lineHeight: 1.6, margin: "0 0 12px" }}>
          A placeholder (added at the top or bottom of the chain) is a buyer who is <strong style={{ color: T.textPrimary }}>looking</strong> — not a property. So it drops the property furniture and answers the only questions that matter about someone searching: how placed they are (tags), where they&rsquo;re up to (a search status, not milestones), what they&rsquo;re after, a dated notes log, and who to chase — with one action to convert it into a real property node when they find somewhere.
        </p>

        <div style={{ display: "inline-flex", gap: 3, padding: 3, borderRadius: 11, background: T.hoverShade, margin: "14px 0 18px" }}>
          {seg("top", "Top of chain (their onward)")}
          {seg("bottom", "Bottom of chain (new buyer)")}
        </div>

        <p style={{ ...eyebrow, textTransform: "uppercase", letterSpacing: "0.07em", fontWeight: 700, margin: "10px 0 12px" }}>Worked example</p>
        <PlaceholderCard position={pos} />

        <p style={{ ...eyebrow, textTransform: "uppercase", letterSpacing: "0.07em", fontWeight: 700, margin: "36px 0 12px" }}>Just created (empty state)</p>
        <FreshPlaceholderCard />
      </div>
    </div>
  );
}
