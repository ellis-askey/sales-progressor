---
name: ""
metadata: 
  node_type: memory
  originSessionId: e5cb85e0-9804-4f38-bc09-9e2ef16a95a5
---

Goal: show clients "this stage usually takes ~X days" on the milestone journey.

Why the naive version failed: per-step averages were computed from `completedAt` (the click timestamp). Agents tick steps in batches / retrospectively, so ~16% of step-to-step gaps came out negative and many medians were 0 — not real elapsed time. `eventDate` (the real-world date field) exists and is fully wired, but was only populated ~10% of the time (~100% on the four `eventDateRequired` steps, ~0% elsewhere) because the confirm UI only *asked* on required steps.

Decision (2026-08-11): **Path B** — populate `eventDate` going forward, then average off it.

- **Part 1 — SHIPPED 2026-08-11** (commit 5e57b50, staging+master). `components/milestones/MilestoneRow.tsx`: every non-reconciliation step now surfaces the event-date picker on confirm, pre-filled to today for ordinary steps (required steps stay blank-and-must-fill; exchange/completion keep the reconciliation modal). Removed the redundant 2026-08-09 "Backdate" link.
- **Part 2 — NOT YET.** Showing clients per-stage timeframes must wait until `eventDate` coverage builds up across enough files over the coming months, and only for steps where the data is solid. Trustworthy "wait" steps even on old data: search results back ~20d, survey report ~13d, initial enquiries received ~14d.

Analysis was run against PROD (gmkfustgwipgihpmpjpr) read-only; 59 organic files (isMigrated excluded). See [[feedback_sales_prog_commit_sweep]] for the git flow used.
