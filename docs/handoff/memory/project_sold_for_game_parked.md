---
name: ""
metadata: 
  node_type: memory
  originSessionId: 858750b5-752d-473f-be6a-919342214055
---

**"Sold for…?" loading-game prototype — PARKED 2026-10-11, do not delete.** Built for the new-sale `SubmissionOverlay` wait in `components/transactions-v2/NewSaleFlow.tsx`, but that slow submission was fixed, so it has no home right now. Ellis may re-add it later wherever a wait appears.

**What it is:** full-screen overlay game asking agents "how good are you at valuing?" Each card = a real HM Land Registry sale from the last 18 months (recency gate on headline sale only; older sales of the same home become the "Last changed hands …" context line). The card shows a MapLibre street map (Carto tiles, pulsing coral dot, zoom-in entrance), address, type/tenure/floor-area/EPC-band meta, and asks "Sold March 2026. More or less than £265,000?" where the anchor is a random round figure £20–40k off the real price (£10–20k under £120k, multiples of £5k, re-rolled on replay). Streak + best (localStorage `dev-sold-for-best`), odometer price reveal, ▲/▼ delta pill in app chip style, green tick stamp on correct only, "advance" card slide, drifting backdrop blobs, arrow-key input, "file ready" pill sim with hover-beckon arrow.

**Files (STAGING WORKING TREE, UNCOMMITTED as of parking):**
- `app/dev/sold-for/page.tsx` (+ PARKED header note), `SoldForGame.tsx`, `CardMap.tsx`
- `app/api/dev/sold-for/route.ts` — deck builder: postcodes.io `random/postcodes?outcode=X` ×16 parallel draws → `fetchPricePaid` per postcode → group by home → EPC enrich via `fetchEpc` (floor area + band). Prod-blocked via NODE_ENV 404.
- `middleware.ts` — added `api/dev` to the public matcher exclusion (same convention as `/dev`: public path + prod-404 in handler).

**Production wiring plan (when revived):** outcode comes from the property postcode the agent just typed on the form (Agency model has NO address — the sale being created is the only location signal, always present); prefetch the deck during the form's last step; move the route behind a session guard; buttons swap inlined styles back to `agent-btn` classes / `.rem-chase-go` tactile coral.

**Gotchas:** local `.env.local` `EPC_API_KEY` returns 403 (prod's key works — Ellis confirmed live); EPC fields hide gracefully without it. Land Registry registration lags completions ~1–2 months. Voice: "Called it." / "Not this one." — no gamey score-speak, delta pill in absolute £ vs the asked figure (never % vs another property).
