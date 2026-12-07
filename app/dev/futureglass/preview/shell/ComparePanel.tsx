"use client";

// ComparePanel — the §17 comparison tool. Available on request (from the review
// panel), not permanently consuming the workspace. It renders representative
// elements side by side: a clearly-labelled recreation of the CURRENT TSP
// treatment against the PROPOSED canonical component, on equivalent content and
// in the current theme. The baseline is an honest recreation (not an exaggerated
// strawman) of the legacy patterns the proposed system reconciles: the
// inaccessible white-on-coral primary, permanent external labels with a soft
// focus halo, heavier card borders and badge-heavy rows.

import { motion } from "motion/react";
import { X } from "@phosphor-icons/react";
import { usePreview } from "../state/preview-context";
import { SxButton, SxFloatField } from "../../studio/primitives";
import { PkThumb, PkPill, PkJourney, PxBtn } from "../kit/PageKit";

export function ComparePanel() {
  const p = usePreview();
  if (!p.compare) return null;

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 130, display: "grid", placeItems: "center", padding: 24 }}>
      <div onClick={() => p.setCompare(false)} style={{ position: "absolute", inset: 0, background: "var(--sx-scrim, rgba(10,8,6,0.5))", backdropFilter: "blur(2px)" }} />
      <motion.div
        className="sx" data-theme={p.theme} data-accent={p.accent === "ink" ? "neutral" : p.accent}
        initial={{ opacity: 0, scale: 0.98, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ duration: 0.2 }}
        style={{ position: "relative", width: "min(960px, 100%)", maxHeight: "86vh", overflow: "auto", background: "var(--sx-bg)", borderRadius: 20, border: "1px solid var(--sx-border)", boxShadow: "var(--sx-shadow-lg)", padding: 22 }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <h2 className="sx-page" style={{ fontSize: 20 }}>Compare with current TSP</h2>
          <button className="sx-focusable" onClick={() => p.setCompare(false)} aria-label="Close comparison" style={{ all: "unset", cursor: "pointer", padding: 6, borderRadius: 8, color: "var(--sx-text-2)" }}><X size={18} /></button>
        </div>
        <p className="sx-secondary" style={{ marginBottom: 18 }}>
          Equivalent content and theme. The left is a recreation of the current treatment; the right is the proposed canonical component.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18 }}>
          <Col tag="Current TSP (baseline recreation)" dot="var(--sx-text-3)">
            <Row label="Primary action">
              <button style={{ background: "#ff6b4a", color: "#fff", border: 0, borderRadius: 8, height: 36, padding: "0 16px", fontWeight: 600, fontSize: 13.5, cursor: "pointer" }}>Send update</button>
              <span className="sx-use" style={{ marginTop: 6 }}>White on original coral fails AA contrast.</span>
            </Row>
            <Row label="Input field">
              <div>
                <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--sx-text-2)", marginBottom: 6 }}>Buyer email</label>
                <input placeholder="name@example.com" style={{ width: "100%", height: 38, borderRadius: 8, border: "1px solid var(--sx-border)", padding: "0 12px", fontSize: 14, outline: "3px solid color-mix(in srgb, #ff6b4a 35%, transparent)", outlineOffset: 1, background: "var(--sx-surface)", color: "var(--sx-text)" }} />
                <span className="sx-use" style={{ marginTop: 6 }}>Permanent external label and a soft focus halo.</span>
              </div>
            </Row>
            <Row label="File row">
              <div style={{ display: "flex", gap: 10, alignItems: "center", padding: 12, borderRadius: 12, border: "1.5px solid var(--sx-border)", background: "var(--sx-surface)", boxShadow: "0 2px 8px rgba(0,0,0,0.08)" }}>
                <PkThumb hue={28} size={40} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--sx-text)" }}>14 Maple Court</div>
                  <div style={{ display: "flex", gap: 5, marginTop: 5, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 10.5, fontWeight: 700, background: "#ffe3dc", color: "#b23", borderRadius: 5, padding: "2px 6px" }}>EXCHANGE</span>
                    <span style={{ fontSize: 10.5, fontWeight: 700, background: "#e7f0ff", color: "#2f6cae", borderRadius: 5, padding: "2px 6px" }}>ON TRACK</span>
                    <span style={{ fontSize: 10.5, fontWeight: 700, background: "#eee", color: "#555", borderRadius: 5, padding: "2px 6px" }}>MORTGAGE</span>
                  </div>
                </div>
              </div>
              <span className="sx-use" style={{ marginTop: 6 }}>Heavier border, shadowed card, badge-heavy.</span>
            </Row>
          </Col>

          <Col tag="Proposed canonical" dot="var(--coral)">
            <Row label="Primary action">
              <SxButton onRun={() => new Promise((r) => setTimeout(() => r(true), 900))} successLabel="Sent">Send update</SxButton>
              <span className="sx-use" style={{ marginTop: 6 }}>Accessible primary (ink or AA coral), with the in-place success morph.</span>
            </Row>
            <Row label="Input field">
              <SxFloatField label="Buyer email" value="" type="email" />
              <span className="sx-use" style={{ marginTop: -8 }}>Floating label, crisp single-colour focus, no halo.</span>
            </Row>
            <Row label="File row">
              <div style={{ display: "flex", gap: 12, alignItems: "center", padding: "12px 14px", borderRadius: 12, border: "1px solid var(--sx-hair)", background: "var(--sx-surface)" }}>
                <PkThumb hue={28} size={40} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 540, color: "var(--sx-text)" }}>14 Maple Court</div>
                  <div style={{ fontSize: 12.5, color: "var(--sx-text-2)" }}>Confirm exchange date with both solicitors</div>
                </div>
                <div style={{ width: 90 }}><PkJourney progress={88} /></div>
                <PkPill tone="ok">On track</PkPill>
              </div>
              <span className="sx-use" style={{ marginTop: 6 }}>Hairline surface, next-step in plain words, one meaningful status.</span>
            </Row>
          </Col>
        </div>
      </motion.div>
    </div>
  );
}

function Col({ tag, dot, children }: { tag: string; dot: string; children: React.ReactNode }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, color: "var(--sx-text-2)", marginBottom: 12 }}>
        <span style={{ width: 8, height: 8, borderRadius: 999, background: dot }} /> {tag}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>{children}</div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="sx-meta" style={{ marginBottom: 8 }}>{label}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 2, alignItems: "flex-start" }}>{children}</div>
    </div>
  );
}
