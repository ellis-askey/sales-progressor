---
name: project_single_sender_mailbox_path
description: "No-DNS \"mailbox\" (SendGrid single-sender) sending path + guided Sending-address card; staging-unpushed, needs live test"
metadata: 
  node_type: memory
  type: project
  originSessionId: 105c1be6-a5d1-4ac9-bf8b-854f2d258c4c
---

Built the **single-sender ("they gave you a mailbox") sending path** that never existed before — the per-agency `ellis@akeman`-style senders had only ever been made by hand in the SendGrid dashboard. Now a progression-business owner can set one up through a flow.

**What it does:** enter a mailbox the agency gave you (e.g. `you@theiragency.co.uk`) → SendGrid emails it a verification link → that client's emails send from it. No DNS. Replies land in that inbox (no VerifiedDomain exists for it, so [[reference_live_email_copy]]'s sender resolver keeps reply-to on the address). The nightly `check-domains` cron flips `quoteSenderVerified`/`senderVerified` once SendGrid confirms.

**Verify step rebuilt 2026-10-14 (paste-the-link, commit `52ba01f2` staging UNPUSHED):** SendGrid's verify button dead-ends on a SendGrid LOGIN screen for mailbox owners (hit live by Annalise Wright) — documented SendGrid behaviour, the link only works clicked while logged into OUR account. The card now tells them to copy the button's link and paste it in; server follows redirects (SendGrid-host SSRF allowlist in `extractVerifyTokenFromLink`), extracts the token, verifies via `GET /v3/verified_senders/verify/{token}` with the API key (`confirm-link` action on both /single routes). The old "Check verification" button is gone; a silent one-shot check on card load catches out-of-band verification (forwarded email clicked by Ellis, nightly cron). Manual fallback: owner forwards the SendGrid email to Ellis, Ellis clicks it logged in. /dev/sender-verify is the approved mock (prod-404, deletable). NOT live-tested end-to-end with a real SendGrid email yet.

**Scope:** built for BOTH the client scope (`/api/agent/clients/[agencyId]/sender/single`) and the business-default scope (`/api/agent/settings/sender/single`). One POST per route, action in body: create / check / resend.

**Files:** `lib/services/sendgrid.ts` (createSingleSender/findSingleSenderByEmail/resendSingleSenderVerification/isSingleSenderVerified + `SENDER_POSTAL` from env), `lib/services/verified-emails.ts` (start/check/resend for agency + business, plus shared `senderMethod` helper), 2 new single routes, 2 status routes gained a `method: 'domain'|'single'|null` field, and a full rewrite of `components/progression/SenderDomainSection.tsx` into a guided multi-step card (overview → choose method → mailbox/domain → verify → success; reuses `DomainAuthFlow` for the DNS step). Copy is the founder-approved set (client scope); business-scope copy is my adaptation.

**Status:** PUSHED TO PROD 2026-10-10 (commit `ecd72a7a`, part of batch `06666868`/`42e8c8a1`/`ecd72a7a`). Follow-ups also live: copy disambiguation vs Connections (`9016d050`) and a full visual gloss redesign of the card (`5a85fcf1`) — step pips/buttons match the EmailStudio `.eb-pip`/`.eb-next` gloss, method selector uses the claim gradient choice-card (select-then-Continue), glass pills, iconed facts, no faded backers. Client scope renders its own titled card; business scope uses the AccountCard title. tsc clean, 135 progression+emails tests pass. No schema change (reuses `Agency.quoteSenderEmail/quoteSenderVerified`, `ProgressionBusiness.senderEmail/senderDomain/senderVerified`). The domain (DNS) method is live; the single-sender method is code-live but effectively DARK until the env + live-test below are done.

**Manual before go-live (in ELLIS_MANUAL_TODO):** set `SENDGRID_SENDER_ADDRESS/CITY/COUNTRY/ZIP` in Vercel (SendGrid requires a physical address on a single sender; falls back to placeholders) and **live-test the full create→email→click→verify cycle** — it can't be verified from code. The domain (DNS) method was already working and is unchanged.

Context: this came out of an audit where the "mailbox" path turned out not to exist in the backend; founder chose to build it (option B). See [[reference_agency_sender_policy]].
