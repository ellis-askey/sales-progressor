# Professional Intelligence — observations backlog

Judgement/reasoning improvements observed during native acceptance, preserved for the later
**Professional Intelligence** phase (roadmap Phase 5). These are NOT tool-implementation defects — the
tools reported recorded facts correctly; these are about how the assistant should REASON over them.
Do not action in Phase 1–4 unless separately scoped.

## From Phase 0 acceptance
See [`32-phase0-acceptance-programme.md`](32-phase0-acceptance-programme.md) §7 (preserved there).

## From Phase 1 acceptance (2026-12-04, Emily Chen / Hartwell & Partners)

1. **Inferring completion from completion-STAGE records.** Claude occasionally treated a file sitting in
   the "completion" display stage (or carrying completion-stage milestones) as if the sale had completed.
   The display stage is a position, not proof of completion. Guidance: only treat a sale as completed on
   an explicit `status = completed` / the VM20/PM27 completion milestone — never from stage name alone.

2. **Recommending a merge of apparent duplicate files without verifying identity.** On seeing repeated
   addresses (a known synthetic-fixture artifact), Claude suggested merging "duplicate" files without
   confirming they are the same transaction (same parties, round, chain link). Guidance: never recommend
   a merge/removal from address similarity alone; require corroborating identity evidence, and treat
   repeated addresses as possibly distinct sales (relists, flats, phases).

3. **Treating a missing agent fee as necessarily understating the fee pipeline.** Claude assumed files
   with no recorded `agentFeeAmount` must mean the pipeline figure is understated. A missing fee is "not
   recorded", which is not the same as "a fee exists but is omitted". Guidance: report the fee pipeline as
   the sum of RECORDED fees over N files-with-a-fee (as the tool does), and frame missing fees as
   not-recorded, not as a known understatement.

## Why preserved, not fixed now
The Phase 1 tools already keep recorded / inferred / recommended strictly separate and label derived vs
recorded. These observations are about the assistant's downstream judgement, which the Professional
Intelligence phase will address via guidance/knowledge-base work (no new business logic), per roadmap
doc 29 Phase 5.
