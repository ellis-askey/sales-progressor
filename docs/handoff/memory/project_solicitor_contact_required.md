---
name: project_solicitor_contact_required
description: Solicitor handlers now require phone+email server-side everywhere; memo autofill holds incomplete ones pending; shared-record fields stay read-only by design
metadata: 
  node_type: memory
  type: project
  originSessionId: d737d143-671c-4908-bab2-f9efa1eea7b4
---

Shipped LIVE prod 2026-09-07 (staging+master, no migrations). Fixed a gap where a solicitor could be saved with a null phone.

**Root cause:** `SolicitorContact.phone`/`.email` are nullable in schema. The phone requirement lived ONLY in browser forms (`AddFirmModal`, partners `AddSolicitorForm`); every server path stored `phone?.trim() || null`. The memo-of-sale autofill (`lib/utils/solicitor-autofill.ts` ← `NewSaleFlow`) posted whatever the AI extracted straight to `/api/solicitor-firms`, so a memo with no direct line created a phoneless handler (found on prod tx 2 Magnolia Way, handler Faizan Hussaindeen @ Muve — since fixed to 020 3907 4409).

**Canonical rule (Ellis decided): phone AND email required EVERYWHERE a handler is created.** Enforced by new `validateHandlerContact(phone,email)` in `lib/utils.ts` on: both create API routes (`/api/solicitor-firms`, `/[id]/handlers`), `addRecommendedSolicitorWithContactAction`, and the solicitor-portal self-edit (`app/s/[token]/actions.ts` + `SolicitorSettings.tsx`). Chase-drawer quick-add tightened too (phone now a default visible required field, only assistant email behind the "+" expander).

**Autofill now:** never silently saves an incomplete solicitor. Resolves the firm, holds the handler as `pendingHandler` on `SolicitorSelection`; `SolicitorPicker` shows an inline "Found on the memo. Add a direct line and email" prompt with an "Add solicitor" button that creates the handler for real once complete.

**Design constraint — do NOT add editing of an existing handler's phone/email in the picker.** The read-only phone/email fields there are deliberate: solicitor records are the ONE shared entity across agencies, and we don't want people changing shared data. Pending-completion is fine because it CREATES a new handler, never edits one. Related: [[reference_agent_security]].
