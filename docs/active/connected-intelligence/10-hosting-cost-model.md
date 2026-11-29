# 10 — Hosting comparison & cost model

**Deliverable 8.** Consistent, transparent cost at current pilot / 10× / 100×, with incremental **gateway hosting** separated from **downstream** increases in existing infrastructure. No capacity/vendor purchase is recommended without demonstrated need + alternatives.

> **Correction demanded by the founder, applied:** the playbook's ~$12.40 figure assumed **10,000 active staff** (≈22M requests/month), **not 1,000**. It is **not** reused. All figures below are recalculated from stated assumptions. These are planning estimates, **not** a benchmark or a commitment; they must be validated by the Phase-08 load test (08.07) before any capacity decision.

---

## 1. Consistent assumptions (stated once)

| Assumption | Value | Basis |
|---|---|---|
| Activity | 100 tool-interactions / person / working day | playbook's per-person figure |
| Working days | 22 / month | playbook |
| MCP request amplification | ×3–5 HTTP requests per logical tool call | MCP handshake/stream + gateway→TSP hop (range, not precise) |
| CPU / gateway request | ~10 ms | playbook (gateway is thin; heavy work is in TSP) |
| Pilot | **10 staff** (Boardwalk) | Phase-09 scope |
| 10× | 100 staff | — |
| 100× | 1,000 staff | — |
| **AI inference cost to TSP** | **£0** | agencies use their **own** Claude plan; MCP has no per-call fee |

Derived monthly **gateway** request volume (logical × amplification ×4 midpoint):

| Tier | Staff | Logical calls/mo | Gateway HTTP req/mo (×4) | CPU-ms/mo |
|---|---|---|---|---|
| Pilot | 10 | 22,000 | ~88,000 | ~0.9M |
| 10× | 100 | 220,000 | ~880,000 | ~8.8M |
| 100× | 1,000 | 2,200,000 | ~8.8M | ~88M |

---

## 2. Incremental gateway hosting cost (isolated)

**MCP is an open protocol with no per-tool-call licence fee.** Two hosting shapes:

**(a) Separate stateless gateway (e.g. Cloudflare Workers Paid — illustrative, unverified):** $5/mo includes 10M requests + 30M CPU-ms; overage $0.30/M req, $0.02/M CPU-ms.

| Tier | Gateway req | CPU-ms | Gateway cost/mo |
|---|---|---|---|
| Pilot | 88k | 0.9M | **$5** (flat) |
| 10× | 880k | 8.8M | **$5** (flat) |
| 100× | 8.8M | 88M | **~$5 + ~$1.16 CPU overage ≈ $6** |

**The headline: gateway hosting is ~$5/month flat to 1,000 staff.** (The playbook's $12.40 only appears at **10,000** staff, 10× beyond our 100× tier.) The gateway is **not** where cost lives.

**(b) In-Vercel route handlers:** $0 marginal *hosting* (reuses the existing Vercel plan), but its cost shows up entirely as **downstream** Vercel invocations + DB pressure (§3) — i.e. it doesn't remove the cost, it moves it onto the resource that already has a ceiling.

---

## 3. Downstream cost (the part that actually matters)

| Downstream resource | Pilot | 10× | 100× | Notes |
|---|---|---|---|---|
| **DB connections** (the binding constraint) | negligible | low | **watch** | Steady MCP load is ~1 req/sec at 100 staff — tiny vs existing crons/traffic. The 200-pool risk is deploy-churn + crons, not MCP steady state. A **stateless gateway holding zero DB connections** adds nothing directly; the pressure is via extra Vercel instances if MCP runs in-app. |
| **Vercel invocations** | negligible | modest | moderate | 88k→8.8M/mo; within plan at pilot/10×; a real line item only near 100×. |
| **Anthropic inference** | **£0** | **£0** | **£0** | agency's own Claude plan. |
| **SendGrid / email** | marginal | marginal | marginal | MCP sends largely **replace** manual sends (not purely additive); bounded by approval gates. |
| **Audit storage** (`McpAuditLog`) | small | moderate | **bounded by retention** | auditing every call = ~22k→2.2M rows/mo; set a retention window (doc 09) so growth is bounded; storage cost is small but must not be unbounded. |
| **Egress** | small | small | small | minimised responses (summaries first, pagination). |

**Key point for the founder's cost-discipline rule:** the incremental **gateway** cost is trivial and flat; the genuine downstream cost is **Vercel invocations + DB connection pressure**, and the latter is the one shared with the existing 200-pool ceiling.

---

## 4. Hosting recommendation

**Separate stateless gateway (Option b in doc 04), not in-Vercel route handlers** — chosen for **failure isolation and connection safety**, not hosting price (both are cheap):

| Criterion | Separate stateless gateway | In-Vercel routes |
|---|---|---|
| DB connection pressure | **zero direct**; calls back into existing scoped endpoints | adds warm instances holding pool connections — competes with the 200 cap |
| Disable MCP without affecting TSP | **clean** (take the gateway offline; TSP untouched) | coupled to the main app deploy/runtime |
| Failure isolation | **strong** (runaway MCP can't starve the app's connections) | weaker (shared pool + runtime) |
| Edge rate-limiting | native, no Upstash needed | needs the (currently-off) Upstash path |
| Home for an MCP-restricted DB role (doc 05 B/C) | natural | possible but muddier |
| Integration effort | a second deploy surface + gateway→TSP auth | lowest (reuses everything) |
| Latency | +1 hop | none |

The extra hop and second surface are acceptable for the isolation guarantee the playbook demands ("disable MCP without affecting ordinary TSP users"). **Final hosting vendor is not selected** — Cloudflare is illustrative; the same shape works on any stateless edge/container host. Decide at Phase 03 with a small load test.

---

## 5. Backpressure, bounded workloads, circuit breakers

- **Bounded outputs:** summaries-first; pagination caps (≤25–50); minimised fields; no full records by default.
- **Rate limits:** per-user, per-agency, global (doc 04 §8). **Alternatives to provisioning Upstash:** (i) edge-native rate limiting in the gateway (Cloudflare has it built-in — **no Upstash purchase**); (ii) enable the **existing** Upstash code only if a load test shows the edge limiter is insufficient. Do not provision Upstash pre-emptively.
- **Circuit breaker / kill switch:** a feature flag disables MCP instantly (fail-closed) without affecting TSP users; the gateway trips it on DB-connection-headroom alarms.
- **No unbounded polling:** proactive/scheduled workflows are Phase 11, with explicit cadence + opt-out.

---

## 6. Monitoring & cost alerts

- Reuse **Sentry** (already wired, 10% traces) for gateway + TSP errors; add MCP-specific spans (tool latency, gateway→TSP hop).
- New metrics: tool call rate per agency, DB-connection headroom, audit-row growth, send/queue backlog.
- **Cost alerts** on Vercel invocations + DB connection saturation + audit storage; a budget guard (the playbook's approval-gate discipline).

---

## 7. What NOT to buy yet (and the alternative)

- **Supabase pooler capacity:** the 200-cap raise is **already a pending action independent of MCP** (post the 2026-11-10 incident). Do **not** justify it *as an MCP cost* — raise it on its own merits; MCP's steady load is small. Re-measure with the load test before attributing any DB spend to MCP.
- **Upstash:** not required at pilot — use the gateway's edge rate-limiter. Revisit only if load-tested need is shown.
- **DB read replicas / dedicated pooler:** only a 100×-scale consideration, and only if the load test demonstrates the shared pool is the bottleneck for MCP specifically. Alternative first: the MCP-restricted role (doc 05) with its own small connection budget.

**Nothing here recommends new spend without a demonstrated, load-tested need and a cheaper alternative considered first.**
