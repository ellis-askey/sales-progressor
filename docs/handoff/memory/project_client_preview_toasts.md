---
name: ""
metadata: 
  node_type: memory
  originSessionId: 5e8fd4dd-6033-4a67-8738-1915762a142b
---

Reduce "I'm scared to press the button because I don't know what the client gets" (features go unused). Pattern: render the REAL client-facing artifact in a preview before the action.

**Shipped (committed, NOT pushed as of 2026-11-12):**
- **Shared module `components/client-preview/`** (`ClientPreviewStack` + `UpdatePreviewCard` + `CheckpointPreviewCard` + `client-preview.css`). Reuses the real portal components (`PortalGlassCard`, `ActorAvatar`, `P` tokens) so the preview IS the client view. Portals to `<body>`, bottom-right, reflowing stack; collapse-wrapper has padding so shadows don't clip. Commit b1b39b2b.
- Wired into the REAL flows: `DraftForEveryonePanel` (one toast per side with text) + `CheckpointsPanel` (the add flow).
- Also changed the real portal `PortalThingsToConfirm` eyebrow to sentence case (was all-caps), per founder.
- **Chasing page per-step email preview** (commit cabfaed3): `AutomationSettingsForm` step cards gained a 3rd view toggle (envelope) beside Rhythm/Calendar → renders the REAL client-chase email for that step in a sandboxed iframe. Byte-true via `assembleDigestPayload` with agency branding resolved from the agency's most recent file + edited subject/intro/outro. `lib/email/client-chase-preview.ts` + `GET /api/agent/chases/preview`. Never-chased step says so. The client chase is a DIGEST, so it shows the email with that step's line in it.

**Triage of other spots (founder):** milestone-confirm already has a review toast; Start-exchange-day already has a modal; **portal invite still needs a preview + a button-string change** (queued, not built).

Verification caveat: authed prod renders not self-verified (auth-gated) — founder is first eyes.
