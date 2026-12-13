# 10 — Outreach compliance pack (Batch 5 §7)

**Status: DRAFT for founder review — nothing here is published or applied.**
Prepared 2026-12-13 under the Batch 5 authorisation ("proportionate compliance
documentation"; publishing privacy-policy changes is explicitly NOT authorised).
This is not legal advice; the proposed wording should go through the same
solicitor review as the existing policy (the v1.0 policy was built with
[COUNSEL TO CONFIRM] flags and the page notes solicitor review of the finished
document).

---

## A. Audit of existing privacy/policy material

| Artefact | State | Relevance to cold outreach |
|---|---|---|
| `app/privacy/page.tsx` — Privacy Policy v1.2 (published 25 May 2026, updated 14 Sep 2026) | Live on the marketing site. Controller/processor split, lawful-basis table, sub-processor list, retention, rights, ICO reference. | **Gap 1 (contradiction):** §3 ends "We do **not** use personal data for marketing…". TSP's prospect research and planned cold outreach IS direct marketing using personal data (names, business emails of agency personnel). This sentence is false as soon as research data is held — and research is already underway. **Gap 2 (scope):** the policy covers platform users and agency-client data only; it says nothing about data TSP collects about **prospective customers** from public sources. **Gap 3 (transparency):** no Article 14 notice route for people whose data we obtained from third-party/public sources. |
| `app/cookie-policy/*` (referenced from the privacy page) | Live. | Not affected — outreach involves no cookies. |
| `docs/handoff/memory/project_dpia_programme.md` | Historical DPIA programme record (platform features). | No DPIA/LIA exists for prospect marketing. B2B cold outreach at this scale is not high-risk processing requiring a DPIA, but ICO guidance expects an LIA where legitimate interests is the basis — drafted in section B. |
| Research intake (doc 06, `lib/command/research-intake.ts`) | Implemented. | Already enforces the key PECR decision: only **verified ltd/llp** rows are eligible; sole traders/partnerships (individual subscribers) and unverified rows are never auto-approved. Evidence fields (`source_name`, `source_url`, `eligibility_evidence`, `verification_status`, `research_date`) give the audit trail the LIA relies on. |
| Suppression machinery | Implemented. | `optedOutAt` is permanent; opt-out phrasing in replies sets it automatically; NDR sets `bouncedAt`; both halt flows. Unsubscribe URL is included in experiment sends. |

**Why obligations are immediate.** Research data collection has already begun
(the founder has commissioned contact research). Under UK GDPR **Article 14**,
when personal data is obtained from a source other than the individual, privacy
information must be provided within **one month** of obtaining it, or at the
time of first communication if that is sooner. Practical consequence: the
privacy-policy addition (section C) should be published, and the first outreach
email should link to it, **before or with** the first send — and in any case
within a month of each research batch being imported. Holding research data
with no published transparency information is itself the exposure, independent
of whether any email has been sent.

---

## B. Legitimate Interests Assessment (LIA) — draft

Per the ICO's three-part test (purpose / necessity / balancing). Scope: TSP
collecting and processing business contact data of personnel at UK estate
agencies (verified private limited companies and LLPs only) for B2B direct
marketing of the Sales Progressor platform, by email from
hello@salesprogressorapp.co.uk and by telephone.

### 1. Purpose test — is there a legitimate interest?

- TSP is a startup whose survival depends on reaching the businesses its
  product serves. Direct marketing is a recognised legitimate interest (UK GDPR
  Recital 47 expressly contemplates it).
- The data subjects are professional staff contacted strictly in their
  business capacity about a product directly relevant to their role.
- Benefit: proportionate, low-volume introduction of a tool that addresses a
  documented industry problem (transaction fall-through and chasing overhead).

### 2. Necessity test — is the processing necessary?

- The processing is minimal: name, role, business email, business phone,
  branch/company details — all from public, professional sources (company
  websites, Companies House). No special-category data, no private/consumer
  data, no enrichment beyond what the CSV contract defines.
- Less intrusive alternatives (paid advertising, inbound only) are not
  realistic substitutes for a two-person startup selling B2B software into a
  relationship-driven industry, and would not reach named decision-makers.
- Volume is capped by design (warm-up ladder 8→30/day, hard ceiling 50/day,
  business hours only) — the minimum activity consistent with the purpose.

### 3. Balancing test — do the individuals' interests override?

- **Reasonable expectations:** a director or branch manager whose business
  email is published for professional contact can reasonably expect occasional
  relevant B2B approaches. The product is squarely relevant to their work.
- **PECR alignment:** marketing email without consent is sent only to
  **corporate subscribers** (ltd/llp addresses) — enforced in code (eligibility
  screening; `unknown` is never auto-approved). Sole traders and partnerships
  are individual subscribers under PECR and are excluded.
- **Impact:** low — a small number of short, truthful, identifiable emails
  with a working opt-out; no profiling, no automated decision-making, no data
  sale, no sensitive data.
- **Safeguards (all implemented in code or procedure):**
  - permanent suppression on any opt-out (automatic on reply phrasing + manual);
  - bounce suppression; reply halts all automation (human takes over);
  - sender identification and unsubscribe in every send;
  - stop-conditions: any human contact, conversion, or status change halts
    sequences;
  - per-step dedupe so no prospect can receive the same step twice;
  - evidence-logged eligibility per contact (source, URL, date, verifier);
  - telephone: CTPS screening before any call session (section D);
  - retention: research rows that are never promoted are reviewed at the
    quarterly compliance review (first one due 2027-03); suppressed/declined
    prospects keep only the minimum needed to honour the suppression.
- **Conclusion (draft):** the balancing test is met for the processing as
  scoped. Any widening (consumer data, individual subscribers, bought lists,
  enrichment services, higher volumes) invalidates this LIA and requires a
  fresh assessment.

**Decision record:** LIA drafted 2026-12-13; founder sign-off pending (this
batch does not include approval). On sign-off, record the date here and review
annually or on any scope change.

---

## C. Privacy policy — proposed wording (NOT published)

Two changes to `app/privacy/page.tsx`, for separate founder + solicitor
approval. Publishing is outside this batch's authorisation.

**C1. Amend the closing sentence of §3** (currently: "We do not use personal
data for marketing, profiling, automated decision-making with legal effects,
or selling to third parties."), to:

> We do not use **platform users' or transaction** personal data for
> marketing, profiling, automated decision-making with legal effects, or
> selling to third parties. Where we market our own service to estate agency
> businesses, section 12 applies.

**C2. Add a new section 12 — "Marketing our own service to estate agencies":**

> **12. Marketing our own service to estate agencies**
>
> We contact estate agency businesses that we believe would benefit from the
> platform. For this we collect and hold limited business contact information
> about agency staff — name, role, business email address, business phone
> number and branch details — gathered from public professional sources such
> as the agency's own website and Companies House.
>
> Our lawful basis is our legitimate interest in promoting our service to the
> businesses it is built for. We only send marketing email to corporate email
> addresses (limited companies and LLPs), in line with the Privacy and
> Electronic Communications Regulations. We check telephone numbers against
> the Corporate Telephone Preference Service before making marketing calls.
>
> Every marketing email we send identifies us and includes a working
> unsubscribe link. If you ask us to stop — by replying, unsubscribing, or
> telling us on a call — we add you to our suppression list permanently and
> will not contact you again. We keep the minimum information needed to honour
> that suppression.
>
> If we hold your business contact details for this purpose, you have the
> right to object at any time (section 6), and we will stop. We do not use
> this information for anything other than contacting you about our service,
> and we never sell it.

(Voice note: this wording follows the policy's existing register; "we'll"
contractions are used sparingly to match the live page, which uses "we will".)

**C3. Operational note (no wording change):** the first outreach email
template must link to the privacy policy — this satisfies Article 14 "at first
communication" for contacts emailed before the one-month mark, but the
publication itself must not wait for sends (see section A).

---

## D. Manual TPS/CTPS procedure (founder-executed; NO API integration)

Founder decision (Batch 5 §2): TPS/CTPS is descoped to a manual procedure.
There is no screening code, no TPS API integration, and none is planned.

**When:** before ANY session of outbound marketing calls to prospect phone
numbers. Not needed for email-only outreach (TPS/CTPS covers telephone calls),
and not needed for inbound-triggered calls (returning a call or replying to an
enquiry is not unsolicited marketing).

**Procedure:**
1. Export/collect the numbers you intend to call (Growth → prospect views).
2. Screen each number against the **Corporate TPS register** (and TPS, since
   some agency lines are registered as sole-trader/individual lines) using the
   TPS Online checker at tpsonline.org.uk (manual lookup; small-volume checks
   are available to registered users).
3. Record in the prospect's notes/activity: "CTPS screened <date> — clear" or
   "CTPS registered — DO NOT CALL". A CTPS-registered number must not be
   called unless that business has told us it consents to our calls.
4. Screening is valid for **28 days** — re-screen before calling any number
   whose last check is older.
5. Anyone who says "don't call us" on a call: mark the prospect opted out
   (permanent suppression) regardless of CTPS status.
6. Keep call volumes consistent with the 20-calls/day accountability figure —
   screening effort stays proportionate.

**Record:** log each screening session (date, how many numbers, outcome) in
the prospect activity log so the audit trail lives with the data.

---

## E. Standing obligations summary (what must be true at all times)

1. Published privacy policy covers prospect marketing **before** first send
   and within one month of each research import (A/C).
2. Email only to verified ltd/llp corporate addresses (enforced in code).
3. Every send identifies TSP and carries unsubscribe (enforced in code).
4. Opt-outs permanent; replies halt automation (enforced in code).
5. CTPS screening before call sessions (manual, section D).
6. LIA reviewed annually / on scope change (B).
7. Quarterly review of unpromoted research data (first due 2027-03).
