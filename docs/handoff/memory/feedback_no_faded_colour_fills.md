---
name: feedback_no_faded_colour_fills
description: Never use faded/tinted colour wash as a background fill behind cards or surfaces
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 5222e7cf-28f8-480d-8634-71b068b8cda8
---

Ellis dislikes faded colour background fills — e.g. a coral-tinted wash behind an active/selected card. Said emphatically: "no faded colour background ever!"

**Why:** cheapens the look; the app identity is iridescence + glass (neutral surfaces), not tinted panels. See [[reference_app_light_look]].

**How to apply:** for active/selected/hover states use a **border, ring (inset box-shadow), or accent bar** — not a translucent colour fill behind the content. The shipped `stat-circle` icon gradients are a separate, pre-existing component (small icon chips) and are not what this is about; this rule targets large background fills behind cards/rows/surfaces. When tempted to tint a whole surface, reach for a ring/border instead.
