# Appointment data, access and availability

## Phase 4 · Direct booking in isolated tests

Only the disposable database harness opts into `APPOINTMENT_DIRECT_TEST=true` alongside the Phase 3 switch. The adapter refuses production, Vercel and non-loopback URLs. This is a test harness boundary, never a rollout mechanism. Do not set it on a shared server or point it at a tunnel. No new tables, provider requests, external sends, scheduled jobs, portal changes or invitation generation. Canonical remains on fixtures.

The reviewed Future Glass [contact actions and introduction](../../../components/appointments/DirectBooking.tsx) and the [Hub diary](../../../app/agent/hub/workspace/HubWorkspaceLive.tsx) share the server adapters in [appointments.ts](../../../app/actions/appointments.ts). Opening either picker reads the current client and UK availability. Leaving before confirmation makes no booking. Buyer scratchpad saves are checked against the locked sale, principal and active buyer round. New purchaser notes start empty and use the encrypted round record. The video action never completes the introduction.

The [direct reader](direct.ts) and [writer](direct-change.ts) require the named principal, active file, current operator and assigned host. The database trigger requires that host. A setting naming a different colleague cannot redirect this call. Only Manual links offers times. The host checks external commitments separately. We accept Zoom, Teams and Google Meet participant URLs and store the chosen platform on the occurrence. Only opening Join after another authorisation decrypts the current link. Capture returns a local message to the test harness when the recipient is eligible. The action reduces it to a boolean. No real queue or email record claims delivery.

The writer locks the sale, users, contact and policy, then rechecks the appointment, schedule and settings versions and calculates slots again using database time. A move excludes only its own verified booking. Holding and confirming run in one transaction with one public operation ID. A failed move rolls back both steps. A successful booking consumes a previous invitation. The confirmation, schedule and day attended are separate. Recording an outcome needs an actual elapsed appointment. Unscheduled attendance and changing the assigned host need a separate model decision before expanding this boundary.

The existing staff audit timeline receives one entry per action. Private joining links stay out of history. Optional outcome notes are ordinary staff notes on the sale, marked business-only for an independent operator. A manual follow-up uses the existing To-Do service, in the same transaction. Today's diary shows each host their own confirmed calls, including calls awaiting an outcome. Read again on open to check whether the call has ended. Reminders and automated outcome tasks belong to Phase 7.

Run the Phase 2 command below with `APPOINTMENT_BROWSER=true` in the test process to include the two drawer sizes. `APPOINTMENT_SHOTS` optionally points at a local output directory. Playwright supplies the session transport and simulated introduction data. The shared booking service runs against the same disposable PostgreSQL instance as the other cases. See [render evidence](../../../app/dev/canonical/appointments/README.md). No signed-in environment was used.

Before any shared writer, connect and rehearse all lifecycle hooks below, including changes of assignment, offboarding, hold, relisting and closure. Validate the real Next session and cache boundaries, draft recovery and Hub on eligible and restricted test accounts. Remove the local capture boundary only under a separate approval. Disabling the test switch removes the entry points. It does not cancel previously saved appointments.

## Phase 3 · Team settings and availability

The server flag `APPOINTMENT_SETTINGS_ENABLED` is off unless explicitly set to `true`. Do not enable it in a shared environment before migration and release approval. The flag exposes only account settings. The Canonical gallery uses local samples regardless of that flag. No provider calls, client endpoints, real invitations, booking buttons, milestone writes or background workers were enabled.

| Surface | Agency | Progression business |
| --- | --- | --- |
| Team defaults | Director at `/agent/account/appointments` | Owner at `/agent/settings/appointments` |
| Personal schedule | Director or negotiator at `/agent/account/availability` | Owner or member at `/agent/settings/availability` |

Internal progressors use personal account availability. Internal admins manage platform defaults in the account area. Independent businesses also require the existing progression business gate. The authority for the active file is still `authorize` in `access.ts`. Membership and current roles are rechecked before each save. A team policy is scoped by operator with exclusive agency or business ownership and one platform row. Personal settings belong to the signed-in host. No row defaults to an active schedule. A null host uses the assigned staff member. An absent policy disables video and the optional introduction row. No automatic invitations, portal sharing or follow-ups are selected at first use.

The [settings migration](../../../prisma/migrations/20261231123600_appointment_settings/migration.sql) adds two private tables. Version zero in the form means a first insert. Conflicting inserts or changes return a stale response. Policy and availability versions are separate. The schema keeps the validated settings together so the editor can replace them atomically. The time zone is restricted to Europe/London for this phase. A personal week is Monday first, with one editable interval and optional break per day. Time off is inclusive by date or a partial single day. No backfill or edits to saved occurrence terms.

`previewSettings` accepts only the current user's draft. `saleAvailability` resolves the active operator, host, permitted duration and provider limits for a sale. It returns free slots with UTC instants, without busy reasons. The same pure calculation also runs on the gallery's fixed samples. The calculation preserves held and releasing intervals, the existing occurrence's actual buffers and distinct appointment counts. It skips a call crossing a clock change and labels the repeated hour BST or GMT. The settings page checks TSP occupancy only. Tests inject simulated busy calendars. No availability read reserves a time.

Before Phase 4, call the locked calculation again at reservation with server-derived provider capabilities, lock the actual selected host and enforce appointment and settings versions. Do not trust a time, alternative host, platform or policy from the UI. Only exclude the verified original when moving a call. The Phase 2 command interface remains internal. It has no live writer. Delivery, notifications, joining URLs and real calendar consent remain later phases.

Local verification on 31 December 2026 used the disposable PostgreSQL harness below. Both rows in the permission probe returned `relrowsecurity=true`, `anon_read=false` and `browser_write=false`. The pre-commit failure probe rolled back both tables. Team and personal data started empty and the sale and milestone snapshot was unchanged. The new cases exercise a concurrent save, independent handover, cross-team denial and shared times for a purchaser, vendor and host.

## Phase 2 · Foundation

The booking service is dormant. The existing pages, Canonical fixtures, introduction completion fields, milestone engine, provider credentials and outbound queue have no new callers or configuration. No data import or backfill. The work follows the Phase 2 schema review and the [Phase 1 states](../../../app/dev/canonical/appointments/README.md).

## Storage and ownership

The [migration](../../../prisma/migrations/20261231112811_appointment_foundation/migration.sql) adds five private tables. The only edits to existing Prisma models are reverse relations. The installation requires existing Supabase roles and an approved `btree_gist` installation in public or extensions. Missing prerequisites stop the transaction. No extension installation, global grant changes, public policies or changes to existing table triggers are included.

- `IntroductionSideState` stores the optional skip separately for each side. Original completion stays on the sale. New replacement purchaser notes use the active round and an encrypted envelope. Null replacement text always displays blank. Preserve existing unassigned historical notes.
- `Appointment` identifies the operating team and one principal per side and purpose. Vendor uniqueness is separate because the round is null. Direct booking starts with a reservation. A video skip blocks another offer until restore.
- `AppointmentOccurrence` preserves each attempt. Half-open buffered ranges prevent host overlap. The host lock serialises cap checks across sales. A single pending move can overlap its own existing slot. Keep the current time on failure and retain capacity on an ambiguous provider response. Date attended, actual time if supplied, outcome recording time, scheduled time and confirmation time are independent.
- `AppointmentGrant` holds a 32-byte digest only. Call `newGrant` once at the trusted delivery boundary. Preserve the same digest on retry and revoke the previous generation on explicit replacement. Expiry is enforced when acting, even before a cleanup command runs. Client exchange, management sessions and dispatch are later work.
- `AppointmentEvent` records one event per version with a scoped request key and a keyed digest. Use the same request ID and identical command for retries. Reject changed input. A retry returns a receipt, never authority to act. Application-visible history must use a filtered projection. No free text or joining details in events.

## Integration contract

1. Callers must authenticate first. Build `Context` on the server with the session, trusted feature decision and resolved schedule. Pass explicit target side, sale and expected buyer round. Never bind client JSON to a context, internal command or source. Resolve the active file with the shared access helpers. Restrict write roles to operators, their assigned hosts and eligible agency owners. Broad visibility alone is insufficient. Hold the sale lock and then the user locks in ID order. Check recipient and version again before acting.
2. Use `submit` for one command or `execute` inside the caller's transaction. `current` returns the active projection. `introduction` returns the extra side fields and **only** the replacement note source. Original notes and completion remain with the existing drawer. Keep every read, save and delayed autosave bound to the same round before enabling that drawer. Do not expose these staff functions to clients.
3. Call `retire` within the same transaction **before** relisting the purchaser, changing the host, recipient or operator, holding or closing a sale. Scope the purchaser separately. On relist never retire the vendor. Recheck outstanding holds before releasing any capacity. Handle review flags before detaching a user or contact. A host or contact deletion must close active work first. Sale purge cascades without touching other sales. All existing lifecycle call sites are unchanged while the feature is off. Connecting these hooks, including account removal and offboarding, is a prerequisite to enabling the first writer.
4. Time values reaching the service must be unambiguous instants selected by the server. Phase 3 must supply valid future slots, including notice, breaks, holiday rules, daily limits and DST checks. Use the verified time zone of the host. Phase 4 will bind direct/manual booking. Phase 5 must reconcile unknown provider results before releasing or confirming, including events affected by transfers and deletion. Do not enable real providers using the test-only workflow. Phase 6 must validate grants and manage client access before any real sends.

## Verification and release

Run `node --test --test-force-exit --import tsx e2e/appointments-db.mts` with a generated Prisma client. The explicit parent test awaits all subtests and database shutdown before the runner exits. This uses a fresh loopback-only cluster, a random password, disposable encryption material and synthetic data. It assembles the prior schema from the Prisma datamodel without the new tables, runs the actual migration, tests rollback, and exercises the service. It does not replay the entire historic migration chain or contact Supabase.

Run `node --import tsx --test __tests__/canonical-appointment-booking.test.cjs` and the access-scope, business and seller round tests. Run TypeScript and the Help impact gate.

Before any separately approved staging run, compare migration history and drift, verify extension placement, check the runtime database role and server access, exercise row protections under the actual pooler and test deletion and retention paths. A reference to an existing table can briefly acquire a lock. The migration times out at five seconds waiting on locks. Rehearse rollback on staging. Production requires a later decision.

For rollback, turn off new callers, reconcile any pending external work and preserve the additive tables. Never drop a shared extension. Keep the replacement note boundary even when rolling back UI. No destructive down script.

Help impact is none. The change adds a dormant internal service, schema and disposable tests. No user workflow, wording, navigation or permission has changed in the running product.

### Local evidence · 31 December 2026

On the embedded PostgreSQL database, the failure before commit left zero appointment tables. The successful installation added five tables with zero rows. The existing synthetic sale and its milestone records were identical before and after. These are the permission results for the test roles.

```text
relation                 relrowsecurity  anon_read  browser_write
Appointment              true            false      false
AppointmentEvent         true            false      false
AppointmentGrant         true            false      false
AppointmentOccurrence    true            false      false
IntroductionSideState    true            false      false
```

The database runner reported 26/26 including its parent test. It explicitly closed both clients and stopped the disposable cluster before finishing. The Node runner uses force-exit because the app session imports keep a background handle alive. The Canonical booking suite passed 11/11. The business, demo, scope coverage and seller round suites passed 134/134. These results cover synthetic fixtures only.
