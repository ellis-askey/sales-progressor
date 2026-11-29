# Confirmation system-effects — operational visibility + infrastructure cost (slice 3)

**Status:** Recorded for the future Admin Centre + release planning. No Admin-Centre UI is built in this slice (founder instruction). Dev-only; the mechanism is verified against the isolated dev DB.

The post-commit confirmation side effects of an MCP milestone confirmation are tracked in the `McpConfirmationEffect` ledger (one row per effect: `status` pending/done/failed, `attempts`, `claimed_at`, `claim_token`, `last_error`, `created_at`, `updated_at`). The data to surface all of the below already exists on that table + the `OutboundEmailQueue` notify rows — only the UI is deferred.

## 1. Future Admin-Centre operational surface (NOT built here)

The Admin Centre could eventually surface, read-only, from `McpConfirmationEffect` (+ the notify rows):

| Surface | Source |
|---|---|
| **Pending system effects** | `status='pending'` rows (count + list: sale, milestone, kind, attempts, age) |
| **Successfully processed effects** | `status='done'` rows (rate over time) |
| **Failed effects** (terminal) | `status='failed'` rows with `last_error` — the manual-recovery worklist |
| **Retry counts** | `attempts` per row (+ a histogram to spot a flapping effect) |
| **Oldest pending work** | `min(created_at) WHERE status='pending'` — the key health/lag metric (see cost §2) |
| **Last successful recovery sweep** | the drain already logs `[drain] MCP recovery sweep: …` when it does work; surface the last run + what it cleared |
| **Manual recovery opportunities** | a `failed` row is re-queueable by resetting it to `pending` (privileged action) once the underlying cause is fixed; a terminal client-notification failure links to the recipient so a human can send another way |

**Recommended first build (smallest):** a count + list of `failed` and of `pending older than N minutes`, since those are the only two states that need human attention. Everything else is informational.

## 2. Infrastructure cost assessment (current / 10× / 100×)

Two cost sources: (a) the **recovery sweep** added to the existing hourly drain, and (b) the **inline runner** per confirmation.

### (a) Recovery sweep — flat, negligible, does NOT scale with confirmation volume
Per existing hourly drain tick it runs exactly **two bounded, indexed queries**:
- `processConfirmationEffects({ limit: 25 })` — one `UPDATE … FOR UPDATE SKIP LOCKED` over the `(status, claimed_at, created_at)` index, claiming ≤25 pending/stale rows.
- `resolveHeldMilestoneNotifications(25)` — one indexed read of ≤25 held notify rows.

Because the **normal path processes effects inline immediately after each confirm**, the sweep's claim almost always returns **0 rows** — it only ever finds effects left by an *interrupted* inline run (rare). So its cost is **flat regardless of confirmation volume**:

| Scale | Sweep cost |
|---|---|
| **Current** (Boardwalk pilot, a few MCP confirms/day) | 2 bounded queries/tick ≈ 48 trivial queries/day; near-always 0 rows. Negligible. |
| **10×** (tens/day) | Identical — still ~0 rows swept (inline handles them). Negligible. |
| **100×** (hundreds–thousands/day) | Still flat *unless* interruptions become common. The fixed batch (25/tick → 600/day) would lag only under a pathological interrupted-inline rate; mitigation is to raise the batch limit or add a dedicated processor — **both need approval** (the no-new-cron / no-new-polling rule). Monitor **oldest-pending-age** (§1) as the trigger to revisit. |

### (b) Inline runner — per confirmation, ≈ the cost a UI confirm already incurs
Per MCP confirmation the inline runner does: 1 claim query + executes the applicable effects (chain-notification enqueue, onward cascade, celebration, CC event writes, the client notification). **This is the same work a TSP-UI confirmation already performs** — it is relocated to a durable post-commit runner, not net-new business load. So at 10×/100× the incremental infra cost over the equivalent volume of UI confirmations is the per-confirmation **ledger writes only** (~6 small rows), plus one claim query.

### Storage / retention (action before high volume)
- `McpConfirmationEffect`: ~6 rows/confirmation, terminal shortly after. Linear growth → needs a **retention/prune policy** (archive/delete `done` rows older than N days; keep `failed` until resolved). Same note as the I-4 audit table.
- `MILESTONE_CONFIRMATION` / `MCP_MILESTONE_NOTIFY` queue rows: already part of the existing outbound-queue growth; no new retention concern beyond what that queue already has.

### Load-test note
A formal load test (part of roadmap 08.07) should measure: inline-runner latency per confirm, sweep query time at a seeded backlog of 10k pending effects, and ledger growth, updating the baseline/10×/100× estimates with real numbers before release.

## 3. Deployment prerequisites (carried into completion item #10)
- `McpConfirmationEffect` + its grants/RLS must be folded into the real migration/schema-management process (staging-first, Law 3) — currently applied to the dev DB only.
- The privileged runner (`lib/services/mcp-confirm/**`) must run in an environment that can load the server-only confirmation chain (completion item #5 — the live MCP server runtime).
- A retention policy for the effect ledger (§2).
