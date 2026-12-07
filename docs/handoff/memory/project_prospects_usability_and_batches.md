---
name: project_prospects_usability_and_batches
description: "Prospects CRM usability revamp (data filters/badges, inline add-data, bulk actions, branch grouping) LIVE prod 2026-09-09; + the reusable prod batch-import method"
metadata: 
  node_type: memory
  type: project
  originSessionId: 47aab8e5-1f39-4796-8e3c-15f163a1969d
---

Command Centre → Prospects got a big usability pass, all LIVE on prod 2026-09-09:
- **Branch grouping in the list**: a brand's branches collapse into one expandable business row (groups by real ProspectGroup, else by normalised name). `ProspectsBoard.tsx` `groupRows`.
- **Data-completeness filters + gap badges**: rows show `no contact / no email / unresearched / review / bounced / opted out`; a "Data" filter chip row (needs contact/email, has email/phone/website, researched/not, needs review, bounced, opted out) with counts; broader search (email/phone/postcode/notes). `getDataGapCounts`, enriched `ProspectListRow` in `lib/command/prospects.ts`.
- **Inline "+ add data"** on a row (adds contact / fills email/phone/website without opening the file) + add form now has Branch/Postcode + optional "research now" toggle.
- **One-form contact editing** in the drawer (name/role/email/phone/DM together); view mode keeps VerifiedField tiles.
- **Bulk select** on the list (per-row + select-all-branches) → set status / remove (archive); `bulkSetProspectStatusAction`, `bulkArchiveProspectsAction`. **Pipeline cards** got a quick status dropdown.

**Prospect research cost** (each import "research" = 1 Sonnet-5 call + up to 7 web searches): ~£0.15-0.30/agency; exact figure in Anthropic Console usage. Manual batch inserts cost £0 (no AI).

**Reusable PROD batch-import method** (Ellis drops markdown batch files, e.g. `Downloads/Batch 1/uk_estate_agents_batch_NNN.md`, one agency per `## N.` block with Agency/Location/Postcode/Website/Phone/General email/Branches/Source + a Contact sub-block):
- `.env` has **`PROD_DATABASE_URL`** (prod = gmkfustgwipgihpmpjpr; local DATABASE_URL/DIRECT_URL = staging). Write a one-off `.mjs` at the REPO ROOT (not scratchpad — needs node_modules resolution; not `scripts/` — avoids Law 15 registry), `new PrismaClient({datasources:{db:{url:process.env.PROD_DATABASE_URL}}})`, run `export PROD_DATABASE_URL=$(grep '^PROD_DATABASE_URL=' .env|cut -d= -f2-|tr -d '"'); COMMIT=1 node ./_tmp.mjs`, then delete the temp file.
- **Dedupe** on normName+normLoc OR normPhone OR domain+normLoc. **Merge = fill-blanks-only** on matches (never overwrite; add contact only if existing has none). **Group** same-website-domain branches (≥2) into one ProspectGroup across the whole list. source="cold", notes=`Rightmove: <url>`. Always DRY-RUN first (COMMIT unset).
- Batches 001-032 done 2026-09-09 → ~335 active prospects, 22 businesses. Batch 001 was 15 (10 new/5 dup); 002-032 = 300 parsed → 275 new, 10 blended, 15 no-change.

Related: [[project_prospects_feature]], [[project_prospect_flow_and_domain]], [[feedback_execute_dont_hand_off_sql]].
