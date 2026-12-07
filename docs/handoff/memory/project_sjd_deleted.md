---
name: project_sjd_deleted
description: SJD Sales Progression (Sarah Derry) hard-deleted from prod 2026-10-03; will rejoin in new year with a fresh account
metadata: 
  node_type: memory
  type: project
  originSessionId: 555dde7b-5527-4bdf-8267-d103f217f08a
---

**SJD Sales Progression** (agency `cmucnfcpi000211od8lu4hhhe`, created 2026-09-22, trial/standard tier) was **hard-deleted from prod on 2026-10-03** at Ellis's request. They decided not to use TSP for now and plan to **rejoin in the new year by creating a brand-new account** — so if a "Sarah Derry / SJD Sales Progression" signup appears later, that's expected, not a duplicate to merge.

Deleted: the agency, both users (Sarah Derry `sarah@sjdsalesprogression.co.uk` director + Sarah Derry `leahd1230@googlemail.com` viewer), 3 test transactions, 2 chains, and ~380 related rows (milestones, reminders, chaseTasks, 70 outbound emails, contacts, time sessions, 17 milestone-email overrides, 20 agency-email-edits, verified domain sjdsalesprogression.co.uk, etc.). Nothing exchanged, nothing billed, no cross-agency chain links, no CRM/prospect records. Verified isolated before deleting; executed as one atomic transaction; post-check all zero.

**Deletion method note (reusable):** the generated Prisma client is often AHEAD of prod (schema drift, e.g. `PropertyTransaction.businessBilledAtExchange` not on prod), so `findFirst`/`findMany` without explicit `select` throws P2022. For prod data surgery use **raw SQL** (`$queryRawUnsafe`/`$executeRawUnsafe`) which only references columns you name and still honours DB-level ON DELETE CASCADE. Delete `PropertyTransaction` + `PropertyChain` first and let the cascade clear all children (don't hand-delete tx-children — `ChaseTask.reminderLogId`→`ReminderLog` is a non-cascade FK that breaks naive child ordering). Connect to prod via the session-pooler `DIRECT_URL`. See [[reference_deploy_db_architecture]].
