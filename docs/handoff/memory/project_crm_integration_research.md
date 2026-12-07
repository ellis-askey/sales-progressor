---
name: project_crm_integration_research
description: Feasibility+architecture research (2026-10-04) for auto-importing newly-agreed sales from estate-agency CRMs into TSP; NOT built
metadata: 
  node_type: memory
  type: project
  originSessionId: 555dde7b-5527-4bdf-8267-d103f217f08a
---

Research/architecture investigation (2026-10-04, 6 parallel web-research agents + codebase inspection). **Nothing built.** Deliverable = shareable artifact: https://claude.ai/code/artifact/317734ba-13d7-478d-a1b2-4bdf0c7c92e7

**Verdict / recommended build order:**
1. **Generic MOS importer FIRST** (not a CRM integration) — per-agency inbound email address + MOS upload → feed the EXISTING AI parser (`app/api/agent/memo-parse/route.ts`, already extracts address/price/tenure/both parties/both solicitors + stores file; ~60% built) → "Ready to import" draft with completeness check. Works for 100% of agencies, no partner deals. The MOS field set maps almost exactly to TSP's needs.
2. **First DIRECT CRM = Street.co.uk** — free open API (no premium tier), agency admin self-issues a token (no vendor involvement), real Svix webhooks (`offer.sales.accepted` LIKELY), and accepting an offer AUTO-GENERATES the MOS. Lowest barrier of the incumbents; fits TSP's independent-agency audience.
3. Then **Alto** (Alto Software Group / Houseful lineage, ~35% market leader; `Offer.Accepted` CloudEvents webhook; Partner Hub `connect.vebraalto.com` + per-agency activation).
4. **Reapit LAST of big three** — best-documented trigger (`offers.accepted`, Ed25519-signed) BUT paid AppMarket partner (£200/mo min per app), approval not guaranteed, and Reapit's own progression tooling COMPETES with TSP.
5. Self-serve **Zapier recipe** for Apex27 + Rex (generic Offer/Contract-changed triggers, need a filter step). Opportunistic: Loop, SME Professional, Acquaint, MRI Vault.
- **Generic importer only** (no usable API): Gnomen, Veco, Jupix, 10ninety, Expert Agent (2,500+ branches but NO public API), CFP, MRI Qube.

**Key facts:** No CRM has a dedicated "became sale agreed" trigger (all are composite status-change events needing a filter). Portal feeds (Rightmove ADF/BLM/RTDF, Zoopla) ruled OUT — one-way, no conveyancing data, EULA-gated. Scraping Rightmove/Zoopla CONFIRMED prohibited. No CRM reliably exposes solicitor data or the MOS doc via API → reinforces MOS-ingestion. Images: photographer owns copyright; only use agency-supplied with written rights. Ownership corrections: Alto/Jupix/Vebra = Alto Software Group (NOT Reapit, NOT MRI); Reapit owned by Accel-KKR.

**TSP schema reality:** `createTransaction` ([lib/services/transactions.ts:898](lib/services/transactions.ts)) strictly needs only propertyAddress+agencyId. Preferred: price, tenure, purchaseType (drive milestone plan), vendor+buyer Contacts (separate rows, roleType), both solicitors (resolve-or-create SolicitorFirm/Contact directory records). NO external-id columns exist today → must add CRMConnection + SaleImportCandidate + unique (connectionId, externalSaleId). NO existing image source beyond agent upload (enrichment is data-only). Connections UI = `/agent/account/connections`, stacked provider cards (reuse pattern).

**Suggested next step (needs a human):** register free dev sandboxes (Street apis@street.co.uk, Alto Partner Hub, Reapit) to confirm exact webhook payloads before building; check TSP's own user base for which CRM dominates (jumps the queue).

**2026-10-04 DEEP DIVE — Dezrez + GNB only** (Ellis narrowed focus; artifact https://claude.ai/code/artifact/b8a636d0-75f1-46d2-bf62-ecf329a2757d). Researched live Dezrez API docs (api.dezrez.com/Help) + fresh GNB search.
- **DEZREZ = strong, pursue.** Real Core API (~1,400 ops), OAuth2. GIVES: address, postcode, image (DefaultPicture URL, may need auth token; reuse rights NOT in docs=commercial Q), price (Offer.Value+MarketedPrice), buyer+seller name/email/phone (ApplicantGroup/VendorGroup→Person), BOTH solicitors (Progression module getallcontacts progressionRoleType=Vendor|Purchaser→firm+CaseHandler person+caseNumber, but AGENT-ENTERED/optional), negotiator, EPC. MISSING: tenure (NO), mortgage/cash (NO), chain (NO), branch name (unclear, only BranchId). Sale-agreed = agent sets MarkAsOfferAccepted via POST api/offer/recordofferresponse (NOT auto — human ticks it). Webhooks EXIST but "must be enabled by dezrez staff"; real trigger endpoint is GET api/webhook/triggers (GitHub doc wrongly says api/workflow/triggers — 404). Offer-accepted trigger name UNVERIFIED w/o account. Everything (accepted/exchange/complete/fallthrough/reviseoffer) is POLLABLE w/o webhooks. NOT self-serve connect: Dezrez must register our OAuth client + enable webhooks; agency usually needs Rezi Enterprise plan. Partner = "Business Integration Partner" (my.dezrez.co.uk / sales@dezrez.com / 01792 610000 / partner-with-dezrez form); cost+timeline NOT published. UAT env core-api-uat.dezrez.com. Coadjute pivoted to AML (skip). MOS: no API endpoint found but doc/mail-merge mechanism + Offer.Documents — unconfirmed, needs account. **Combo = Dezrez event+data + read MOS to fill tenure/chain/funding gaps.**
- **GNB = GNB Property Software (gnbproperty.com, "Agency in a Box"), London, Co#11175807.** NO public API, NO webhooks, NO Zapier/Make (both 404), NO export. Integrations vendor-provisioned per contract. Only opening: GNB AUTO-GENERATES an MOS at sale-agreed (auto-email UNCLEAR). Realistic route = agent forwards MOS → existing TSP MOS reader. Real feed = GNB must build bespoke (paid). Contact contactus@gnbproperty.com / +44 20 4538 0809.
- **Next:** get a Dezrez UAT dev account (ask sales@dezrez.com) to confirm accepted-status enum + MOS retrieval + image rights + solicitor fill-rate; for GNB build MOS-email route + ask a GNB agent if MOS auto-emails.
