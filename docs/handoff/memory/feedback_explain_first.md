---
name: Explain Before AND After Implementing
description: User wants plain-English explanations both before edits AND in end-of-session reports — not jargon, file paths, or inspection checklists
type: feedback
originSessionId: eea090dd-3986-4b97-b980-f623a630c3f1
---
Before making any code changes, explain what you are going to do in plain English. Then implement it. Do not remove or rewrite existing working logic unless necessary.

**After** changes, write the report the same way: plain English, no jargon, no phase shorthand ("4A-4"), no dense technical terms ("HTML5 DnD", "Modal confirm", "inMonth guard"). Describe what the user will see, what changed for them, and why — as if explaining to a non-engineer who will be using the feature.

Inspection scripts / verification checklists are useful but they are NOT the explanation. They come AFTER the plain-English summary, not instead of it.

**Why:** User wants to stay in control and understand changes without translating jargon. Called out on 2026-06-08 after Phase 4A-4 ended with a terse, technical end-of-session report. The drift was gradual — from playbook-driven inspection scripts and macro-phase shorthand. User: "What happened to explaining everything in simple terms after changes and how did we lose that?"

**How to apply:**
- BEFORE: state the plan in plain language (what file, what change, why).
- DURING: keep edits tight; don't touch unrelated code.
- AFTER: lead with a plain-English description of what the user will see and what changed for them. Inspection script/file list comes second, clearly separated. If a sentence requires the user to know an internal term (phase number, library name, code pattern), rewrite it.
