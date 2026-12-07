---
name: progression-sender-ladder
description: Client-facing sender ladder for outsourced files BUILT 2026-10-21 (2be73273 + 0892b7c4 staging UNPUSHED) — progressor's own domain never faces clients; stress test owed
metadata:
  type: project
  originSessionId: 858750b5-752d-473f-be6a-919342214055
---

Born from the Key To Completion audit (Jo Saunders, jo@keytocompletion.co.uk, 40 files / 4 agencies): 72 delivered intro emails (30 sales, Naked/Fearn/Hopcroft, 16-19 Oct, pre-fix window) + ongoing Knights Residential client chases all carried Reply-To jo@keytocompletion.co.uk (+ footer). Root cause: Knights link row has NO per-company sender; agency tier blocked because Knights has TWO prog companies (**Annie = owner of Moves By Wright**, annie@knight-residential.co.uk is HER provisioned address — never the agency owner).

**Plan doc: docs/active/progression-sender-ladder/PLAN.md** (invariants section = the stress-test spec). Founder-approved ladder, client-facing From on external-business outsourced files: (1) per-(company,agency) provisioned sender → (2) agency sender single-progressor-only → (3a) minted {first}@progression.{domain} when agency delegated inbound subdomain via ONE MX record (From=ReplyTo, everything to it hits sendgrid-inbound webhook → filed by sender-match + ALWAYS forwarded to progressor's real inbox, zero-loss) → (3b) domain-auth-only: From {first}.updates@{domain}, ReplyTo = per-file reply-capture alias (REPLY_CAPTURE_DOMAIN live in prod; webhook files + forwards) → (4) updates@tsp + capture alias. Login email = ReplyTo ONLY if REPLY_CAPTURE_DOMAIN unset. Business's OWN domain deliberately excluded from client-facing (agent-facing only). Footer prints visibleEmail (branded From), never capture alias/login. Minted name clash rule: surname initial when another company at the agency shares the first name.

Built: lib/progression/sender.ts resolveOutsourcedClientSender (+mintedLocalPart), agency-sender.ts + send-outsource-intro.ts wired, client-chase-digest footer, VerifiedDomain.inboundHost/inboundMxValid/inboundCheckedAt (migration 20261021160000, staging DB applied), registerInboundParseHost (SendGrid parse API), check-domains cron MX check, sendgrid-inbound webhook handleMintedInbound. 13 ladder tests green (incl. the Annie rule). **UNPUSHED staging; Ellis will ask for FULL REPORT + STRESS TEST** (dry-run resolver over all prod outsourced files before/after is the obvious harness). Jo's instant config fix remains: provision Knights sender via her Clients screen.
