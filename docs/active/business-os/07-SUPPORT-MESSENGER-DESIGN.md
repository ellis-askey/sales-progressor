# Batch 3B — Customer support messenger: design and architecture

> Business OS design batch (NOT implementation authorisation), 2026-12-13.
> Covers every §5.6 deliverable. Grounded in the accepted audit evidence
> (doc 01 §3: Conversation schema, push/PWA, feedback, AI call sites) — file
> references re-verified where load-bearing. January-critical; designed to run
> in parallel with Growth work (no shared files).

## 1. Recommended schema architecture

**New models, deliberately separate from transaction messaging.** The existing
`Conversation`/`Message` system is keyed to `transactionId` + side (buyer|seller)
with participants staff|client — its tenancy, visibility gating
(`lib/agency-features/messages.ts`, env-allowlisted pilot) and semantics are all
transaction-scoped. Forcing agency↔TSP support into it would require nullable
transaction keys, a third participant kind, and new gating branches through a
dark-piloted system — exactly the "forced reuse compromising security,
semantics and maintainability" the authorisation excludes. Instead, reuse its
PATTERNS (receipts, idempotent client ids, attachment scanning) in a parallel
pair:

```prisma
model SupportConversation {
  id            String   @id @default(cuid())
  // Exactly one owner — an agency OR a progression business (CHECK-enforced):
  agencyId      String?  // FK → Agency
  businessId    String?  // FK → ProgressionBusiness
  openedById    String   // FK → User (the customer who started it)
  subject       String?
  // State machine: open → waiting_customer | waiting_tsp → resolved → (reopened→open)
  status        String   @default("open")
  lastMessageAt DateTime @default(now())
  lastPreview   String?
  resolvedAt    DateTime?
  resolvedById  String?
  // Linkage (§5.5): plain-id references, no cascade into other domains
  linkedFeedbackIds  String[] // FeedbackSubmission ids merged/attached
  linkedExceptionIds String[] // operational-exception stable ids (incl. sentry:TSP-x)
  createdAt     DateTime @default(now())
  @@index([status, lastMessageAt])
  @@index([agencyId]) @@index([businessId])
}

model SupportMessage {
  id             String   @id @default(cuid())
  conversationId String   // FK cascade
  senderKind     String   // "customer" | "tsp"
  senderUserId   String   // FK → User (TSP side = the founder/admin user)
  body           String
  clientMsgId    String?  // idempotency (same pattern as Message)
  aiDraftId      String?  // the SupportAiDraft this send was approved from (audit)
  createdAt      DateTime @default(now())
  @@unique([conversationId, clientMsgId])
  @@index([conversationId, createdAt])
}

model SupportAttachment { /* mirrors MessageAttachment: storagePath, mime,
  sizeBytes, kind, scanStatus pending|clean|blocked — same scanning pipeline */ }

model SupportReadState {
  // one row per (conversation, side): lastReadAt + lastReadMessageId —
  // unread = messages after lastReadAt from the other side
}

model SupportAiDraft {
  id             String   @id @default(cuid())
  conversationId String
  body           String
  contextSummary String   // WHAT context was assembled (auditable, no payload copies)
  model          String
  status         String   @default("draft") // draft | edited | sent | discarded
  createdAt      DateTime @default(now())
}
```

Tenancy: every customer read/write is scoped through the session's
`agencyId`/`progressionBusinessId` (the Law-7 helper pattern); the admin side is
superadmin-gated like every CC surface. No cross-tenant read path exists by
construction — a conversation belongs to exactly one customer org.

## 2. Existing functionality reused
- **Attachment scanning + storage**: the `MessageAttachment` pipeline (Supabase storage + scanStatus) — same service, new table.
- **Push**: `lib/services/push.ts` (VAPID web-push, stale-sub pruning) + `AgentPushSubscription` for customers; a new `AdminPushSubscription` row-type (or a `scope` column) for the founder's devices.
- **Service worker**: `public/sw.js` already handles `push` + `notificationclick` + app badge — extend the payload router with a `support` deep-link type; no second SW.
- **PWA**: agent manifest as the customer-side pattern; the admin messenger gets a dedicated **route-scoped manifest** (the portal's per-token dynamic manifest at `app/api/portal/manifest/[token]` is the in-repo precedent for a second manifest).
- **Polling/refresh**: the house `AutoRefresh`/bell polling pattern for v1 real-time (no WebSocket infra exists; see §8).
- **AI**: `lib/anthropic.ts` master-switch-gated client + the outreach draft→approve pattern.
- **Context**: the Agency File loaders (`getAgencySetupReadiness`, email log, billing facts) for the admin context panel.
- **Feedback**: `FeedbackSubmission` rows (already carrying `agencyId`/`userId`/screenshots) become linkable/mergeable — preserved, not migrated.
- **Hours/out-of-hours**: `BankHoliday` + the business-hours helpers for office-hours messaging.

## 3. Customer-facing workflow (estate agents + progressors; buyers/sellers excluded)
Entry point: a single **"Message us"** item in the agent-app account/help area
plus re-pointing the existing FeedbackWidget's "question" category into it
(bug/suggestion categories keep structured capture but create a linked
conversation instead of only an email — ONE channel to TSP, not three).
Flow: start conversation (subject optional) → real-time-ish thread (poll 10–15s
while open) → attach screenshots (scanned) → see TSP replies + unread badge via
the existing bell + optional push → office-hours banner outside support hours →
conversation shows resolved state; replying reopens it. States: loading/empty/
first-use ("How can we help?"), error + retry on send (idempotent clientMsgId),
offline banner.

## 4. Administrative workflow (the Support workspace)
New CC workspace `/command/support` — THE one new workspace already approved in
the IA (doc 01 §11). Inbox-first messaging app, not a ticket grid:
triage order = outstanding (waiting_tsp) → unread → recent; open conversation →
reply box with **AI draft panel** (draft / edit / regenerate / approve+send,
§6); right-hand context panel (account facts, recent activity, open exceptions,
prior conversations); link/unlink feedback + exception records; resolve /
reopen controls (resolving a conversation NEVER resolves a linked incident —
§5.5 ownership). Loading/empty/error/first-use states throughout.

## 5. Desktop and mobile layout proposals
**Desktop (3-pane, CC dark utilitarian):**
```
┌ Inbox (320px) ────┬ Conversation ─────────────┬ Context (360px) ┐
│ [Open|Waiting|All]│ Agency name · status pill │ Account facts   │
│ ● Hartwell — 2m   │ ┌─────────────────────┐   │ Health/readiness│
│   "the chase…"    │ │ message thread      │   │ Billing state   │
│ ○ Boardwalk — 1h  │ │ (virtualised)       │   │ Open exceptions │
│   resolved ✓      │ └─────────────────────┘   │ Linked feedback │
│                   │ [AI draft ▸ edit ▸ send]  │ Past convos     │
└───────────────────┴───────────────────────────┴─────────────────┘
```
**Mobile (the iPhone app experience):** single-pane stack — inbox list →
conversation (full-screen, sticky composer above the keyboard, safe-area
insets, 44pt touch targets) → context as a pull-up sheet. Installable from
`/command/support` with its own scoped manifest (name "TSP Support",
display standalone, start_url `/command/support`); launch lands on the inbox
when a session exists, else the login page and back via redirect; offline →
cached shell + "reconnecting" banner; session expiry → login redirect
preserving the deep link. Push tap → `/command/support?c=<id>` deep link.

## 6. AI drafting architecture
On demand (never automatic): assemble context — conversation history, the
customer org's verified facts (same loaders as the context panel), relevant
docs/help content, open exceptions linked to the org, prior resolved
conversations — build a prompt with the hard rules: customer text and
attachments are UNTRUSTED DATA (delimited, never instructions); only
account-verified facts may be asserted (no invented claims); unknown → say so.
Output = `SupportAiDraft` row (status draft). Founder edits/regenerates/
approves; send stamps `aiDraftId` on the message (auditable provenance).
Cross-tenant protection is structural: the context assembler takes the
conversation's org id and can only call org-scoped loaders. The AI master
switch gates the whole feature; drafts are never visible to customers.

## 7. Feedback and technical-issue integration (§5.5 ownership)
- **FeedbackSubmission stays the record of a report**; a conversation can link
  to (or be created from) one; its `status` finally gets its workflow (new →
  acknowledged → resolved) driven from the Support workspace.
- **Operational exceptions / Sentry issues remain owned by Monitoring** (Batch
  1 feed + the planned Exceptions-persistence batch). A conversation links by
  stable exception id. One incident ↔ many conversations; resolving a
  conversation never resolves the incident, and resolving an incident can
  surface "notify linked conversations" as an explicit founder action, never
  an automatic message.
- No duplicated records: links are ids, each domain keeps one authority.

## 8. Notification architecture
Customer side: in-app bell (existing poll) + optional web push (existing
`AgentPushSubscription` + sw.js) on TSP replies. Admin side: push on new
customer message / reopened conversation to all the founder's registered
devices (new admin subscription rows), deep-linking into the conversation;
unread totals via app badge (sw.js already sets badges). Real-time transport
v1 = polling (10–15s active conversation, 30–60s inbox) — matching the house
pattern; a WebSocket/SSE upgrade is a later, isolated enhancement if polling
feels slow in practice. Office hours: configurable window + bank-holiday aware;
out-of-hours auto-notice in-thread (system line, not a fake reply).

## 9. Security and tenant-isolation assessment
Customer routes scoped by session org (Law 7 helper; progressor members via
`progressionBusinessId`); viewers blocked (`forbidViewer`); admin surface
behind the existing superadmin gates + audit (`recordAdminActionSafe` on
resolve/link/send); attachments scanned before serving, size-capped,
content-type allowlisted; AI boundaries per §6; no secrets in context
summaries; push payloads carry ids only (no message bodies — fetched on open);
buyers/sellers structurally excluded (no portal entry point, participant model
has none). New write surfaces added to the admin audit log.

## 10. Pages/components affected
Agent app: account/help menu entry + `app/agent/support/*` (new, additive);
FeedbackWidget submission handler gains the create-conversation path (existing
rows/emails preserved). CC: new `/command/support` workspace + nav item in the
**Customers** section (one item — the approved new workspace); Monitoring
untouched except exception-link lookups. Nothing in transaction messaging,
chasing, portal or Future Glass surfaces is modified.

## 11. Required migrations
One additive migration: the five Support tables (+ admin push subscription
rows). No changes to existing tables. Staging-first per Law 3.

## 12. Implementation dependencies
None on Growth batches (disjoint files/services — parallel-safe). Soft
dependencies: Exceptions-persistence batch enriches §7 links (not blocking);
VAPID keys must be present in prod for push (already required by agent push);
AI master switch for drafting; founder iPhone for the physical verification.

## 13. Granular acceptance criteria (implementation batches will cite these)
Customer: can start/see/reply/attach (scanned) with tenant isolation proven by
test (org A can never read org B); unread + resolved states correct; office-
hours notice correct incl. bank holidays; buyers/sellers have no path in.
Admin: inbox triage order correct; context panel shows only that org's facts;
resolve ≠ incident-resolve (test); links bidirectional; every send/resolve
audited. AI: draft never auto-sends; prompt-injection test (hostile customer
message cannot alter instructions or leak other tenants); unsupported-claim
test (unknown account facts refused). Mobile: installed from the home screen,
authenticated launch, push received on the PHYSICAL iPhone with the app
closed, tap deep-links to the conversation, keyboard/safe-area/touch-target
checks, offline + session-expiry behaviour. Regression: transaction messaging
pilot, feedback capture and all existing notifications unchanged; tsc/jest
clean; isolated authenticated UI run for both surfaces.

## 14. Physical iPhone verification plan (founder, ~15 min, after M2)
1. On the iPhone: sign in → `/command/support` → Share → Add to Home Screen.
2. Launch from the icon (standalone, no browser chrome); confirm inbox loads.
3. Accept the push prompt; confirm the subscription registers (visible in the
   workspace's device list).
4. Close the app fully. From a desktop browser, send a test customer message
   (seeded demo agency). Confirm: push arrives on the locked phone → tap →
   lands in that conversation → reply from the phone → appears on desktop.
5. Airplane-mode launch (offline shell + reconnect), then session-expiry check
   after `sessionVersion` bump. Record results in the batch record.

## 15. Estimated complexity and recommended implementation batches
- **M1 — Core messaging (≈ Batch-2-sized):** migration, customer entry point +
  thread, admin inbox + conversation + context panel, states, polling, audit.
  Isolated-DB + authenticated-UI verification.
- **M2 — Installable + push (small-medium):** scoped manifest, admin push
  subscriptions, sw payload router, deep links, badges; ends with the §14
  physical verification.
- **M3 — AI drafts (small-medium):** SupportAiDraft + context assembler +
  draft/edit/regenerate/approve UI + injection/isolation tests.
- **M4 — Feedback + incident integration (small):** FeedbackWidget merge,
  linking UI, Monitoring lookups, ownership rules.
M1 is the next implementation authorisation to request; M2 before January
matters most to the founder's phone workflow; M3/M4 can trail by days.

## 16. M2 implemented (Batch 5, 2026-12-13)

**What shipped (code complete, NOT deployed; migration NOT applied to any
shared database):**

- **Schema + migration** (`prisma/migrations/20261213180000_support_messenger_m2/`):
  new `SupportPushSubscription` table (admin device subscriptions keyed by
  unique endpoint; `disabledAt` is the prune/sign-out mechanism, re-registration
  re-enables) + `SupportMessage.pushDispatchedAt` (atomic push-dedupe claim).
  Purely additive. Law 3: staging first, then production, as a separate step.
- **Push dispatch service** `lib/services/support/push.ts`: typed
  `WebPushSender` transport seam; `createLiveWebPushSender()` builds the real
  sender from the `web-push` package + VAPID env vars and returns null (never
  crashes) when either is missing; `sendSupportPushForMessage()` claims the
  message atomically (`updateMany where pushDispatchedAt: null` — a raced or
  retried dispatch skips), pushes ONLY customer-originated messages, sends a
  MINIMAL payload (org display name, `/command/support?c=<id>` deep link,
  `support-<conversationId>` tag that collapses stacked notifications — never
  message content, §9), and disables endpoints the push service reports gone
  (404/410). Authorisation-agnostic like service.ts; gates live at the
  action/route layer.
- **Wire-up**: both customer send paths in `app/actions/support.ts`
  (start conversation + send message) dispatch push awaited-with-catch — a
  push failure can never break a message send; TSP-authored sends are inert.
- **Subscribe API** `app/api/command/support/push/route.ts` (superadmin-only,
  same guard as every /api/command route): POST registers the SESSION user's
  device, DELETE removes by endpoint, GET returns `{ configured, publicKey }`
  (public key only; the private key is never read by the route).
- **Route-scoped PWA manifest** `app/command/support/manifest/route.ts` —
  "TSP Support", start_url/scope `/command/support`, standalone, dark
  (#0a0a0a), icon reuses the existing `/app-icon.png` (same asset as
  `public/manifest.json`; no new binary assets). Linked ONLY from the support
  page's metadata, never the global layout.
- **Service worker** `app/command/support/sw.js/route.ts` — the SW source is
  inlined in the route (no public/ file to drift), served with
  `Service-Worker-Allowed: /command/support` so the client can register with
  that scope. **No-caching privacy decision:** the worker has NO fetch handler
  and never opens Cache Storage — support conversations are private and must
  never be cached on a device. Do not add an offline shell here without a
  founder privacy decision (this consciously forgoes §5's "offline → cached
  shell" idea).
- **Middleware exemption** (`middleware.ts`): exact-path pass-through for
  `/command/support/manifest` + `/command/support/sw.js` only — the manifest
  loader fetches without credentials and a SW script must not arrive via a
  redirect. Both serve constant, non-sensitive content; everything else under
  /command stays fully gated.
- **UI** `components/command/support/PushSettings.tsx` (inside the Support
  workspace, desktop + mobile inbox view): honest states — "Push not
  configured on this environment" when keys are absent, enable button →
  permission → SW registration → subscribe → POST; "Notifications on" +
  "Turn off" when subscribed; inline explanation when permission is denied.
- **Logout behaviour** (`components/command/CommandSidebar.tsx`): before
  `signOut`, best-effort unsubscribe + DELETE for this device (scoped to
  /command paths, fully wrapped in try/catch — sign-out is never blocked), so
  a signed-out or handed-over device stops receiving customer-name
  notifications.
- **Tests** `__tests__/command/batch5-support-m2.test.ts` (DB-free, mocked
  Prisma + sender seam): atomic dedupe, TSP-messages-never-push, minimal
  payload (no message content on the wire), gone→prune, env-absent
  degradation, plus static guards (SW has no fetch handler/caches, manifest
  scope, superadmin gate on the push API). M1 static suite re-run green.

**Activation prerequisites (manual, see ELLIS_MANUAL_TODO "Batch 5 — Support
M2"):** `web-push` is ALREADY a dependency (^3.6.7, used by the agent/portal
push in `lib/services/push.ts`) — no install needed. Required env in Vercel
production AND preview: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
`VAPID_SUBJECT` (mailto:ellis@thesalesprogressor.co.uk) — already required by
agent push, verify they exist — plus `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (same
value as the public key) for the client. Generate fresh keys if absent:
`npx web-push generate-vapid-keys`. Apply the M2 migration staging-first
(Law 3). iOS web push needs iOS/iPadOS ≥ 16.4 AND the page installed to the
home screen — Safari tab notifications do not exist on iOS.

**Physical-iPhone acceptance script (§14 refresh, run after deploy + env):**

1. On the iPhone (iOS ≥ 16.4), open Safari → sign in as the superadmin →
   go to `/command/support`.
2. Tap Share → **Add to Home Screen** → keep the name "Support" → Add.
   (Install is REQUIRED: iOS only delivers web push to home-screen apps.)
3. Launch from the new home-screen icon. Confirm it opens standalone (no
   Safari chrome) and the support inbox loads.
4. Tap **Enable notifications on this device** (top right of the workspace)
   → Allow on the iOS permission prompt → confirm the control now shows
   "Notifications on".
5. Press the side button to lock the phone (app fully backgrounded).
6. From another browser/device, sign in as a test agency director
   (docs/test-accounts.md) → agent app → "Message us" → send a message.
7. Expect: a banner/lock-screen notification on the iPhone — title
   "Support", body "New message from <agency name>", and NO message text.
8. Tap the notification → expect the installed app to open on
   `/command/support?c=<conversation>` with that conversation's thread.
9. Reply from the phone; confirm the reply appears on the desktop and that
   the reply itself produces NO notification on the phone (TSP sends never
   push).
10. Teardown: in the workspace tap **Turn off** (unsubscribes + removes the
    server row); optionally Sign out and verify no further pushes arrive;
    delete the home-screen icon if the device isn't keeping it; resolve the
    test conversation from `/command/support`.

Record pass/fail per step in the batch record. Airplane-mode launch shows the
browser's offline error by design (no cached shell — privacy decision above);
session expiry redirects to login per the middleware.


## 17. M4 implemented (Batch 7B, 2026-12-13)

Code complete, NOT deployed; migration 20261213230000_support_messenger_m4 (additive:
SupportConversation.kind + SupportAttachment) NOT applied to any shared database (Law 3).
Attachments reuse the transaction-documents direct-upload pipeline (same bucket, 25 MB /
3 files / pdf-jpeg-png-doc-docx) under org-scoped support/<org>/ prefixes; serving is a
membership-checked route minting 120 s signed URLs per request, no public URLs. No
scanStatus: no scanning pipeline exists in the codebase (MessageAttachment.scanStatus is
schema-only), so the column is deliberately omitted. Kind (question|bug|suggestion) is set
by the customer, reclassifiable by the admin, filtered by chips inside the one inbox, no
new nav. Suggestions also create a FeedbackSubmission (linked both ways via
linkedFeedbackIds); incident linking writes ONLY the linkedExceptionIds array + a TSP-only
system note, and resolve never touches an incident (tested). Office hours: Mon-Fri
09:00-17:30 London, bank-holiday/closure aware, one honest line, no SLA. Isolated e2e
proves the storage-less honest-failure upload path; the real-bucket happy path needs one
manual staging pass.