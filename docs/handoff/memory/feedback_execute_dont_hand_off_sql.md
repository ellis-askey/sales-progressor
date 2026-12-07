---
name: feedback-execute-dont-hand-off-sql
description: "For any SQL work in Cadence — migrations, DDL, RPC changes, data ops — execute directly via SUPABASE_DB_URL; never hand back SQL to paste"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 3d26f1eb-b31f-4eac-b068-ec07f34f2f56
---

For **any** SQL work in Cadence — schema migrations, RPC create/replace, data operations, ad-hoc queries — execute it directly against the DB. Never hand Ellis SQL for him to paste into the Supabase SQL editor.

**There is ONE database.** Cadence/Elevra has a single Supabase project — no staging vs production split. Never propose "apply to staging first, then production" or hold anything back for a second environment. Apply once, directly, verify, done. (Ellis corrected this on 2026-07-27 after I offered a staging-first flow.) The migrations README's staging language was updated the same day to match.

**Why:** Confirmed as a durable rule on 2026-07-27 after a paste-and-run cycle produced two ping-pong 42703 hotfixes (0216, 0217) that could have been one round-trip. Ellis: "make it a rule that SQL is always entered so we never encounter these errors again". Every past SQL-related bug (dollar-quote breakage, wrong tab paste, silent typos) was a symptom of the paste-run gap, not something inherent to the SQL itself. Original rule was scoped to destructive ops; expanding to all SQL.

**How to apply:**
- Direct Postgres URL lives in `SUPABASE_DB_URL` in the Cadence repo's gitignored `.env` at `C:\Users\ellis\Downloads\cadence-build-package\cadence-build-package\.env`. Verified working on 2026-07-27.
- Runner: one-shot node script using the `pg` package (already in Cadence's node_modules). Read the URL from `.env` directly rather than requiring `dotenv`:
  ```js
  const url = fs.readFileSync('.env', 'utf8')
    .split('\n')
    .find(l => l.startsWith('SUPABASE_DB_URL='))
    .slice('SUPABASE_DB_URL='.length)
    .trim();
  const c = new Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  ```
- Pipeline per migration: write the .sql file → commit it → apply via node → verify with a follow-up SELECT that proves the intended effect (column exists, RPC created, row count changed) → tell Ellis "0XXX applied, here's what changed" instead of "paste this SQL".
- Log the actual SQL being run so it's auditable in the chat transcript.
- For destructive ops (DELETE without WHERE, DROP, TRUNCATE, mass UPDATE), still flag and wait for confirmation before executing. Non-destructive DDL / `create or replace` / additive migrations run without asking.
- If a migration fails, iterate against the DB directly. Fix, re-apply, verify. No "here's a v2 of the SQL, paste this instead" round-trips.

**Applies to:** Cadence only. Sales Progressor doesn't have this connection set up.

Related: [[project-cadence-migrations-applied]] — still worth updating the applied-migrations log after each run so the memory of "what's live" stays current.
