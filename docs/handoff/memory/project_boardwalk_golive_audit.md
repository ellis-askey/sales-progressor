---
name: project_boardwalk_golive_audit
description: "Boardwalk Property Co go-live readiness audit (2026-11-09) — findings, fixes shipped, and operational decisions still open"
metadata: 
  node_type: memory
  type: project
  originSessionId: 5e8fd4dd-6033-4a67-8738-1915762a142b
---

Full go-live audit of **Boardwalk Property Co** (agency `cd56ae75c487eaa6d38e974a5`, inHouseProgressionEnabled), 2026-11-09, ahead of their 2026-11-10 go-live. All 43 active files are `self_managed`, migrated 4–5 Nov (silent import).

**Shipped + LIVE PROD this session** (master `6361d785`):
- **Visibility fix** (`792b9670`): an in-house progressor owns their book via `assignedUserId`, not `agentUserId`. That arm was only in reminders.ts, so progressors got false-empties AND the `agencyUserHasSelfManagedFiles` nav gate **locked Ruby out** of Chains/Reminders/Automated-emails (she's `agentUserId` on 0 files, progresses 22, and was on `fileViewMode=mine`). Fixed OR[agentUserId, assignedUserId] across hub, transactions (list+count+forecast ×2), chains ×4, analytics, work-queue, brokers, solicitors, self-managed-nav gate, global search. Strictly additive. See [[project_in_house_progression]].
- **Security** (`6361d785`): `lib/services/agent.ts` txWhere "mine" branch lacked `agencyId` → cross-tenant leak reachable via the untrusted `?user=` param on Analytics / analytics-preview / analytics-export (a director could read/export another agency's files). Fixed with an `agencyId` backstop. Pre-existing, not caused by the visibility fix.

**Audit verdicts (clean):** no client-email flood (all 43 `clientEmailsPaused=true`, chases parked in `client_emails_paused` fallback, never fired, `migratedAt` floor prevents retroactive burst); domain `boardwalkpropertyco.com` VERIFIED (dkim+spf), emailTheme+logo set; directors with `canViewAllFiles=false` (Jack/Millie/Nick) see all (flag ignored for directors); mailbox-filing tenant isolation holds (Oakhill fix); Sentry only transient Prisma deploy-blips.

**OPEN — operational, Ellis to decide (NO code pending):**
1. **Unpause plan.** `weeklyClientUpdatesEnabled=ON` and the Saturday weekly-update cron has NO migratedAt floor + NO env gate. Bulk-unpausing files before a Saturday → batch "weekly update" to every eligible client that Saturday (next = Sat 2026-11-14). Advise: unpause in small batches, or set weeklyClientUpdatesEnabled=false until ready.
2. **Solicitor + enquiry chases are LIVE.** `SolicitorChaseSettings.enabledByDefault=true` (global), agency `solicitorChaseEnabled`/`enquiryReplyChaseEnabled=true`, and NO file has solicitor/enquiry sends paused. `clientEmailsPaused` does NOT gate these — so automated solicitor/enquiry chase emails can fire on the migrated book (forward-dated from import). Confirm intended, or pause.
3. **2 files missing a buyer email** (5 Redcliffe Lofts BS1 6SX; 71 Muller Road BS7 9RH) — buyer-side client emails can't reach those.
