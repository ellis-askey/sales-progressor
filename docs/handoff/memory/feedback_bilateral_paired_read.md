---
name: feedback-bilateral-paired-read
description: "For Model B bilateral milestone pairs (VMx + PMy), always render both halves for the same recipient on dense shapes and check cross-milestone overlap before sign-off"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 17f84605-b882-4d3c-a3a0-63eeb5f8f2dd
---

When authoring any bilateral milestone pair (an issuing-side VMx with a paired receiving-side PMy that hands off to the same client recipient), the paragraph-redundancy check must be **cross-milestone, not just intra-milestone**. After authoring the issuing-side, render BOTH halves of the pair for the same recipient on the dense shapes (leasehold × cash_from_proceeds and leasehold × cash_buyer) and read them as the inbox sequence the client actually sees. Catch overlap before sign-off, not after.

**Why:** The PM7 spike couldn't surface this kind of seam because pairs don't co-fire until both halves are authored. Batch 3 (VM7) exposed it: VM7's purchaser hand-off nudge and PM7's purchaser acted-side ack both carried the pack-composition paragraph AND the funding tail. On default-direction journeys those two emails fire back-to-back at the same reader, so the buyer received the pack explainer twice and "your concurrent sale gates exchange" twice within minutes. That paragraph-level noise is exactly what the bilateral hand-off feature exists to prevent — the philosophy is "one baton-pass moment, one substantive moment, no duplication." Letting the redundancy ship would re-introduce the noise the feature was designed to eliminate.

**How to apply:** Bake this into the bilateral authoring loop for every remaining pair (the [[project-email-skeletons-model-b]] work currently has VM10/PM14, VM12/PM15, VM13/PM17, VM15/PM18 still to go). Steps:

1. Author the issuing-side VMx first. Render it.
2. Render its paired PMy (already authored or being authored alongside).
3. Side-by-side read for **the same recipient** in leasehold-CFP and leasehold-cash. The buyer-facing pair is the one to scrutinise; vendor-facing pairs follow the same logic.
4. Anywhere a paragraph theme appears in BOTH the nudge and the ack — pack composition, funding tail, leasehold framing, next-steps detail — the **nudge** sheds it and the **ack** keeps it. The nudge's job is baton-pass: opening + CTA + minimal shape-only flag. The ack carries substance.
5. Re-render. Confirm the sequence reads as two distinct moments, not two takes on the same paragraph.

Cap on densest shape for a hand-off nudge: 3–4 paragraphs. If the nudge is matching the ack's paragraph count, it's doing the ack's job.
