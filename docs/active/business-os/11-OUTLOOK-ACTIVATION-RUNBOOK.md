# 11 — Outlook/Graph outreach activation runbook (Batch 5 §6 — PREPARED, NOT EXECUTED)

**Status: procedure only. No live connection exists, no tenant changes have
been made, no send has occurred. Every step below requires separate explicit
founder authorisation to execute.**

Prepared 2026-12-13. Engine: `lib/outreach/graph-dispatch.ts` (gates, mandatory
sync, transport, reconciliation) + `lib/integrations/outlook/graph-mail-client.ts`
(live client — mocked-only so far). Mailbox: the dedicated shared mailbox
`hello@salesprogressorapp.co.uk` (created; SPF/DKIM/DMARC verified PASS to the
controlled Gmail test recipient — founder, Batch 5 §2). Credential: the
founder's licensed member account with Full Access + Send As on the shared
mailbox.

## Honest state (answers §2.2)

**Sent Items reconciliation is NOT verified.** Successful SPF/DKIM/DMARC
delivery of a manually-sent message proves mailbox + DNS, not the engine. The
specific unverified claims are: (a) a draft created via Graph with
`Prefer: IdType="ImmutableId"` keeps the same id after send (Drafts→Sent
Items); (b) our Sent Items delta sync lands that id in the ledger; (c)
`processOutreachInbox` matches it to the ProspectEmail and stamps
contacted-on-confirmation. These are verified only by Phase D below. Until
then, nothing in the system may claim mailbox-confirmed sending works live.

## Phase A — Entra app registration (tenant admin; ~15 min)

1. In the existing TSP Entra app registration (the one the filing integration
   uses), **add** delegated permissions: `Mail.ReadWrite.Shared` and
   `Mail.Send.Shared`. Do NOT remove the filing scopes (`Mail.Read`,
   `Mail.Send`, `User.Read`, `offline_access`).
   - `.Shared` variants are required because every call targets
     `/users/hello@salesprogressorapp.co.uk/…` from the member credential;
     plain `Mail.ReadWrite`/`Mail.Send` only cover the signed-in user's own
     mailbox.
   - `Mail.ReadWrite.Shared` (not `Mail.Read.Shared`) because dispatch CREATES
     drafts in the shared mailbox.
2. Grant admin consent for the tenant (two delegated scopes, no application
   permissions — the app can act only as the signed-in member, never
   tenant-wide).
3. **Grant NOTHING in Entra beyond these delegated scopes.** Microsoft RBAC
   for Applications unions with Entra grants; keeping Entra minimal keeps the
   blast radius at "what the member account can already do".
4. Record date + screenshot of the consented permission list in doc 02.

## Phase B — separate outreach OAuth connect flow (code, one small diff)

Deliberately NOT built in Batch 5 (a dormant OAuth endpoint would ship dead —
Law 13); it is the first code step of the activation batch:

1. `lib/integrations/outlook/config.ts`: add
   `OUTREACH_OUTLOOK_SCOPES = ["offline_access","User.Read","Mail.ReadWrite.Shared","Mail.Send.Shared"]`.
2. Connect route: reuse the existing authorize-URL builder with the outreach
   scope string and a state value carrying `purpose:"outreach"`; superadmin-only
   entry point in Command Centre (Growth → Inbox header).
3. Callback: on `purpose:"outreach"` state, store the OutlookConnection with
   `purpose:"outreach"` (existing encrypted token storage; `email` = the
   MEMBER's address — the shared mailbox has no sign-in). The filing sync
   explicitly excludes `purpose:"outreach"` rows (already true in code:
   `app/api/cron/outlook-sync/route.ts`, `app/api/integrations/outlook/sync/route.ts`).
4. Env: set `OUTREACH_MAILBOX_ADDRESS=hello@salesprogressorapp.co.uk`
   (production). Leave `OUTREACH_DISPATCH_ENABLED` UNSET.

## Phase C — negative tests (before any send; kill-switch still off)

Run with the live connection established but `OUTREACH_DISPATCH_ENABLED` unset:

1. **Isolation, code level:** call the live client against any OTHER mailbox
   address — all four methods must throw `Refusing … for non-outreach mailbox`
   (unit-asserted already; re-run live once).
2. **Isolation, tenant level:** from PowerShell with the Microsoft Graph
   module, `Test-ServicePrincipalAuthorization` (RBAC for Applications
   assessment) against a mailbox the member has NO rights over — expect
   denied. Attempt `GET /users/<another-user>@…/messages` with the outreach
   token — expect 403/ErrorAccessDenied. Record both outputs.
3. **Kill-switch default:** hit the dispatch cron with CRON_SECRET — response
   must be `blocked: kill_switch_off…`. Flip nothing yet.
4. **Sync path:** temporarily allow sync only (sync runs inside the cycle and
   is blocked by the kill-switch gate BEFORE any Graph call — so verify sync
   via a one-off guarded script or by enabling dispatch in a non-send window,
   below) — simpler: proceed to Phase D which verifies sync and send together
   under controlled conditions.

## Phase D — controlled first send (the Sent-Items reconciliation verification)

Recipient: the founder's Gmail address ONLY (approved controlled test
recipient). Use a synthetic prospect whose email is that Gmail address, in a
single-step test campaign. Window: a quiet business-hours slot.

1. Pre-checks: Growth → Inbox shows mailbox healthy; `OUTREACH_MAILBOX_ADDRESS`
   set; warm-up cap irrelevant (1 send).
2. Set `OUTREACH_DISPATCH_ENABLED=true` (production env var; redeploy).
3. Trigger one dispatch cron tick. Expected evidence chain, in order:
   a. cycle result `ran:true`, tally accepted=1;
   b. ProspectEmail row: `sendState:"accepted"`, `sgMessageId` = immutable id;
   c. Gmail receives the email; SPF/DKIM/DMARC PASS headers; From = the
      SHARED mailbox (not the member address); unsubscribe link present;
   d. within one sync cycle: ledger row folder `sentitems` with the SAME
      providerMessageId; classification `sent`; matched to the ProspectEmail
      (Growth → Inbox "Sent — mailbox-confirmed" + funnel `mailboxConfirmed` 1);
   e. prospect stamped contacted (`lastContactedAt`, status `new→contacted`) —
      ONLY after (d), never at (b). Verify timestamps prove the order.
4. Reply from Gmail with "unsubscribe" in the subject → next cycle: prospect
   `optedOutAt` set, flows halted, reply visible in Growth → Inbox opt-outs.
5. **Immediately set `OUTREACH_DISPATCH_ENABLED` back to unset** until the
   pilot is separately authorised.
6. Record every artefact (cron responses, row snapshots, Gmail headers,
   screenshots) in doc 02 against requirement G2a. Only then may "Sent Items
   reconciliation verified" be marked true.

Failure handling: any step failing → kill-switch stays off, record the
failure, no retry-tinkering in production; reproduce in the isolated harness.

## Phase E — pilot preconditions (gate list; all must be true)

1. Phases A–D recorded complete in doc 02.
2. Compliance: privacy-policy section published (doc 10 C), LIA signed off
   (doc 10 B), first-email template links the policy.
3. Interested-reply response workflow exists (Batch 5 §3.6 finding — currently
   missing: there is no in-app way to REPLY to an interested prospect; the
   founder replies from the mailbox directly until the authorised inbox-reply
   feature lands).
4. Warm-up ladder active (8/day tier 1) and single-mailbox ceiling respected.
5. Research batch promoted only via the guarded paths (first confirmed
   outreach or manual promotion).
