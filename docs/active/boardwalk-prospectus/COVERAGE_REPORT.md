# Boardwalk prospectus — Coverage verification (revision 2)

Verifies the **revision-2 manuscript** against both PDFs, the subsequent agreed additions, and your 12 revision instructions. Checked by reading the manuscript on its own — a concept counts as covered only where the **reader-facing prose** carries it, not where it is merely named in a `»` design annotation.

---

## 1. Your 12 revision instructions — disposition

| # | Instruction | Done | Where |
|---|---|---|---|
| 1 | Refine voice — remove deference, mutual respect & confidence | ✅ | Throughout. Flagged phrases removed (see §2). |
| 2 | Remove meta-commentary & internal markers from reader copy | ✅ | All "I want to… / I've tried to…" openers removed; ⚠CONFIRM markers gone. |
| 3 | Enterprise realisation — reframed (not "previous approach inadequate"; infra-for-both with tailored UX) | ✅ | Ch.03 |
| 4 | Dev categories — soften commercial boundary to your wording | ✅ | Ch.14 (uses your exact sentence) |
| 5 | Progression network — restore dedicated, fully-explained chapter + pricing | ✅ | **Ch.12 (new, dedicated)** |
| 6 | Restore commercial defaults in prose + combined £685,920 scenario; "charge on exchange" nuance; not CRR | ✅ | Ch.11 (three tables + combined), Ch.12 |
| 7 | Market/reform — my assessment; binding conditional contracts; source link; distinguish confirmed/proposed/intended | ✅ | Ch.02 (+ discreet source note) |
| 8 | Remove "thousands of transactions"; advantage = the combination; no absolute data claims | ✅ | Ch.08 (rewritten) |
| 9 | Restore "measuring Boardwalk's success" baseline | ✅ | Ch.14 "Measuring what works" |
| 10 | Independence — remove "hostage"/"Boardwalk included"; positive framing | ✅ | Ch.03, Ch.15 |
| 11 | Closing — less sentimental; add individual-ambition discussion point; no exit speculation | ✅ | Ch.17 (point 5 added; sentimental lines removed) |
| 12 | Update docs; substance in prose not annotations; verify report vs text; keep depth | ✅ | This report; prose carries all pricing/arguments |

---

## 2. Voice — flagged phrases removed, contribution not diminished

Removed entirely: "understand what makes an estate agency successful in a way I never will" · "at a level I could never reach from the outside" · "you'd bring judgement I don't have" · "I can't think of two better people to build it with" · "commercial firepower" · "the single best thing that could happen to the product's architecture" · "hostage to a single account" · "Boardwalk included" · "I'm grateful you've taken this seriously."

Replaced with mutual-respect framing, e.g. Ch.01: *"You both bring extensive experience of running and growing an estate agency. My experience sits across property transactions, technology and product development. Bringing those strengths together creates an opportunity considerably bigger than anything we could achieve independently."* Ch.05 states the complementarity without diminishing either side. Your independent build, transaction knowledge and industry experience are asserted plainly in Ch.01 and Ch.04.

Meta-commentary removed: "I want to make this section deliberately personal," "I'm going to explain the reasoning in full rather than hand you a diagram," "I've tried to write this as a mature, constructive foundation," "I won't dwell on the earlier managed-service model," "I want to be careful and honest about the status of all this," and similar openers throughout.

---

## 3. Concept coverage — carried in the prose

Every concept below is present in the **narrative text** (not only in an interactive/diagram note):

- Proposition; existing business; platform breadth & connectedness; software-only Jan 2027 — Ch.01, 04.
- Why-now / fragmentation / "AI on fragmentation doesn't fix it" — Ch.02.
- Reform roadmap, **binding conditional contracts**, confirmed-vs-proposed-vs-intended, 2027–2029 as opportunity not dependency, discreet gov.uk source — Ch.02.
- Enterprise realisation; "build biggest / design smallest"; infra-for-both + tailored UX; succeed independently (positive) — Ch.03.
- Complementary strengths — Ch.05.
- Build-once model + Forms/Tasks + £512/46.5% — Ch.06.
- CRM-last (Enter/Expand/Connect/Consolidate) with full reasoning + "entry point not boundary" — Ch.07.
- Flywheel + the combination-is-the-moat framing + honest limits — Ch.08.
- Chain-led acquisition (not viral) — Ch.09.
- AI source of truth + manifesto + guardrails — Ch.10.
- **Commercial defaults in prose:** individual-agency table (5→80), scale table (20→500 agencies), Boardwalk tiered economics (1.08%/0.63%), fall-through (~£43k), operational software (£17,640), **combined £685,920 scenario with per-line assumptions** — Ch.11.
- **Progression network — dedicated chapter** with roles, discovery/visibility, full pricing (£59/£39/£5/+£10), the independent-vs-introduced rationale, £15 network-exchange total, £23,880 illustration — Ch.12.
- Invest now / build-and-grow + allocation — Ch.13.
- Three development categories + scope-not-hourly + measuring Boardwalk's success — Ch.14.
- Minority equity, three distinct relationships, further participation, formal agreement, independence (positive), risks — Ch.15.
- Roadmap (4 phases, parallel tracks) — Ch.16.
- Closing question + 5 discussion points incl. individual ambitions — Ch.17.

---

## 4. Financial consistency — re-verified (incl. the new combined scenario)

| Figure | Check | Result |
|---|---|---|
| Individual agency table (5→80 @ £50) | 5→£3,000 … 60→£36,000 … 80→£48,000 (flat £50) | ✅ |
| Scale table | 100×10 = 1,000 exch = £600,000/yr | ✅ |
| Boardwalk tiered (80) | 60×£50 + 20×£35 = £3,700/mo = £44,400/yr | ✅ |
| Share of commission | £44,400 ÷ £4,128,000 = 1.08%; ÷ £7m = 0.63% | ✅ |
| Operational software | 30% × 100 × £49 × 12 = £17,640 | ✅ |
| Progressor network | subs 10×(59+2×39)=£1,370 + txn 100×£5=£500 + network 100×0.2×0.6×£10=£120 = £1,990/mo × 12 = **£23,880** | ✅ |
| Combined | 600,000 + 44,400 + 23,880 + 17,640 = **£685,920** | ✅ |
| Forms saving | £1,100 − £588 = £512 (46.5%) | ✅ |

All reproduce the verified logic in `__tests__/proposal/model.test.ts` (38 passing tests). Boardwalk is priced once; no stream double-counts another. "Charge on successful exchange (legal commitment), distinct from when the agency is paid" is now stated (Ch.11). Exchange revenue is explicitly **not** described as contracted recurring revenue.

---

## 5. Claims discipline

- Reform: published roadmap (fact) vs "when parliamentary time allows / intended ~2029" (proposed/intended) clearly separated; source referenced discreetly, not as an internal "verify" instruction. ✅
- Market: "my assessment of the under-served opportunity," not a verified industry-investment or competitor claim. ✅
- Flywheel: "thousands of transactions" removed; history described as accumulating with adoption; no claim competitors cannot acquire data or that more data automatically improves forecasting; advantage framed as the **combination**. ✅
- Data protection qualifications retained (permissions, confidentiality, anonymisation). ✅
- Financials labelled illustrative gross revenue, not profit/cash flow/CRR/valuation. ✅

---

## 6. Confidentiality (brief §30) — all respected

No equity %, valuation, negotiating tactics, personal finances, reciprocal shareholding, Boardwalk-sale or individual-exit speculation, unagreed charges, guaranteed outcomes, or unsupported competitor/reform claims. The closing's new discussion point asks about individual ambitions and evolving involvement **without** speculating about exits or ownership changes. ✅

---

## 7. Depth preserved

Revision 2 is ~7,000 words of body copy (up slightly on revision 1, as intended) — the progression-network chapter and the commercial defaults added substance; the cuts were to deference, meta-commentary and repeated hedging, not to argument. No chapter is reduced to a headline.

---

## 8. Still open for you

- **Reform specifics** are verified to the June 2026 roadmap, but should be re-checked just before this goes to Nick and Jack (handled as a discreet in-text source reference rather than a visible "verify" note).
- Everything else from the previous ⚠CONFIRM list (enterprise framing, dev categories) is now incorporated per your instructions; no outstanding confirmations remain on my side.

This remains **content only**. No layout, component, colour, motion or code has been created or changed. Creative direction is the next stage, on your approval.
