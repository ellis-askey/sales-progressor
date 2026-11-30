# 31 — Evidence chronology: schema extension proposal (AWAITING APPROVAL before migration)

**Status:** PROPOSAL ONLY. Approved *in principle* (founder, 2026-11-30); the migration must NOT be applied until
this design is explicitly approved. Unrelated Phase-0 work (R2–R4) continues in the meantime. The interim
strictly-older guard (Release 1) stays in force until this lands.

**Goal:** complete the evidence-chronology solution so that **recording legitimate historical evidence never
incorrectly changes the current recorded position**, while distinguishing the dimensions the founder named:
explicit corrections · different sources · event date · received date · processing date · subsequent manual
corrections · current recorded position vs historical evidence. Preserve durable dedup, append-only evidence, and
the restricted-role trust model.

**Does "one column" solve it? No — and the design is deliberately a small, coherent set, not a sprawl.** The
problem has three irreducible parts: (1) we currently only capture *received* + *processing* time, not the
**event** date; (2) a *contradiction* and an *explicit correction* are different things and must be told apart;
(3) the **current position** must be derivable as "the authoritative evidence" rather than "the last write to
land." That needs an event-date field, an explicit-supersession link, and an authoritative flag + a narrow
controlled-update path — four evidence-side columns plus a column-scoped grant. We reject a larger model (a
separate position-event table) below as unnecessary for the actual requirements.

---

## 1. Exact proposed changes

### 1.1 Prisma (`model CorrespondenceAction`) — ADD five nullable/defaulted columns (additive only)
```prisma
  // When the underlying EVENT occurred (distinct from received/processing), when the correspondence
  // states it. Caller-supplied + validated at write time; null if not stated. Used as the PRIMARY
  // ordering key for "which evidence is more recent" (an event on the 22nd supersedes one on the 20th,
  // regardless of which email arrived first).
  sourceEventAt DateTime?

  // Explicit correction: the correspondenceKey this action EXPLICITLY supersedes (the email says, in
  // substance, "this corrects our earlier message"). Null for ordinary, non-correcting evidence. This is
  // what separates an explicit correction from a mere contradiction.
  supersedesKey String?

  // Materialised supersession: set on the OLDER row when a newer authoritative action supersedes it, so
  // the current-position derivation is a single indexed lookup, not a recompute. Null while authoritative.
  supersededByKey String?
  supersededAt    DateTime?

  // Whether THIS executed action is the one currently reflected in the live position. An action recorded
  // for history but NOT authoritative (stale / superseded / out-voted) is false. Exactly one executed row
  // per (target, family) is appliedToPosition=true at any time.
  appliedToPosition Boolean @default(true)

  // Distinguishes an ordinary evidence action ("evidence") from a synthetic MANUAL-correction marker
  // ("manual") written only when a human override contradicts an evidence-set position (see §7). Null ==
  // "evidence". Ordinary manual chain/milestone updates that do NOT override evidence keep today's
  // behaviour and write NO ledger row.
  correctionKind String?
```
New index for the derivation + supersession lookups:
```prisma
  @@index([targetKind, targetId, actionKey, appliedToPosition], map: "corraction_position_idx")
  @@index([supersedesKey], map: "corraction_supersedes_idx")
```

### 1.2 SQL (migration — Prisma-managed table/columns/indexes)
```sql
ALTER TABLE "CorrespondenceAction"
  ADD COLUMN "sourceEventAt"     timestamptz,
  ADD COLUMN "supersedesKey"     text,
  ADD COLUMN "supersededByKey"   text,
  ADD COLUMN "supersededAt"      timestamptz,
  ADD COLUMN "appliedToPosition" boolean NOT NULL DEFAULT true,
  ADD COLUMN "correctionKind"    text;
CREATE INDEX "corraction_position_idx"   ON "CorrespondenceAction" ("targetKind","targetId","actionKey","appliedToPosition");
CREATE INDEX "corraction_supersedes_idx" ON "CorrespondenceAction" ("supersedesKey");
```

### 1.3 SQL (grant + RLS — out-of-band, in `lib/mcp/db/canonical-rls.ts`, applied via the Supabase SQL editor like the other MCP grants)
```sql
-- Controlled reapplication: the restricted role may UPDATE ONLY the position-bookkeeping columns, never
-- the evidence identity or snapshot (correspondenceKey/Id, sender/subject/receivedAt/eventAt, actionKey,
-- status stay immutable to tsp_mcp — append-only for the EVIDENCE is intact).
GRANT UPDATE ("appliedToPosition","supersededByKey","supersededAt") ON "CorrespondenceAction" TO tsp_mcp;

-- UPDATE RLS mirrors the existing parent-correspondence-visible SELECT policy, so a role can only re-point
-- authority on rows it may already see; the column grant does the rest.
CREATE POLICY mcp_correspondenceaction_update ON "CorrespondenceAction" FOR UPDATE
  USING ( <same parent-correspondence-visible predicate as the read policy> )
  WITH CHECK ( <same predicate> );

-- Synthetic MANUAL-correction rows have correspondenceId = NULL (no parent email), so the read/update
-- policies gain an OR branch gating those rows by agencyId-in-scope instead of parent visibility:
--   ... OR ("correspondenceId" IS NULL AND "agencyId" = ANY(current_setting('app.agency_ids')::text[]))
```

---

## 2. Field semantics, relationships, indexes, constraints
- **`sourceEventAt`** — PRIMARY recency key. Relationship: none (a scalar snapshot like `sourceReceivedAt`).
- **`supersedesKey`** — soft reference to another row's `correspondenceKey` (not an FK: the superseded email may
  be retention-purged; the key is an immutable snapshot, same rationale as `correspondenceKey` itself).
- **`supersededByKey` / `supersededAt`** — materialised inverse; soft reference. Constraint (app-enforced, not a
  DB CHECK): at most one `appliedToPosition=true` executed row per `(targetKind, targetId, actionKey-family)`.
- **`appliedToPosition`** — the authoritative flag the position derivation reads. Indexed with target+family.
- **`correctionKind`** — `null`/"evidence"/"manual". No FK.
- **Existing partial-unique** `WHERE status='executed'` on `(correspondenceKey, agencyId, targetKind, targetId,
  actionKey)` is UNCHANGED — dedup identity is untouched.

## 3. Existing-data compatibility
Fully additive. All new columns are nullable or defaulted (`appliedToPosition` defaults `true`). Every existing
executed row becomes `appliedToPosition=true`, `superseded*`=null, `sourceEventAt`=null, `correctionKind`=null —
i.e. "authoritative, never superseded, no event date, ordinary evidence", which is exactly their current meaning.
No backfill required. No existing read/write path changes behaviour until the new derivation is wired in.

## 4. RLS & restricted-role implications
- SELECT/INSERT policies unchanged for parented rows. **New UPDATE policy** mirrors the SELECT predicate; the
  **column-level grant** confines UPDATE to the three bookkeeping columns, so the restricted role can re-point
  authority but can never rewrite evidence identity/snapshot/status. Append-only for the evidence is preserved
  at the GRANT level, not merely by convention.
- **Synthetic manual rows** (`correspondenceId IS NULL`) get an explicit agencyId-in-scope RLS branch (they have
  no parent email to gate on). This is the only new tenancy surface; it is scoped to the actor's agency exactly
  like the denormalised `agencyId` already is, and never crosses tenants.
- `commandDb`/superadmin unaffected; no DB-level isolation change elsewhere.

## 5. Migration & rollback
- **Migration:** a Prisma migration FILE (prod uses `migrate deploy`, not `db push`) for the columns+indexes;
  the grant/RLS re-emitted into `staging_mcp_consolidated.generated.sql` and applied via the Supabase SQL editor
  (same path as every other MCP grant). Staging first (verified), then prod on approval — Law 3.
- **Rollback:** additive, so rollback is `DROP COLUMN` (+ drop the two indexes, the UPDATE policy, the grant).
  No data migration to reverse. Because the columns are defaulted/nullable and un-read by legacy paths until the
  derivation ships, a rollback before the derivation is wired is a no-op risk; after, rollback reverts to the
  interim strictly-older guard (still safe).

## 6. How controlled reapplication preserves dedup + append-only
- Evidence rows are **never deleted or duplicated**: the partial-unique on executed rows is untouched, so an
  identical (email, target, action) still dedups to one row forever.
- A legitimate correction that must be **re-applied after an intervening action** does NOT insert a new row and
  does NOT delete the intervening one. It: (a) flips the existing executed row's `appliedToPosition` back to
  `true`, (b) sets the intervening row's `appliedToPosition=false` + `supersededByKey`, (c) re-syncs the live
  state, (d) writes an `McpIntegrationAudit` row. Only the three bookkeeping columns change, under the narrow
  grant; the evidence identity + snapshot + status are immutable. History is fully preserved — every action,
  including the out-voted ones, remains queryable via `get_evidence_log`.

## 7. How manual corrections & conflicting evidence are represented
- **Conflicting evidence (different sources):** both rows persist (append-only). The derivation picks the
  authoritative one by: explicit `supersedesKey` chain first; else `sourceEventAt` desc; else `sourceReceivedAt`
  desc; else `createdAt` desc. If two *different-source* rows contradict and ordering is **indeterminate** (no
  event date, equal/again-indeterminate received), the derivation marks the position **in conflict** and the
  tool **surfaces it for human resolution** rather than auto-applying either — satisfying "equal/newer/
  indeterminate must not automatically be authoritative where it contradicts an established position."
- **Subsequent manual correction:** when a human override (a normal UI/MCP toggle) contradicts an
  evidence-set position, a synthetic append-only row is written: `correctionKind='manual'`,
  `correspondenceKey='manual:<uuid>'`, `correspondenceId=null`, `sourceSender`=the confirmer's name,
  `sourceEventAt`/`sourceReceivedAt`=now, `appliedToPosition=true`, superseding the evidence row. The manual
  correction thus wins (a human beats stale evidence) and is itself auditable. **Ordinary manual updates that do
  NOT contradict an evidence-set position keep today's behaviour and write no ledger row** (preserving existing
  manual-update behaviour, per the founder's instruction).

## 8. Storage & query impact (1× / 10× / 100×)
- **Storage:** +~40 bytes/row (4 nullable scalars + a bool), on a table that today holds a handful of rows per
  sale. At 100× active agencies this is still a small table (evidence-backed actions are a fraction of all
  actions); the two new indexes are narrow. Negligible at every scale.
- **Query:** the position derivation is a single indexed lookup on `corraction_position_idx`
  (`targetKind,targetId,actionKey,appliedToPosition`) — O(1)-ish per target+family, one query per write-guard
  check (already the shape of the interim guard). No new per-read cost on the hot read tools. The synthetic
  manual rows add at most one insert per genuine manual-override-of-evidence (rare). No new polling, no
  background job, no second store.

---

## Open question the founder flagged — explicitly addressed
"Does one column resolve it?" — **No.** The minimum that covers the stated requirements is the event-date
dimension + the explicit-supersession link + the authoritative flag (with its materialised inverse) + the
controlled-update grant. We deliberately do **not** add: a separate position-event table (the authoritative flag
+ append-only ledger already give full history and a cheap derivation), per-step provenance columns on the live
ChainNodeStepMark (the ledger is the single source of evidence truth), or a free-text conflict store (conflicts
are derived, surfaced live, and resolved by a human action that itself becomes an authoritative row).

**Awaiting explicit approval before the migration is applied. Until then, the Release-1 strictly-older guard
remains the active safeguard and no schema change is made.**
