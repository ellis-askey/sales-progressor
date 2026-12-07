---
name: project_portal_file_switcher
description: "Portal property switcher — a client on 2+ of an agency's files can hop between them from the portal menu drawer; matched by email. SHIPPED prod 2026-10-01."
metadata: 
  node_type: memory
  type: project
  originSessionId: 105c1be6-a5d1-4ac9-bf8b-854f2d258c4c
---

Critique (2026-09-30, prod CritiqueNote, resolved): a client on more than one of an agency's files (buying onward, selling + buying, buying two, selling two) had a separate portal link per file with no way to move between them. See [[project_critique_remediation_28th]].

**SHIPPED PROD 2026-10-01** (commits 17739183 + fallback 5cad973c, pushed master). No schema change.
- Detection: `getMyLinkedPropertiesAction(token)` in app/actions/portal.ts — resolves the current contact, finds other contacts with the **same email** (case-insensitive) in the **same agency**, portalToken not null + portalEligible, roleType vendor/purchaser, different tx, status != withdrawn. Email is the ONLY key (NOT name — false merges/splits). Verified against prod: Lizzy Dick's two active files share li***@yahoo.co.uk → links; a draft with no email/token is excluded.
- UI: rows in `PortalMenuDrawer.tsx` between the profile header and the tabs — `PropertyThumb` (canonical coral-house fallback) + address line1 + town/postcode subtext + canonical `PortalPill` (green "Buying" / blue "Selling"). Tap → router.push(`/portal/{token}`). Hidden when on a single file.
- Agent portal PREVIEW (ClientPortalPreview = an iframe to /portal/{token}, read-only agent mode): the switcher navigates the iframe, so the whole portal (hero + everything) swaps to the other file while the agent stays on the Client-portal tab — works for free via the iframe.
- AGENT-SIDE jump (linked files on the file/transactions list) = DECLINED by Ellis 2026-10-01 ("the portal is enough"). Mocked (contact-row options A-D) but NOT built.

**Seed test data on staging** (for the demo link, delete when done): client "Alex Rivera" switcher.demo@example.com on 3 files in Hartwell & Partners — tx cmupbj7wq / cmupbj9d5 / cmupbjaoz. Portal link: localhost:3001/portal/91c4b11b-ecc3-47eb-9c2f-074b84984d73.
