---
name: feedback-proper-version-first
description: "When flagging a \"quick version now, proper version later\" trade-off, default to ASKING whether the proper version is cheap enough to just do first — don't default to shipping the quick version"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 17f84605-b882-4d3c-a3a0-63eeb5f8f2dd
---

When proposing a "ship the quick/fragile version now, mention the proper fix as a follow-up risk" trade-off, **default to asking the user whether the proper version is cheap enough to just do upfront** before recommending the quick path.

**Why:** On 2026-05-22 the SP notification bell was shipped with fragile content-pattern matching on `OutboundMessage` rows, flagged as a follow-up risk. The user immediately came back and asked for the proper fix (a `Notification` table) — so the bell was effectively built twice in one session. Two arcs of work for what could have been one if the proper-version cost had been put on the table at the planning stage. The user said: *"Next time you flag 'quick version now, proper version later,' default to asking whether the proper version is cheap enough to just do first. Here it was."*

**How to apply:** During Plan phase, when you're about to recommend a fragile/temporary approach with "we can do the proper version later" in the Risks section, instead use AskUserQuestion to present both: (a) the quick fix with its known fragility, (b) the proper fix with its actual cost in files/time. Let them decide. The "proper version later" framing biases toward shipping the wrong thing first when the proper version was only marginally more work. Applies especially to schema decisions, notification/event systems, anything that other features will plug into.

Related: [[feedback-explain-first]]
