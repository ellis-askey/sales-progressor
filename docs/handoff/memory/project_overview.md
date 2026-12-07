---
name: Project Overview
description: Sales Progressor rebuild — what the product is, tech stack, build phases, and current build status
type: project
originSessionId: 10533099-d450-40ae-8d55-65901f687543
---
> **CORRECTION (2026-11-01): for current product/stack/stage facts see `docs/PRODUCT_TRUTH.md` (repo).** This is a 2026-04 build snapshot and is largely historical now:
> - **It is deployed** — the platform is LIVE on Vercel (prod). "Vercel (not yet deployed)" below is outdated; stack is now Next.js 16.
> - The "11 Hartwell transactions", test-account list, and portal demo tokens below are **stale seed/test data**, not current.
> - The env-var literals below (NEXTAUTH_SECRET, RESEND_API_KEY, CRON_SECRET) are stale local values — do not treat as current.
> Durable bits that still hold: dev server on **:3001**, the `/portal/[token]` login-less portal, the milestone/reminder engine concept. Original retained below as historical.

Sales Progressor is a transaction management and workflow platform for residential property sales. Coded rebuild of an existing Bubble app.

**Why:** Replace manual chasing, spreadsheets, and inbox-led progression with a structured system for estate agents and sales progressors.

**Stack:** Next.js 15, TypeScript, Tailwind, Postgres (Supabase), Prisma, NextAuth v4, Vercel (not yet deployed).

**Dev server:** Run `npm run dev` from `C:\Users\ellis\Downloads\Sales Prog App\full`. Currently starts on port 3001 (3000 may already be in use from a previous run).

**Key env vars (in .env.local):**
- DATABASE_URL — Supabase pooler connection
- DIRECT_URL — Supabase direct connection (used by prisma CLI)
- NEXTAUTH_SECRET — supersecret123
- NEXTAUTH_URL — http://localhost:3000
- RESEND_API_KEY — re_Hoc8C8jn_...
- CRON_SECRET — sp-cron-a7f2k9x4m3

**DB note:** Direct Node.js scripts cannot connect to Supabase (both pooler and direct URLs fail outside Next.js). Use the running dev server or API endpoints for DB operations. `npx prisma db push` and `npx prisma generate` work fine via CLI.

**What is built (as of 2026-04-21):**
- Auth: magic link via Resend. Admin logins: ellisaskey@googlemail.com, ellis@thesalesprogressor.co.uk
- DB: Supabase Postgres, 11 realistic Hartwell & Partners transactions
- Dashboard (/dashboard): transaction list, filters, forecast strip, task summary
- Transaction detail (/transactions/[id]): Overview, Milestones, Reminders, To-Do, Activity tabs
- Milestone engine, reminder engine, work queue (/tasks), to-do (/todos)
- Communications log, solicitor management, admin panel (/admin)
- AI chase message generation + email parsing (Claude API)
- Property intel (Land Registry price paid, EPC, Rightmove/Zoopla links)
- Chain management (chain visualization per transaction)
- Solicitor intel (performance stats per firm)
- Risk score widget + file health banner per transaction
- Agent portal (/agent/*): separate area for negotiators — dashboard, comms, analytics, completions
- Buyer/seller client portal (/portal/[token]): progress + updates tabs, no login needed
- Completing page (/completing): post-exchange files grouped by urgency
- Analytics page (/analytics)
- Reports page (/reports)
- Not Our Files page (/not-our-files): read-only view of agent-self-progressed files

**Two-sided architecture (built 2026-04-21):**
The platform has two completely separate sides:
1. **Agent side** (/agent/*): Negotiators see their own files (filtered by agentUserId). Full progression engine. Middleware redirects negotiators here automatically.
2. **Progressor side** (/dashboard etc): Only shows files where progressedBy = "progressor". Separate work queue, tasks, reminders.
- Schema field: `progressedBy` enum (progressor | agent) on PropertyTransaction
- Schema field: `agentUserId` on PropertyTransaction — the negotiator who added the sale
- New transaction form shows "Send to progressor" vs "Self-progress" choice for agents

**Test accounts:**
- Admin/progressor: ellisaskey@googlemail.com (magic link)
- Test agent: ellisaskey+agent@googlemail.com (magic link, role: negotiator)
- Agency: Hartwell & Partners (agencyId: cmo6cx07s0000i8858x1v2zmv)

**Test data state (as of 2026-04-21):**
- 5 transactions set to progressedBy=agent, agentUserId=agent account: 14 Elmwood Ave, 83 Victoria Park Rd, Flat 9 Victoria House, 19 Arley Hill, 22 Pemberton Rd
- Remaining transactions: progressedBy=progressor

**Pending issue:**
- After switching to agent account, must hit /api/dev-seed-agent THEN sign out + back in to get session with correct agencyId. Delete /app/api/dev-seed-agent/route.ts once confirmed working.

**Buyer/seller portal tokens (no login needed):**
- Robert Fielding (vendor, 14 Elmwood): /portal/0fd82f1b-93ff-4d61-9453-a473d2637a9a
- Diana Forsythe (vendor, 83 Victoria Park): /portal/8069b7d8-2662-44be-b449-db3ea0d746f8
- Marcus Webb (purchaser, 14 Elmwood): /portal/9d1d28be-78a3-4a04-b9a1-fe21c02bd9b3
- Tom Ashworth (purchaser, 83 Victoria Park): /portal/6d6b8644-c2e4-40a2-9787-4bfdf61d804a

**How to apply:** DB schema changes use `npx prisma db push`. Seed: `npx prisma db seed`.
