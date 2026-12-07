---
name: reference_tsp_colour_audit
description: "TSP colour-usage audit findings (coral overuse quantified, fractured semantics, two button systems) + the provisional /dev/futureglass colour direction"
metadata: 
  node_type: memory
  type: reference
  originSessionId: 33b8f266-dc83-4eb4-9795-a8525c5aae90
---

Durable findings from a full colour audit of the live app (2026-12-06), done to
inform the `/dev/futureglass` "Colour, contrast & semantic states" lab. These are
codebase facts, not the lab's design — reuse them for any real colour work.

**Coral is overused as ink, not as an action signal.** ~457 inline
`color: var(--agent-coral*)` on text/icons across ~192 component files vs ~30
actual filled-button uses — roughly 90% of coral is "paint this text/icon", 10%
is a real action. Every section header gets a coral icon (`SectionHeader.tsx:16`
hard-codes `--agent-coral-deep`); read-only values/numbers are coral; toggles/
switches/segmented-thumbs go coral when "on", so a settings screen reads as many
primaries.

**Two competing primary-button systems disagree on whether coral = primary:**
`app/agent/styles/agent-system.css:810` `.agent-btn-primary` is a coral gradient;
`components/arc/button/button.module.css:48` Arc `primary` is ink-on-slab, coral
reserved for `.outline`. The app is mid-migration toward ink primary.

**Semantic colours are fractured.** Canonical (`design/tokens.ts:51-54`):
success `#1F8A4A`, warning `#C97D1A`, danger `#C73E3E`, info `#3D7AB8`. In the wild:
7+ distinct "success" greens (`#15803d #16a34a #10b981 #047857 #059669 #2F9E6B`…),
`var(--agent-success)` handed 4 different fallback hexes; danger/warning/info the
same; even the shared `components/ui/InlineAlert.tsx` ships hexes that don't match
the tokens it claims to. A canonical token set with no arbitrary fallbacks is the
fix (lab section 15).

**WCAG reality (measured):** white-on-coral ≈ 2.8:1 and coral body text ≈ 2.7:1
both FAIL AA. So coral cannot safely be a button fill or a link/text colour — it
works as a brand mark, large accent and marker only.

**Provisional colour direction (E, for review — NOT prod-approved):** coral stays
the signature (brand mark, active-nav indicator, focus ring, urgent "needs you"
accents, and a darkened coral-ink for the occasional link), but the primary action
goes **neutral-dark (ink)** so its label clears AA. Refined warm neutrals carry the
hierarchy; one coordinated success/watch/risk/info/hold semantic set; states are
communicated by icon + label + optional tint, never colour alone. Real status
vocabulary to use (from the app): On track / Watch / At risk / Gone quiet /
On hold / Exchanged / Completed / Withdrawn; reminders Due today / Overdue /
Escalated; enquiries Awaiting replies / Being reviewed / Replies overdue.

Related: [[reference_futureglass_design_direction]] (type + composition),
[[reference_app_light_look]] (iridescent glass, coral is theme-variable),
[[reference_nextfont_client_graph_turbopack]].
