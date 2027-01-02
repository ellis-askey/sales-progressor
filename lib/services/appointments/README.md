# Appointment data, access and availability

## Restricted staging pilot

Only the staging branch preview may use the live adapters. The release is for a single agency account and one self-managed synthetic sale. There is no historical enrolment, shared policy edit or change to the introductory milestone. Production and other previews stay disabled. Local simulations still require the disposable environment described below.

- Vercel Preview, branch staging only, requires APPOINTMENT_STAGING_ORIGIN (the pinned branch URL), APPOINTMENT_STAGING_USERS (one user ID), APPOINTMENT_STAGING_SALE_ID and APPOINTMENT_STAGING_RECIPIENTS (SHA-256 of one approved trimmed lower-case address). Both test contacts use that inbox. The host signs in separately and receives calendar events without a staff email copy. Remove the branch variables and redeploy to disable the pilot. Resolve active meetings before disconnecting or disabling dispatch.
- Sign in on the stable staging URL. In Account → Connections → Video meetings, connect Microsoft Teams or Google Meet first. Check that the primary calendar is read, is the destination, and that automatic video links are on. A calendar-only connection requires separately enabling video. In Availability confirm the schedule. On the test sale use the video icon to book, or invite a single side, then exercise the email link, management link, rescheduling, reminders, cancellation and explicit outcome. Check provider and mailbox results separately. No provider attendees are created. TSP delivers the client email.
- Register the web redirect at the pinned origin plus /api/integrations/appointments/callback/ followed by outlook, google or zoom. The Microsoft app needs delegated offline_access, User.Read and Calendars.ReadWrite with a Teams-capable organiser. Google requires the Calendar API and userinfo.email, calendar.events and calendar.calendarlist.readonly consent. See provider-auth.ts for the exact scopes and optional appointment-specific credentials. Zoom requires a user-managed OAuth app for the current user with profile read and meeting create, read, update and delete permissions. Set APPOINTMENT_ZOOM_CLIENT_ID and APPOINTMENT_ZOOM_CLIENT_SECRET in staging only. Zoom needs a separate destination calendar.
- Keep token encryption, rate limiting, SendGrid and the Vercel queue trigger available. Timed work is in AppointmentJob. The queue carries a sealed wake-up time. Watch for expired leases and review states, check the remote result before retrying uncertain operations, and never log codes, links or mail bodies. Check that preview deployment protection allows client access and provider callbacks. Verify schema and the stable alias after every staging deployment. Older previews must not run schema synchronisation against the same database.
- Sign-off requires actual mailbox receipt, busy time exclusion, one provider event with a working join link, a successful move and cancellation, no other recipients, and explicitly recording attendance. The disposable tests exercise these paths with provider doubles. No Help article is published by this change.

## Historical implementation notes

## Phases 5–9 · Isolated rehearsal, 31 December 2026

The approved scope is disposable PostgreSQL, simulated providers and captured messages only. The earlier phase notes below describe the boundary at that revision. **Keep shared rollout off.** Canonical still uses the approved fixtures. Nothing here enrols a host, provisions a real meeting, registers a worker schedule, delivers mail or changes an existing sale.

### How to reproduce

Run `node --test --test-force-exit --import tsx e2e/appointments-db.mts` on the feature checkout with the Prisma client generated. Set `APPOINTMENT_BROWSER=true` in that process to include Chromium. The harness creates an isolated cluster with a random port, password and in-process key. It applies the [operations migration](../../../prisma/migrations/20261231133000_appointment_operations/migration.sql) after the earlier migrations. It closes both Prisma clients and the SQL connection, then stops the cluster. No hosted provider or test tenant is needed. Never set the switches on a shared database, tunnel or public preview.

The simulation requires both existing local flags, a loopback database and `APPOINTMENT_SIMULATION=true`. Production and Vercel fail closed. Automatic triggers additionally require `APPOINTMENT_AUTOMATION_TEST=true`. The public-facing route is local-only at `/portal/appointments`. The test never navigates to a provider. Captured email and meeting URLs use reserved invalid hosts. The mobile test passes the simulated invitation straight to the service through a Playwright binding. Never paste a booking link or bearer in a ticket, URL query string, screenshot or audit event.

### Provider and booking behaviour

* **5 and 8.** [Connections](calendar.ts) recheck the host's present membership and revision. Selection data is separate from encrypted simulation credentials. Outlook and Google check selected calendars, including the writable primary destination. Teams requires Outlook, Meet requires Google and Zoom has an independent duration limit. Expired consent, unavailable calendars and incompatible pairings cannot offer a time. The preview and final booking use the same busy windows. Disconnect clears credentials without touching mail. A booking holds its stored platform. A pairing change cannot silently move it.
* **Provider recovery.** AppointmentSync records the operation and the simulated event and meeting identities for each occurrence. Moves retain the event ID. A pending or ambiguous result protects capacity, withholds confirmation and preserves any earlier confirmed time. Only a definitive result for that occurrence can resolve it via [reconcile](automation.ts). An unresolved cancellation still blocks the former interval. A confirmed booking date and an attended date remain separate.
* **6.** The sale and introduction reuse the approved actions. Invite both resolves each principal separately and skips ambiguous sides. [Client access](client.ts) rechecks the digest, purpose, expiry, current recipient, side, operator, host, active round and file under lock. The link fragment is cleared before the first request. The [local action](../../../app/actions/appointment-client.ts) stores a short-lived HttpOnly SameSite cookie. It never grants a portal login. Management links rotate on a move. An explicit Book again uses a 15-minute cancellation receipt bound to the previous form revision. The portal uses its own token and policy. Opposite-party projections contain only a role, public status and optionally a UK date. Questions, joining links and captured messages are encrypted. No question goes into audit copy or email.
* **7.** [Triggers](automation.ts) run on unsuppressed sale creation, handover and per-side introductions only. No historical scan. [Jobs](jobs.ts) are created with the business change. Capture uses the same locked scope for late eligibility checks and duplicate suppression. Existing Studio email rendering supplies HTML, with a separate text alternative. The agency sender uses the existing resolver. Independent captures use synthetic addresses and the agency or business theme. Calendar samples share a stable opaque UID and increasing sequence. Chasers follow configured London calendar days. New starts replace outstanding 24-hour and 1-hour reminders. Past thresholds and reminders within 15 minutes of booking are skipped.
* **Work.** In the local simulation, an explicit drain processes up to 100 due rows. The test advances a controlled clock. Personal reminders and snoozes are read separately from delivery. The existing Hub diary, schedule board, reminder rows and To-Do components open the appointment. After the end there is one linked task. Recording an outcome closes it. A checked task cannot set attendance. An explicit request for contact creates a distinct callback.

### Evidence and release boundary

[Database scenarios](../../../e2e/appointment-operations.mts) use synthetic self-managed and independent hosts. The combined runner passed 51 tests including its parent, two browser scenarios, rollback, access, replay, conflict, recovery, lost consent, suppression, Sunday capture, snooze and outcome handling. The three new relations gave these effective test-role results.

```text
relation               relrowsecurity  anon_read  browser_write
AppointmentConnection  true            false      false
AppointmentJob         true            false      false
AppointmentSync        true            false      false
```

**9. Local pilot rehearsal only.** In a local incident, disable automatic triggers first. Stop draining before examining counts by state, overdue work, review rows and protected slots. Never retry an ambiguous result until its operation ID has been reconciled. Disable the simulation and direct switches to hide entry points. Preserve the tables and old grants for scoped reconciliation. Do not drop history, bulk release holds, or send queued work on restart. Turning a flag off never proves an external cancellation.

Outstanding before shared use

1. Supply separately approved calendar accounts and isolated redirect registrations. Replace the local provider adapter with delegated consent, actual free/busy pagination, provider event readback, cancellation and meeting recovery. Verify revocation, unsupported plans, calendar selection and permissions per account. No production provider transport exists here.
2. Exercise the actual signed-in agency and independent destinations and the unauthenticated Next cookie flow. Replace the process-only limiter and simulated links. Verify branding, image access, accessibility, task visibility, real sender routing, consent, delivery callbacks, retained-message lifetime and calendar imports before an external test.
3. Implement and supervise the network claim/acknowledgement boundary, reconcile ambiguous sends, schedule and monitor the worker, and integrate existing sale lifecycle retirement at every production mutation boundary. Test shutdown and rollback before shared migration. The local transaction models a capture, not a network send.
4. Verify restricted and eligible signed-in Help readers. Private proposals W115 `appointments.connections` (title, answer, video, retry) and W116 `appointments.invitations` (title, answer, client, reminders, retry) have no previously published copy. The W114 `appointments.direct` book key now distinguishes manual links. [Proposed wording](../../command/help/appointment-drafts.ts) and [evidence, roles and reasons](../../command/help/registry.ts) stay private pending owner approval and separate publication. Check the [manual list](../../../docs/active/ELLIS_MANUAL_TODO.md) before any pilot.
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
