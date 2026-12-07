---
name: project_agent_signature_on_chases
description: "Automated solicitor/enquiry chases sign off with the file agent's own signature on SELF-MANAGED files (outsourced unchanged); buyer enquiry-raise nudge restyled to client-card. Committed 10371be8, STAGING, NOT prod"
metadata: 
  node_type: memory
  type: project
  originSessionId: d737d143-671c-4908-bab2-f9efa1eea7b4
---

Shipped to STAGING 2026-09-08 (commit 10371be8), NOT prod yet — awaiting Ellis's word for production. No migration; additive; outsourced output unchanged.

**Rule (Ellis decided):** on SELF-MANAGED files the four person-signed automated chases sign off with the file agent's OWN signature (standard-from-details, or their image/custom — whatever `resolveEmailSignature` returns). On OUTSOURCED files nothing changes (in-house name/phone/avatar block kept). Client auto-chase (agency sign-off) was left as-is.

**One rule, one place:** `lib/email/agent-signature-for-file.ts` → `resolveAgentSignatureForFile({assignedUserId, agentUserId, agentName, agency})`. Outsourced = `assignedUserId` set → returns null (caller keeps its own sign-off). Self-managed → `resolveEmailSignature(agentUserId)`.

**Wired into 4 builders** (each gained optional `agentSignatureHtml`/`agentSignatureText`; absent = unchanged sign-off): buildSolicitorDigestEmail (`lib/solicitor-confirm/digest-email.ts`), buildEnquiryChaseEmail (`lib/enquiries/chase-email.ts`), buildRaiseSolicitorEmail + buildRaiseBuyerEmail (`lib/enquiries/raise-chase-email.ts`). Orchestrators resolve the sig for self-managed and pass it: `lib/solicitor-confirm/chase.ts`, `lib/enquiries/chase.ts`, `lib/enquiries/raise-chase.ts` (agency select expanded with logo fields; raise-chase also loads emailTheme).

**Test 4 restyle:** the buyer enquiry-raise nudge (`buildRaiseBuyerEmail`) rebuilt from the plain solicitor style to the branded client-card layout (matches the client-chase email), colour-aware via `resolveEmailTheme` (respects agency brand colours, coral default). Buyer eyebrow uses the real agency name (never the SP substitution) to avoid a white-label leak.

Verified: tsc clean; 8 test emails (SELF vs OUT pairs) rendered from the new code + emailed to Ellis, approved. Related: [[project_email_branding_theme]] (broader threading of agency colours into ALL client emails is still the separate next job), [[project_client_chase_optout_fix]].
