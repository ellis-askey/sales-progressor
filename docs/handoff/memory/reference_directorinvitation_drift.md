---
name: reference_directorinvitation_drift
description: DirectorInvitation has NO CREATE TABLE migration (db-push origin); cancelledAt column drifted out of prod and was hand-added 2026-09-14
metadata: 
  node_type: memory
  type: reference
  originSessionId: e3298f13-6b56-4dcd-95a3-f2c20a39c083
---

`DirectorInvitation` was originally created via `prisma db push`, so it has **no `CREATE TABLE` migration** anywhere in `prisma/migrations/`. A DB built purely from migrations would lack the table. Both staging and prod have it (from db push), so day-to-day is fine, but any code that reads a column not backed by a migration can crash prod.

This bit us on 2026-09-14: the Command Centre agency setup-readiness board (`lib/command/agency-readiness.ts`) filtered `directorInvitation.groupBy({ where: { cancelledAt: null } })`, but `cancelledAt` (in schema.prisma) had never been migrated into the DB → `/command/agencies` threw `P2022: column does not exist`. Fixed by migration `20260914210000_director_invitation_cancelled_at` (`ALTER TABLE ... ADD COLUMN IF NOT EXISTS "cancelledAt" TIMESTAMP(3)`), hand-applied to staging + prod (session pooler) and `migrate resolve --applied` on both ledgers. NegotiatorInvitation already had `cancelledAt`.

Lesson: before shipping code that reads a rarely-used column, probe prod for the column (erroring `SELECT "col" FROM "T" LIMIT 1` via `prisma db execute --url`), especially on db-push-origin tables. See [[feedback_prod_migrations_via_migrate_deploy]].
