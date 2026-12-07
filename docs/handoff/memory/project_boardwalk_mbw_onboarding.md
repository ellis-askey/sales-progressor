---
name: project_boardwalk_mbw_onboarding
description: Connecting Boardwalk (agency) as a client of Moves by Wright (external progressor Annalise) + importing 20 sales silently for Monday
metadata: 
  node_type: memory
  type: project
  originSessionId: 30cf6c42-6dfd-4180-b25a-af6fcf934af6
---

Onboarding **Boardwalk Property Co** as a client of **Moves By Wright** (external sales-prog business, owner **Annalise Wright**) and importing 20 in-progress sales for her to work. Plan agreed in chat 2026-11-29; build on staging in progress. Related: [[project_progressor_network]], [[project_boardwalk_migrate_sale]], [[reference_three_billing_flows]], [[reference_client_email_streams]], [[reference_agency_sender_policy]].

**Verified prod facts (read-only probe, 2026-11-29):**
- Boardwalk Property Co agency id `cd56ae75c487eaa6d38e974a5`; already on `MIGRATE_SALE_AGENCY_IDS`; verified sender `updates@boardwalkpropertyco.com` (quoteSenderVerified=true); domain `boardwalkpropertyco.com` authenticated but NO inbound subdomain (inboundHost null); 98 real files; directors Nick Stopard / Millie McClure / Jack Head.
- Moves By Wright business id `cmv82ai9a0001qy7fhxesbrsg`, isTsp false, networkListed true, 27 files, 4 existing clients (3 at £250 flat, Lyss tenure). Owner Annalise `aw@movesbywright.co.uk` (role sales_progressor, bizRole owner).
- Boardwalk↔MbW link does NOT exist yet — that's the one thing to create: feeModel `{flat,25000}` (£250, MbW not VAT-registered → no VAT line), + per-client sender `annalise@boardwalkpropertyco.com`, senderVerified true (matches her other 3 clients which each carry a per-client sender on the client's own domain).

**Email "from" resolution (confirmed against lib/progression/sender.ts ladder):** do-nothing → `updates@boardwalkpropertyco.com` (tier 2, their verified sender, since MbW is Boardwalk's only progressor); recommended → set link senderEmail `annalise@boardwalkpropertyco.com` (tier 1). Name always "Annalise Wright, Boardwalk". MANUAL: Boardwalk must create `annalise@` as a real inbox or replies bounce.

**Import approach:** one-off tool reusing the proven silent-importer internals (app/actions/migrate-sale.ts `migrateBoardwalkSaleAction` / finalizeImport) BUT tagging each sale `progressionBusinessId=MbW`, `assignedUserId=null` (lands on hub awaiting her assignment), `isMigrated:true`, `migratedAt:now` (no retrospective chase burst), `clientEmailsPaused:true` (holds ALL chases — enforced: client-chase-cron, solicitor-confirm/chase, enquiries). Annalise clears the per-file pause as she does intros. The outsource intro auto-skips migrated files. The progression bring-in route (migrateSaleAction) is skeleton-only + 48h window + no pause → not used. Build + test on staging first.

**Billing:** MbW pays TSP £5/added sale; for THIS batch the £100 (20×£5) is deferred to **1 Jan 2027** (founder offer). Build a small Command Centre control to set `businessPerSaleChargedAt` per selected sale (that field = the accrual month). createTransaction leaves it null for migrated files; billing-trigger stamps it on exchange — the CC control overrides to Jan 1.

**Flag ambiguity to resolve:** `PROGRESSION_BUSINESSES_ENABLED` and `PROGRESSION_BILLING_COLLECT` both pulled BLANK from prod Vercel, yet the feature is clearly live (MbW 27 files, 4 businesses, 82 tagged files). Likely hidden-from-pull (sensitive), not off. If billing-collect is truly off the £100 only displays, won't auto-charge — confirm billing method (auto vs manual invoice) with founder.
