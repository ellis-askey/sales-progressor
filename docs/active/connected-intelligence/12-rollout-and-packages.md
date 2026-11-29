# 12 — Feature flags, rollout, recovery & implementation packages

**Deliverables 10 + 11.** The release/rollback machinery and the bounded implementation packages with scope + dependencies. Boardwalk stays the first pilot; independent progressors follow refinement; buyer/seller AI is out of scope.

---

## 1. Feature flags & kill switch

| Flag | Default | Controls |
|---|---|---|
| `MCP_GATEWAY_ENABLED` | off | master switch — the gateway refuses all calls when off (fail-closed) |
| `MCP_WRITES_ENABLED` | off | read tools only until on |
| `MCP_SENDS_ENABLED` | off | `send_email`/`invite_chain_agent` dark until on |
| `User.mcpEnabled` / agency policy | off | per-user eligibility allowlist (the managed-pilot gate, doc 04 §3) |

All flags are **fail-closed** (absent/false ⇒ disabled). Disabling `MCP_GATEWAY_ENABLED` takes MCP fully offline **without affecting ordinary TSP users** (the gateway is a separate surface, doc 10) — the playbook's isolation requirement.

---

## 2. Rollout sequence (maps to roadmap Phases 03–10)

1. **Secure foundation (synthetic only)** — gateway + AS + one harmless read probe; negative isolation tests; nothing real.
2. **Read tools** — the eight `get_*`, Boardwalk pilot, live **read-only** after the Phase-08 gate.
3. **Internal writes** — `add_sale_note`, `create_task`, milestone **preview** (no live sends).
4. **Communications** — milestone confirm with the transactional outbox + coverage ledger; `prepare/send_email`, `invite_chain_agent`; the full notification matrix proven first.
5. **Refine with Boardwalk** → then **independent progressors** (multi-agency revalidation) → wider rollout.

Each step is a separate approval gate; approval of one is not approval of the next.

---

## 3. Recovery & rollback

- **Instant disable:** flip `MCP_GATEWAY_ENABLED` off → fail-closed, TSP unaffected. Per-user revoke bumps the revocation counter → next call denied.
- **Partial-failure recovery:** the transactional outbox (doc 08) guarantees milestone comms are never silently lost; the drain retries transient failures and dead-letters permanent ones; the SendGrid webhook reconciles delivery; "unknown" is surfaced as unknown, never resent blindly.
- **Rollback of code:** the canonical extractions are behaviour-preserving; the DB additions (`McpAuditLog`, `MilestoneCommCoverage`, outbox-timing change) are additive/nullable → reversible. Migrations staging-first (Law 3).
- **No data loss on disable:** turning MCP off leaves all TSP records intact; re-enabling resumes.
- **Incident ownership + runbook:** defined at Phase 08 (08.08) before any live data.

---

## 4. Implementation packages (bounded, one at a time)

Each is brought back for explicit approval with exact file scope, migration needs, tests, and regression/cost assessment. **None is authorised now.**

| Pkg | Scope | Depends on | Key risk |
|---|---|---|---|
| **P-A: Decisions** (this doc set) | Founder approves architecture (doc 04), RLS option (doc 05), tool set (doc 07), approval model (doc 09), hosting (doc 10) | — | agreeing the shape |
| **P-B: Verify security findings** | Founder runs the read-only SQL in SECURITY-FINDINGS; decide any independent fix | — | may surface a pre-existing exposure to fix *before* MCP |
| **P-C: Canonical extractions** | `createTaskCanonical`, `inviteChainLinkCanonical`, `confirmMilestoneCanonical` (+ notify unification, doc 06 §3), `sendComposedEmailCanonical`, 2 read extracts | P-A | behaviour parity (esp. milestone notify delta — needs sign-off); covered by existing E2E |
| **P-D: Secure foundation** | Gateway skeleton + AS + token validation + `AccessContext` + privilege floor + MCP-restricted DB role (doc 05 B/C) + synthetic env; feature-flagged off; **no business tools** | P-A, P-B | new auth surface; synthetic-only |
| **P-E: Integration audit** | `McpAuditLog` (+ applied DB REVOKE) + correlation ids + revocation store | P-D | append-only guarantees |
| **P-F: Read tools** | the eight `get_*` on the canonical reads + per-tool contracts + cross-tenant tests | P-C, P-D, P-E | isolation tests must pass |
| **P-G: Internal writes** | `add_sale_note`, `create_task`, `update_milestone` **preview** + approval tokens | P-C, P-E | approval binding |
| **P-H: Comms reliability** | transactional outbox (milestone enqueue inside the tx), migrate synchronous sends onto the queue, `MilestoneCommCoverage`, stable Message-ID, webhook→coverage mirror | P-C | the only schema/behaviour change to the notification layer; full matrix regression |
| **P-I: Comms tools** | `prepare_email`, `send_email`, `invite_chain_agent` + send approval + reconciliation | P-H, P-E | live sends; matrix proven first |
| **P-J: Controls + optional realtime** | agency MCP settings + audit view; (optional) push-to-refresh | P-E, P-F | realtime deferred per playbook |
| **P-K: Release gates** | security + privacy sign-off, load test, regression, pilot scope | all above | the go/no-go |

**Critical path to a read-only pilot:** P-A → P-B → P-C → P-D → P-E → P-F → P-K. Writes/comms (P-G/P-H/P-I) follow refinement. This matches the roadmap and the "Boardwalk read-only first" rule.

---

## 5. Dependencies & sequencing notes

- **P-B (verify findings) gates P-D's RLS-role choice:** if the app role is `BYPASSRLS` or the Data API is exposed, that's resolved first (and may be an independent fix).
- **P-C before any tool package:** the canonical seam must exist so tools and UI share one implementation.
- **P-H before P-I:** no live MCP send until the durable outbox + coverage ledger + full notification matrix are proven on synthetic transport.
- **The Supabase pooler raise** (pending, independent) should be confirmed before the live read-only pilot scales, but does not block synthetic work.
- **Boardwalk operational work keeps priority throughout** — no package may divert it.
