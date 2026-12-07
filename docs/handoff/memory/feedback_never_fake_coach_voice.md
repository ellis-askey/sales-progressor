---
name: never-fake-coach-voice
description: "Never write attributed quotes (\"Coach says: ...\") with invented sentences. Real coach voice only surfaces when the coach has actually authored it."
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 87f36274-5f25-4ae4-a3fc-dd0983fe155d
---

Never put words in the coach's mouth. In Elevra (and any coach-mediated product) an attributed quote block like `Ellis says: "One number is noise. The line is the story."` reads to the client as their coach's actual voice, and inventing that sentence is dishonest UX even when the tone fits.

**Why:** Ellis caught this on the Progress-tab desktop aside on 2026-07-08. My first draft added ProgressAside coach-quote cards populated by hardcoded sentences. Fix was to remove them entirely, not swap the words.

**How to apply:**
- Only render attributed coach copy from a real per-coach source of truth (e.g. `CheckIn.coachResponse.text`, a `coach.progressPhotoTip` field they authored, a message from the thread).
- Educational / mechanic explainers are fine when framed as the product ("Elevra plots the numbers you log against time...") because the attribution is honest.
- If the UI wants coach voice for atmosphere, either build a real per-coach authoring surface first, or drop the section. Never inline placeholder quotes.
