# Phase 2 acceptance fixtures — proposal for approval (NOT yet executed)

A small, permanent, clearly-labelled synthetic acceptance dataset for the remainder of Phase 2 and
later phases. **Nothing in here has been run against staging.** This is the proposal to approve; the
setup script is `scripts/acceptance-fixtures.ts` (prepared, not executed).

## Guard rails (in the script)

- **Staging-only + hard production refusal:** the script resolves the connected database's Supabase
  project ref from `DATABASE_URL` and **aborts unless it is the staging project `etidawkbqctarmsdjoxp`**.
  If it sees the production ref `gmkfustgwipgihpmpjpr` (or any unrecognised host) it refuses with a
  non-zero exit and writes nothing.
- **Idempotent + safe rerun:** every fixture has a stable deterministic id prefixed `acc-p2-`. The
  script is create-**if-missing** only (`ON CONFLICT DO NOTHING` / find-then-skip). It **never resets**
  a fixture that already exists, so a previously-executed acceptance test is never silently wound back.
  A `--status` flag reports what exists without writing.
- **No collateral:** it only ever touches rows whose id starts `acc-p2-` (or the one labelled agency).
  It never updates or deletes a row it did not create.
- **Canonical creation:** sales are created through the canonical sale-creation + milestone-init path
  (so milestones initialise to the **current** architecture — retired PM15-19 / VM11-15 are never
  created), and milestone positions are advanced through the canonical confirmation service, so every
  fixture is a legitimate application state, not a hand-mutated inconsistency.
- **Current milestone architecture only:** raised/received (PM14/VM10) -> enquiries tracker -> satisfied
  (PM20/VM21). No retired intermediate milestones.

## Controlled recipients (ALL synthetic, founder-owned aliases)

Every communication address is an explicit test alias the founder controls — never an ordinary customer
contact:

| Role | Address |
|---|---|
| Vendor (seller) client | `ellisaskey+acc-vendor@googlemail.com` |
| Purchaser (buyer) client | `ellisaskey+acc-buyer@googlemail.com` |
| Seller's solicitor handler | `ellisaskey+acc-solV@googlemail.com` |
| Buyer's solicitor handler | `ellisaskey+acc-solP@googlemail.com` |
| Solicitor assistant CC | `ellisaskey+acc-solcc@googlemail.com` |

Solicitor firms are named with a "(ACC fixture)" suffix and flagged `isDemo=false` **deliberately** (so
they behave as real firms for chase resolution) but are unmistakably synthetic by name + alias email.

## Agency

One labelled acceptance agency: **"TSP Acceptance (synthetic)"**, id `acc-p2-agency`. All fixture sales
belong to it, so acceptance never touches a real agency's book.

## Proposed sales + initial states

All addresses are prefixed **"ACC"** and in postcode area `ZZ1` so they are unmistakable and sort together.

| id | address | initial state | supports |
|---|---|---|---|
| `acc-p2-sale-solhold` | ACC1 Solicitor Hold, ZZ1 1AA | active; vendor solicitor steps live (VM-side solicitor chase active) | **solicitor lane holds** |
| `acc-p2-sale-enqchase` | ACC2 Enquiry Chase, ZZ1 2AA | active; enquiry tracker OPEN, currently with buyer's solicitor; both solicitors on file (controlled aliases) | **enquiry chase communications** |
| `acc-p2-sale-pm14` | ACC3 Raise Ready, ZZ1 3AA | active; **PM14 available** (PM7 complete, PM14 not yet) | **PM14 confirmation with completed prerequisites** |
| `acc-p2-sale-pm20` | ACC4 Satisfy Ready, ZZ1 4AA | active; **PM20 available** (PM14 complete) + enquiry tracker **OPEN** | **PM20 confirmation with an open tracker** (and its counterpart VM21 + loop-close) |
| `acc-p2-sale-ckpt` | ACC5 Checkpoints, ZZ1 5AA | active; approaching exchange; **two blocking checkpoints** seeded unconfirmed | **checkpoint create/confirm (one blocker remaining)/confirm-final/nudge/archive** |

Relationships on each: vendor + purchaser `Contact` principals (controlled aliases), both solicitor
firms + handlers (controlled aliases) where the scenario needs a solicitor, the canonical reminder rows
from init, one open `ManualTask`, and a minimal two-link `Chain` connecting `acc-p2-sale-pm20` and
`acc-p2-sale-ckpt` (so chain-aware behaviour has a fixture).

## Per-scenario detail

- **Solicitor lane holds** (`acc-p2-sale-solhold`): active `SolicitorChaseState` on 2-3 vendor steps so
  `manage_chase hold_lane side=vendor milestoneCode=...` has a live lane to move; get_automation_state
  shows the hold.
- **Enquiry chase** (`acc-p2-sale-enqchase`): open tracker, court = buyer's solicitor, both solicitors
  on file; `preview_enquiry_chase` resolves a controlled-alias recipient + CC, and the held send path
  (staging intercept) can be exercised end to end without real delivery.
- **PM14 confirmation** (`acc-p2-sale-pm14`): canonical init then confirm up to PM13/PM7 so PM14 is
  `available` with its prerequisite genuinely complete; confirming PM14 opens the tracker + the PM14/VM10
  counterpart.
- **PM20 confirmation** (`acc-p2-sale-pm20`): confirm through to PM14 complete, tracker opened and left
  OPEN; PM20 `available`. Confirming PM20 exercises the VM21 counterpart + the enquiry-loop close.
- **Checkpoints** (`acc-p2-sale-ckpt`): create a blocking checkpoint (genuinely holds the exchange gate),
  confirm it while a second blocking checkpoint remains, confirm the final one, and leave one spare
  unconfirmed for nudge + archive.

## Exact mutation scope (what the script writes when executed)

- 1 `Agency` (`acc-p2-agency`).
- 5 `PropertyTransaction` + their canonical `MilestoneCompletion` sets (current architecture only).
- ~10 `Contact` (client principals), 2 `SolicitorFirm` + 2 `SolicitorContact` (+ optional 1 agency CC
  override), all with controlled aliases.
- Canonical `ReminderLog` rows from init; 2-3 `SolicitorChaseState`; 2 `EnquiryTracker` (open); a handful
  of `Checkpoint`; 1 `ManualTask`; 1 `Chain` + 2 `ChainLink`.
- NO writes outside the `acc-p2-` id space + the one labelled agency. NO deletes. NO production. NO email
  actually sent (staging intercept remains in force; the script itself sends nothing).

## Open questions for approval

1. Approve the controlled alias addresses above (or substitute preferred test aliases)?
2. Approve the labelled agency name/id?
3. Approve creating these as brand-new synthetic sales (vs reusing the existing Enquiry Court sales)? The
   existing Enquiry Court sales are historical-architecture fixtures with stale state (see the PM20
   reconciliation proposal, doc 43) — a fresh labelled set is cleaner and avoids reconciling old data.

Once approved, the script needs one authorised execution run against staging to validate end to end
(it has not been run, so it is unvalidated until then).
