---
name: flags-live-in-vercel
description: "Repo .env files and docs are NOT ground truth for prod feature flags — verify via `npx vercel env ls production`; CLIENT_CHASE_ENABLED and EMAIL_AI_READ_ENABLED are SET in prod"
metadata: 
  node_type: memory
  type: reference
  originSessionId: c2aecb91-8c8a-4c38-8030-009b1fa5e772
---

Runtime feature flags for Sales Progressor live in the **Vercel dashboard env**, not the repo. The repo's `.env*` files and many docs (e.g. `docs/audits/PRODUCT_INVENTORY_2026-10-03.md`, `docs/active/client-chase-arc-complete.md`) describe flags as "off" that are actually ON in production.

**Verified 2026-10-12** via `npx vercel env ls production` (project `ellis-askeys-projects/salesprogressor`):
- `CLIENT_CHASE_ENABLED` — set in Production+Preview 142d ago. Ellis confirms client chasing runs daily. ON.
- `EMAIL_AI_READ_ENABLED` — set in Production ~26d before 2026-10-12 (agent-facing AI email suggestion chips likely live).
- `SENT_ITEMS_ENABLED`, `PROGRESSION_BUSINESSES_ENABLED`, PostHog keys etc. also set.

**Why:** An audit presented "client chase off for everyone" as fact from repo-only evidence; Ellis caught it because he uses the feature daily.

**How to apply:**
- Never claim a flag's prod state from repo `.env*` or docs. Run `npx vercel env ls production` (works, already authed) to see which vars exist.
- `vercel env pull` returns **empty strings for sensitive-type vars** — blank ≠ off (PROGRESSION_BUSINESSES_ENABLED pulls blank but is confirmed on).
- DB-backed switches (e.g. `SolicitorChaseSettings.enabledByDefault`) need a prod DB read — requires Ellis's explicit go-ahead (auto-mode classifier blocks PROD_DATABASE_URL queries, see [[execute_dont_hand_off_sql]]).
- Code-level gates (e.g. `MEDIANS_READY=false` hardcoded in `lib/services/fees.ts` / `milestone-staleness.ts`) ARE repo-verifiable.
