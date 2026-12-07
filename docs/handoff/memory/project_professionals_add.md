---
name: professionals-add-gated
description: Other professionals section on file Professionals tab; SUPERADMIN-GATED pending Ellis check; staging 70ae6e89 NOT pushed; ungate = one condition in OverviewPanel
metadata: 
  node_type: memory
  type: project
  originSessionId: 23ed23cb-4d61-4a13-871f-f5ddf8a34356
---

Built 2026-10-20 (commit 70ae6e89, staging, NOT pushed). "Other professionals"
section at the bottom of the file page's Professionals tab: Add a professional
(name, what they do, firm, email, phone), rows with mailto/tel links + edit
pencil, two-tap Remove in the modal, activity-logged. New table
TransactionProfessional (contact-card only — NO automation reads it, nothing
chases these people, per design agreed with Ellis).

GATED: renders only for `currentUserRole === "superadmin"` — Ellis checks it
first, then said "we'll ungate once complete and checked". Ungate = remove the
`showOtherProfessionals` role condition in
components/transaction/OverviewPanel.tsx (fetch + render sites, commented).

Migration 20261020231500_transaction_professionals applied to STAGING via
`prisma db execute --url <session pooler>` — NOT db push, because:
1. the direct DB host (db.<ref>.supabase.co:5432) is unreachable locally
   (IPv6-only); use the pooler.supabase.com:5432 session string from .env;
2. `prisma db push` is UNUSABLE on this repo: it wants to drop
   OutboundMessage.bodySearch (a deliberate raw-SQL tsvector column, 26k rows,
   used by Command Centre outbound search). Never run db push
   --accept-data-loss here.
Prod still needs `migrate deploy` when pushed. Also: `prisma generate` fails
with EPERM while the :3001 dev server runs (dll lock) — stop it, generate,
restart.

Background: Professionals tab = fixed wired slots only (2 solicitors, broker on
mortgage files, housing association on shared-ownership). Users wanted to store
surveyors/managing agents/extra contacts. Option 2 (wired surveyor slot etc.)
discussed but not chosen yet.
