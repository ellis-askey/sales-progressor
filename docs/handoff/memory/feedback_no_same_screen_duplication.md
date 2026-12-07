---
name: no-same-screen-duplication
description: "When proposing or implementing a new UI surface, audit every other surface on the same screen for overlap and eliminate the duplication in the same change. Don't ship two surfaces showing the same data."
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 2540d28c-699a-4e54-97dd-f4fafe0a800b
---

When proposing a new card / banner / panel, ALWAYS check first whether the same data is already shown elsewhere on the same screen. If it is, the plan must include removing or relocating the existing duplicate in the same change. Two surfaces on one screen showing the same field is the user's explicit no-go.

**Why:** Caught this on Alex's "client goals and injuries" note (Cadence, 2026-06-20). I proposed a new card AND left the IntakePanel's Goals + Body+injuries sections intact, which would have rendered the same data twice on the same Overview tab. User pushed back: *"Make sure we don't end up with duplication in the same place... Make sure that's the case for anything moving forwards too. I want your best and optimised UX, I shouldn't have had to ask."*

**How to apply:**
- For any new UI surface, scan the current screen layout (hero, banners, cards, panels, tabs visible) for fields the new surface will show.
- For each overlap, decide: which surface should own it? The other surface drops that data in the same commit.
- "Link in to each other" is fine — e.g. a summary card showing a count, a detail panel showing the per-row breakdown. That's hierarchy, not duplication.
- Repeating the same string / chip / number in two visible places on one screen is duplication. Not okay.
- This is a USER-FACING UX rule, not a code-DRY rule — apply at the rendering layer, not at the data layer.

Apply this proactively in the propose-investigate-recommend loop with Alex's notes ([[card-review-process]]), and to all future feature work.
