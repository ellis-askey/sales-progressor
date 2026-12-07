---
name: elevra-invite-direction
description: "Elevra's acquisition model — PTs invite clients, not clients find PTs. Confirmed 2026-07-20. Public coach profiles are secondary; free users stay free users."
metadata: 
  node_type: memory
  type: project
  originSessionId: 3d26f1eb-b31f-4eac-b068-ec07f34f2f56
---

**Direction:** Elevra's client acquisition flows PT → client. Personal trainers use Elevra to run their existing client relationships (offer, onboard, coach, invoice); clients arrive via an invite from their PT, not by browsing a coach directory.

**Confirmed:** 2026-07-20, during Sprint 2 close, when I asked about PB11 (no CTA when a coach hasn't set their public email address). Ellis chose Option A (leave the honest "no contact yet" fallback in place) with the explicit rationale: "we're not having clients find PT's yet, it's the other way around."

**Why this matters:** Kills a category of "should we build this?" proposals I might otherwise waste cycles on:
- A public coach directory / search / filter surface — not the model.
- "Contact this coach through Elevra" lead-gen from public profile visits — not the model.
- Marketing hooks aimed at prospective clients Googling for coaches — secondary. Sharing links (Slack / LinkedIn / etc) still matter for social proof + verification, but conversion is on the invite side.
- SEO / discoverability features around `/c/{slug}` — nice-to-have, not the acquisition engine.

**Free users:** stay free users. Not a self-service upsell path from public profile visitors right now.

**Where PT-side acquisition IS the focus:** invite flow (`/invite/{code}`, `AuthSignUpClient`, `OnboardingScreen`), coach's own client roster, in-Elevra chat as the primary handoff surface, "share your Elevra with clients" flows.

**How to apply:**
- When a proposal touches public profile pages, weight the impact through "does this help PTs feel proud sharing their Elevra with existing prospects?" — not "does this convert cold visitors?"
- Bugs that lock a real prospect out (like PB1's silent invite-code coercion) are still S1 — invites ARE the acquisition path.
- Cold-visitor UX polish on `/c/{slug}` is generally worth doing (looks professional when a coach shares the link) but shouldn't accrue expensive infrastructure (contact forms, lead-gen backends, booking calendars) until the direction changes.

**When this changes:** if Ellis says "we're opening the client-finds-PT direction", revisit PB11 (Bundle 25) and this note.
