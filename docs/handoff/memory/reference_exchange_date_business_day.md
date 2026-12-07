---
name: reference_exchange_date_business_day
description: Exchange dates never land on a weekend or UK bank holiday; rollToBusinessDay in fees.ts; bank-holiday list needs extending before 2028
metadata: 
  node_type: memory
  type: reference
  originSessionId: fedfeb6d-aa49-4811-a158-9e970efb2fef
---

Exchange (and the 12-week target / recalibrated / agent-picked dates) can never fall on a weekend OR an England & Wales bank holiday — exchange/completion are working-day events. `rollToBusinessDay(d)` in [lib/services/fees.ts] rolls forward day by day until a working day. Applied at every source: `calculatePhaseAwarePrediction`, `calculateProgress`, transaction creation (`lib/services/transactions.ts`), and the override/revise/recalibrate actions (`app/actions/transactions.ts`). SHIPPED prod 2026-09-17 (commits 5c87453b weekends, 36473be4 bank holidays).

**Maintenance:** the bank-holiday list is STATIC (`UK_BANK_HOLIDAYS_ENG_WALES` set, 2026-2028) because gov.uk's `bank-holidays.json` needs a network call we don't want in a sync date helper. EXTEND IT before end of 2028 or late-range dates silently revert to weekends-only. England & Wales only (Scotland/NI differ; conveyancing here is E&W-dominant). A nightly cron caching the gov.uk feed is the clean upgrade if ever needed.

Related: [[project_chain_exchange_date_sync]] (these dates then sync across a chain).
