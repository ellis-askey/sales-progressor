---
name: cadence-migrations-applied
description: Rolling log of which Cadence/Elevra migrations are live in the single Supabase DB
metadata: 
  node_type: memory
  type: project
  originSessionId: 5479a8e5-1d1e-4389-9670-d90126b53736
---

Elevra runs ONE Supabase project (tggirkpgbihcckbzgcgb) — no staging/prod split. Migrations are applied by Claude directly via `scripts/db/apply-migration.cjs` (reads `SUPABASE_DB_URL` from `.env`), then logged in `docs/active/schema-verification.md`. Most migration files include a `notify pgrst, 'reload schema'`; when a file misses it, fire it separately (0227 and 0228 precedent).

Applied through **0228** (as of 2026-08-17):
- 0224 coach enquiries · 0225 session reschedules · 0226 workout block results · 0227 template categories (all 2026-08-12/13)
- 0228 note categories + client sharing (2026-08-17): `notes.category` (optional), `notes.visibility` private/shared + `shared_at`, `notes_client_shared_read` RLS so clients read shared notes ([[cadence-app]]).

Check `docs/active/schema-verification.md` (Applied log table) before offering any migration; append there and here when new ones land.
