---
name: cadence-anthropic-last-step
description: "Cadence gym-upload — Anthropic vision swap SHIPPED 2026-06-09 (pulled forward from \"last step\" plan). Sonnet 4.6 via Vercel function at /api/gym-scan. Runbook at docs/active/gym-vision-runbook.md."
metadata: 
  node_type: memory
  type: project
  originSessionId: 7c7f53a7-44be-4b77-a91d-4df5c7b0a89b
---

**Status: SHIPPED 2026-06-09.** Ellis pulled Step 11 forward immediately after Step 10 to verify the AI can identify gym equipment from real photos.

**What's live:**
- `api/gym-scan.ts` — Vercel serverless function that calls `claude-sonnet-4-6` via `@anthropic-ai/sdk` with forced tool use (`report_equipment`). Tool schema's `taxonomy_id` is an enum populated from the live `TAXONOMY` array, so the model can only return canonical Cadence ids.
- Prompt caching on system + tool definition (`cache_control: ephemeral`). System prompt + 60-id enum clear Sonnet 4.6's 2048-token min cacheable prefix.
- Per-user spend cap honouring `rules.GYM.api.perUserMonthlyScanCap` (30 scans/month, in-memory, per warm Vercel instance).
- `src/services/mock/gymScan.ts` `process()` is now the production path — base64 photos → POST → adapt response. Zero-photo scans short-circuit to empty detections.
- Local dev: `npm run dev:vercel` (uses `vercel dev`).
- Runbook: [docs/active/gym-vision-runbook.md](C:\Users\ellis\Downloads\cadence-build-package\cadence-build-package\docs\active\gym-vision-runbook.md).

**Manual steps for Ellis (still outstanding):**
1. **Rotate the Anthropic API key.** The original key was shared in chat during the swap. Repo never persisted it (`.env.local` is gitignored), but the chat transcript is a leak vector. Procedure in the runbook.
2. **Provision the new key in Vercel env vars** (production / preview / development scopes).
3. **DPA review.** Anthropic publishes one at <https://www.anthropic.com/legal/dpa>. Sign before real production user data crosses the API.

**Decisions preserved (no longer constraints, but the record matters):**
- The original 2026-06-09 directive that Step 11 was the "LAST step" stood until Ellis pulled it forward the same day. The "no env-conditional swap logic in gymScan.ts" guidance was about Steps 5-10 staying mock-pure; with Step 11 landed, the proxy IS the runtime path. Missing `ANTHROPIC_API_KEY` on the proxy returns `503 vision_not_configured` — clear failure, no silent mock fallback.
- The fixture file `src/data/gymFixtures.ts` is retained. Used as the test fetch-mock response and as the seed source for Maya's initial snapshot via `highConfidenceTaxonomyIds`. Not on the runtime path.

**Why this rather than the original "last step" plan:**
- The plan reserved real Anthropic for last so demo costs stayed at zero during UI iteration. Ellis judged the cost manageable and wanted to verify the AI actually identifies gym equipment before more UI polish lands. Fair trade.

Related: [[cadence-app]] (the broader project memory).
