---
name: project_email_ingestion_imap
description: Email ingestion — Outlook (live) + new IMAP connector (Gmail/any provider); provider-neutral engine; SHIPPED prod 2026-09-15
metadata: 
  node_type: memory
  type: project
  originSessionId: e3298f13-6b56-4dcd-95a3-f2c20a39c083
---

Agent email ingestion digests inbound mail onto property files (matching by people on the email vs contacts/solicitors/broker, then folder name, then postcode; forwarded-email inner-party fallback; de-dup; AI-into-MilestoneProposal via the outlook-sync cron). Originally **inbound only** (Ellis, 2026-09-15) — superseded 2026-09-17: the same ImapConnection can now also SEND via the provider's SMTP with the same app-password, see [[project_mailbox_smtp_send]].

Providers:
- **Outlook (Microsoft Graph)** — was already LIVE in prod (gated on `MICROSOFT_*` env; ~1 mailbox, 51 captured). The "not switched on" agents saw was localhost (no env there).
- **IMAP (Gmail via app-password, Yahoo, iCloud, custom domains)** — NEW, built + SHIPPED prod 2026-09-15. No global env needed (per-user app-password, encrypted via token-crypto/`ADMIN_TOTP_ENCRYPTION_KEY`). imapflow + mailparser. `ImapConnection` model. Agent UI: Account → Connections → "Gmail & other email" card beside the one-click Outlook card.
- **Gmail one-click OAuth** — DEFERRED (Phase 5): `gmail.readonly` is a Google restricted scope needing verification + paid CASA (weeks/months). Steps in docs/active/ELLIS_MANUAL_TODO.md. IMAP covers Gmail meanwhile.

Architecture (Phase 1 refactor): the match/ingest brain is provider-neutral in `lib/integrations/mail/*` (types/forwarded/match/ingest, `runMailboxSync`). Outlook (`lib/integrations/outlook/sync.ts`) and IMAP (`lib/integrations/imap/*`) are thin readers feeding it. Adding a provider = a reader, not a re-implementation.

Shipped as 4 commits (9b65c216 refactor, 78399d00 IMAP connector, adb6f914 UI, b7ce1653 cron) pushed staging+master 2026-09-15; `20260915120000_imap_connection` applied to prod on deploy. tsc clean; 23 email unit tests. The `server-only` jest gap (4 failing suites) was closed 2026-09-17: package declared + moduleNameMapper stub in test-utils/server-only-stub.js. STILL PENDING: live end-to-end proof against a real inbox (needs an app-password). See [[reference_live_email_copy]].
