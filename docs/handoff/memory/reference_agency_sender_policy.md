---
name: reference_agency_sender_policy
description: "Outbound email sender policy — all agency correspondence sends FROM Agency.quoteSenderEmail via resolveAgencySender; never reintroduce agencyFrom() for real agency mail"
metadata:
  node_type: memory
  type: reference
  originSessionId: e5cb85e0-9804-4f38-bc09-9e2ef16a95a5
---

Established 2026-08-17. Every email sent on an agency's behalf (to solicitors, agents, or buyers/sellers) must send FROM that agency's authenticated address with Reply-To matching, SP fallback only when the agency has none.

- **Source of truth address:** `Agency.quoteSenderEmail` (misleadingly named — it's the agency's single verified SendGrid sender, e.g. Akeman `ellis@akeman-residential.co.uk`, Meldone `ellis@meldoneestates.co.uk`, Via `ellis@viavia.co.uk`, Oplah `salesprogression@oplah.co.uk`). EXP-DB is null → SP fallback `updates@thesalesprogressor.co.uk`.
- **Canonical resolver:** `resolveAgencySender(agencyId, {personFirstName?})` and `resolveAgencySenderForTransaction(transactionId)` in `lib/email/agency-sender.ts`. Returns `{from, replyTo}`; `personFirstName` brands as "First at Agency". USE THESE for any agency mail. Every per-file send routes through `resolveAgencySenderForTransaction(txId)` (solicitor-confirm, enquiries chase/raise, ready-to-exchange, survey, client-weekly-update, portal-invite, the 3 portal milestone paths, the manual-send fallback in `resolveSenderForTransaction`, and the quote fallback). Agency-level mail (digests, team invites, chain) uses `resolveAgencySender(agencyId)`.
- **File-type-aware FALLBACK** (when an agency has no `quoteSenderEmail`, only EXP today) — founder decision 2026-08-17: OUTSOURCED files fall back to the **assigned progressor's own `@thesalesprogressor.co.uk`** (`assignedUser.email`, scales as more progressors are added; no progressor → `updates@`). SELF-MANAGED/in-house files fall back to `updates@thesalesprogressor.co.uk`. Verified live: EXP outsourced → `ellis@thesalesprogressor.co.uk`; EXP in-house → `updates@`. NOTE there are currently 0 files actually progressed in-house by an agency agent — everything is SP-progressed. The 4 real agencies (Akeman/Meldone/Via/Oplah) all have `quoteSenderEmail` set so never hit fallback; EXP has none.
- **Do NOT** use `agencyFrom(name)` / `personAgencyFrom()` for real agency correspondence — those keep the SP sending domain and only relabel the display name (kept only for the SP-branded fallback path).
- **resolveSenderForTransaction** (per-user verified email, `lib/email.ts`) is now MANUAL-SEND only (agent/send-email, chase/send-email) and falls back to the agency address, not SP.
- **Founder decisions:** platform-auth emails (password reset / verification / 2FA) STAY SP-branded. Manual agent sends keep the agent's own verified sender if set, else agency. Milestone client replies now route to the agency inbox (reply-to matches sender) — if a milestone reply lands in the wrong place, that's why.
- **Queued paths** (milestone-digest-drain, outbound queue via client-chase-digest) put `from`/`replyTo` on the enqueued payload; the drain applies `payload.from`.
- Shipped as 4 commits on staging 2026-08-17 (4ede7c8, 5cca694, ad3382f, 892233c), plus the earlier solicitor-confirm bulletproof-button fix. See [[project_chase_count_and_agent_email_log]].

Solicitor-confirm email also had non-bulletproof CTA buttons (display:block/padding on `<a>`, broke in Outlook) — fixed to `<td bgcolor>` + padding. Any new email button must use the bulletproof `<td>` pattern, not styled `<a>`.
