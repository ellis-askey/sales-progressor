---
name: reference_live_email_copy
description: "Live milestone/client emails render from lib/portal-copy.ts, NOT the email-skeletons (skeleton mode is OFF)"
metadata: 
  node_type: memory
  type: reference
  originSessionId: e5cb85e0-9804-4f38-bc09-9e2ef16a95a5
---

The **live** client milestone emails (PM9 survey booked, PM10, etc.) render from **`lib/portal-copy.ts`** (`getMilestoneCopy(code).emailCopy`), NOT from `lib/email-skeletons/*.ts`.

`lib/email-skeletons/` (the "Model B" assembler) is **dormant** — `EMAIL_SKELETON_MODE` is off and `registry.ts` explicitly says *"DO NOT enable... fixed in lib/portal-copy.ts instead."* `resolveRecipientCopy()` falls back to `portal-copy.ts` when the flag is off. So the two often **diverge**, and editing a skeleton (e.g. pm9.ts) changes nothing in real emails. I burned a whole commit on this (2026-08-15): shipped `{surveyorClause}` into the dormant pm9.ts skeleton and it never appeared in a real email.

**How the emails assemble** (both in `lib/services/portal.ts`): two send paths — the portal-confirmed path (~line 1024) and `sendRichMilestoneEmails` (~1641). Each builds a `vars` map and calls `interpolate(copy.field, vars)`. Custom clause tokens are computed per-path and added to `vars`: `{address}`, `{eventDate}`, `{eventDateClause}`, `{surveyorClause}`, `{valuationNote}` (mortgage-only, gated on `tx.purchaseType`), `{purchaserPhysicalNote}`, `{vendorVisitNote}`, `{completionDate}`. A token in the copy that isn't in `vars` renders as the literal `{token}` — so always add the token to BOTH paths' vars.

Render shape per recipient (`richMilestoneEmailHtml`): `opening` = one semibold lead `<p>`, `whatHappened` = one normal `<p>` (always emitted, even if empty → blank gap), `whatNext` = optional `<p>`. Only 3 paragraph slots. See [[reference_app_light_look]] for the portal UI (separate concern).
