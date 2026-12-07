---
name: ""
metadata: 
  node_type: memory
  originSessionId: 4ee1519d-d6f7-4c61-b0d6-c20ed6d47340
---

When Ellis says "apply [component] to this card" / "reskin this card with [X]", the scope is the **whole card's visual coherence**, not only the named control. Bring every control in that card into ONE visual language built around that component:

- Match across the card: height, corner radius, border/fill, font size, label style (floating vs external eyebrow), placeholder style, spacing rhythm, and row alignment — across inputs, selects, dropdowns, checkboxes and buttons.
- **No mixing in one card:** never some-solid-fill/some-outline, mismatched radii, or different type sizes. Pick the treatment the new component implies and apply it to everything, including siblings I wasn't handed.
- Keep ALL behaviour, logic, validation, data and copy exactly — change only the skin. Light + dark both.
- Make the small consistency calls myself and apply them uniformly. Only pause to ask when a choice changes how the card is **used or read** — never for sizing/radius/fill details.
- Report what I re-skinned and anything I deliberately left.

**Why:** The whole app is already built — this is a re-skin / neaten-up pass. Doing only the literal control swap leaves incoherent cards (the exact defect: changed text size, changed radius, some filled some not) and forces Ellis to instruct every pixel, which takes forever.

**How to apply:** Treat every "apply input/component to card" request as a whole-card coherence job. See [[project-labelinput-rollout]], [[feedback-no-faded-colour-fills]], [[feedback-dev-preview-before-approval]], [[feedback-present-then-wait]].
