---
name: project-mailbox-smtp-send
description: "Mailbox SMTP sending (send as agent's own address via their provider, no DNS) — built for Danny's eXp; LIVE PROD 2026-09-18 (full staging→master push, Vercel green)"
metadata: 
  node_type: memory
  type: project
  originSessionId: 598a7839-4925-4d50-b807-01529f5cc070
---

Mailbox sending arc, built 2026-09-17 for Danny Bailey's eXp UK mailbox (danny.bailey@expuk.com). eXp IT refuses DNS changes so SendGrid domain auth is permanently dead for expuk.com — but eXp mail is Zoho EU-hosted (imappro/smtppro.zoho.eu, confirmed from Danny's screenshots) and Zoho app passwords need no eXp sign-off.

**What shipped (7 commits on staging, NOT pushed):** fc8553da+5b025fb2 Zoho/expuk IMAP presets; a1c0a66e schema (sendEnabled/smtpHost/Port/Secure/VerifiedAt/LastError/FailCount on ImapConnection, additive migration 20260917200000); 3167cd95 lib/integrations/smtp (nodemailer v7 pinned to satisfy next-auth peer range — do NOT bump to 10; compose-once raw MIME, byte-identical Sent-folder append via IMAP); cfd7d1cc routing in sendEmail/sendChainEmail (From matches send-enabled connection → SMTP, any failure → SendGrid fallback from updates@ with reply-to agent) + mailbox tier in agency-sender.ts BELOW SendGrid verified-domain tier; e63fdc02 connect-flow toggle + /api/integrations/imap/send + self-addressed test email; d584f606 auto-disable after 2 consecutive send-time auth failures + one-off agent notification (idempotent via guarded updateMany).

**Trade-offs accepted:** SMTP sends get no SendGrid analytics/open-tracking/ASM unsubscribe. Zoho daily send caps (~50-500) fine for per-file traffic.

**Danny's steps once live:** generate Zoho app-specific password (Zoho Accounts > Security), connect danny.bailey@expuk.com in Account > Connections (preset auto-fills, one paste), leave "Also send from this address" ticked; test email lands in his own inbox.

**Also fixed same run:** server-only was a phantom dep (never declared) — now declared + jest stub in test-utils/server-only-stub.js; 4 stale test suites repaired (7d62e591). Full suite green 74/895 at close.

**Audit close-out (2026-09-17):** full-cycle audit passed — matching is owner-scoped everywhere incl. cron (per-connection impersonation); double-log from Sent-capture fixed via sp- Message-ID stamp + ingest skip (add1830b, PUSHED prod); stale-enabled-row UI trap fixed (bc662f78). IMPORTANT Danny order: connect eXp inbox (send tick will be REFUSED while sign-in is dannybaileyproperty — guard by design) → Ellis flips sign-in → Danny presses Turn on sending. Known accepted edge: an outsourced agency director who connects + enables their approved-sender mailbox routes outsourced sends through it (opted-in, copy is accurate; SendGrid bounce visibility lost for those).

**Phase 2 (same day, PUSHED prod up to 7d62e591; later commits staging-only):** provider-tile Connections card rebuild (540b0062): brand-mark tiles (Gmail/Yahoo/iCloud/Zoho/eXp UK/Other, components/account/provider-logos.tsx), per-provider app-password guides (eXp copy = Ellis's approved strings), send option rendered only where true via sendState from status (sends/offer/domain_covered/not_sign_in/unavailable, f0da1219 + server guards in enableMailboxSending), card note stating current outgoing address. be470cbc: resolveSenderForTransaction prefers sign-in-matching verified email, then sign-in mailbox, then legacy pick — stops chases leaking from an old verified domain after a sign-in switch. SENT_ITEMS_ENABLED confirmed LIVE in prod by Ellis (TODO doc corrected 036738a9). Sender hierarchy: verified DNS domain > sign-in mailbox > SP fallback; sending ONLY ever on the mailbox matching User.email. Danny plan: connect eXp inbox w/ send, then switch his sign-in to danny.bailey@expuk.com (updates@dannybaileyproperty goes dormant).

**2026-09-18: WHOLE ARC LIVE IN PROD.** Ellis ordered a full push of all TSP work; staging fast-forwarded to master at 2d5104d1, Vercel Production + Preview both green. No migrations rode along (the arc's additive migration had already deployed). Danny's manual steps above are now unblocked.

Related: [[project_email_ingestion_imap]], [[reference_agency_sender_policy]], [[reference_change_agent_login_email]]
