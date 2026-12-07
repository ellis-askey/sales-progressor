# Project & arc status index

Transient/in-flight work status, split out of `MEMORY.md` (2026-12-05) so the
auto-loaded index carries only durable knowledge. **Retrieved on demand** — read
the relevant group when you start work in that area. These entries decay fast
(staging/prod/pushed state changes); treat them as pointers to the full memory
file, and verify current reality against the code and `vercel env ls production`.

Durable preferences, process, and reference facts live in
[`MEMORY.md`](MEMORY.md).

## Design system / UI (arcs)
- [TSP Design System programme](project_tsp_design_system_programme.md) — CANONICAL system from EXISTING app at /dev/components (law-in-waiting); recommend don't decide
- [Liquid Glass design system](project_liquid_glass_design_system.md) — forward visual system; kit components/liquid; first page = Hub · [Impeccable installed](project_impeccable_installed.md) — auto hook + /impeccable
- [Glass baking](project_glass_baking.md) — export JSON → DEFAULT_PICKS/useGlassTag/DEFAULT_STYLES; Focus+Enquiries baked; 2 blur traps
- [Solid cards direction](project_solid_cards_direction.md) — OFF glass to solid white/true-black; 4 styles baked; page-by-page; /dev/solid-cards
- [Menus consolidation](project_menus_consolidation.md) — Phase 3 prod; in components/ui/Popover.tsx
- [Experimental shell](project_experimental_shell.md) — Ellis-gated chrome; LIVE PROD gated EXPERIMENTAL_SHELL_EMAILS · [Quick-action dock](project_quick_action_dock.md) — glass pill, founder-gated; staging
- [Focus Next prototype](project_focus_next_prototype.md) — /dev/focus-next; not pushed · [/dev/sheets harness](project_sheets_inspection.md) — 148-entry catalogue · [Drawer consistency pass](project_drawer_consistency.md)
- [Completions redesign](project_completions_redesign.md) — master-detail, LIVE PROD founder-gated ellis@; widen to release
- [Future Glass kit](project_futureglass_liquid_glass_kit.md) — /dev/futureglass vendors external Liquid Glass WebGL kit verbatim (19 comps); +2 @ui-sdk deps, tsconfig→ES2022; throwaway, committed not pushed
- [React 19 upgrade](project_react_19_upgrade.md) — 18.3.1→19.3.1 on branch react-19-upgrade (NOT merged/pushed); 36 tsc errors all = useRef nullable RefObject, fixed at receivers; dep audit clear; tsc+dev verified

## Boardwalk / in-house
- Boardwalk: [Migrate Sale](project_boardwalk_migrate_sale.md) (dark) · [trial cockpit](project_boardwalk_trial_cockpit.md) (LIVE) · [go-live audit](project_boardwalk_golive_audit.md) (LIVE; 3 OPEN) · [Forms](project_boardwalk_forms_platform.md) (/boardwalk+/f/[id], own auth, LIVE)
- [In-house progression](project_in_house_progression.md) — Boardwalk CM→progressor LIVE PROD; pool Laura+Ruby, gated inHouseProgressionEnabled · [pairing rules A/B](project_inhouse_pairing_rules.md) — file-people.ts; never hand-roll precedence

## Messaging / WhatsApp / comms
- [Native messaging arc](project_native_messaging.md) — buyer/seller⇄staff chat; Ably signal-only; P0+P1 staging UNPUSHED; clients hidden til Phase 7
- WhatsApp: [rebuild plan](project_whatsapp_rebuild_plan.md) (Cloud API; P1-4b LIVE PROD DARK; P5 parked) · [group per-side](project_whatsapp_group_per_side.md) (manual wa.me) · [Baileys](project_whatsapp_integration.md) (P2+3 staging)
- [#287 media + attachments](project_287_media_attachments.md) — WhatsApp media durability (needs redeploy) + email attachments; staging
- [Comms surface parked](project_comms_surface_parked.md) — blocked on 3 gates · [Log an update](project_log_an_update_feature.md) — Activity modal + feedback arc; staging

## Email streams / senders / auto-emails (arcs)
- [Outlook mailbox two-way](project_outlook_mailbox_twoway.md) — read-sync (15min cron) + Graph send LIVE (OUTLOOK_SEND_ENABLED=true)
- [Single-sender mailbox](project_single_sender_mailbox_path.md) (DARK until SENDGRID_SENDER_*) · [Email branding](project_email_branding_theme.md) (LIVE)
- Auto-emails: [cockpit](project_auto_emails_cockpit.md) ("By sale" BUILT TSP-gated, staging) · [overhaul](project_auto_emails_overhaul.md) · [voice sweep deferred](project_email_voice_sweep_deferred.md) · [first-outsourced-free](project_first_outsourced_free_email.md)
- [Activity-string voice pass + review modal](project_activity_string_voice_pass.md) — ~64 strings; master/prod; notes are DB snapshots
- [Activity filter: File notes vs Audit trail](project_activity_audit_vs_file_notes.md) — isAuditNote flag-first+heuristic; human=File notes, system=Audit; LIVE PROD
- [Note editing + threading](project_note_editing_and_threading.md) — edit + threaded replies (parentNoteId); P3/P4 reactions+comments, @mentions; PUSHED PROD 2026-11-28

## Chase / reminders / enquiries
- Chase: [reschedule](project_chase_reschedule.md) (per-lane hold, never nextDueDate) · [cadence rebuild](project_chase_cadence_rebuild.md) · [count+agent-email log](project_chase_count_and_agent_email_log.md) · [Client-Chase Arc](project_client_chase_arc.md) · [chain agent chase](project_chain_agent_chase.md)
- [Reminders reliability](project_reminders_reliability_audit.md) — Tiers 1-4 LIVE prod, enquiries backstop pending · [dedup redesign](project_reminders_dedup_redesign.md) not started
- Enquiries: [triage page](project_enquiries_triage.md) (v1 committed UNPUSHED) · [rework](project_enquiries_rework.md) (Phase 1 staging, chase OFF)

## Chain / portal / file
- Chain: [completeness](project_chain_completeness.md) (pill, not pushed) · [overhaul](project_chain_overhaul.md) (spec) · [self-link](project_self_link_backlog.md) (A shipped, B+C open) · [share latest+full](project_chain_email_share_latest.md) (LIVE, full founder-gated)
- Portal: [preview](project_portal_preview_feature.md) (agency LIVE, migration UNVERIFIED) · [onward mirror](project_onward_portal_mirror.md) (P1 LIVE) · [agency re-home](project_portal_agency_rehome.md)
- [File Summary feature](project_file_summary_feature.md) — AI popover, facts-only, Haiku; LIVE PROD · [File page perf](project_file_page_perf_overhaul.md) — LIVE; NEVER server-cache tx/milestone reads
- [Milestone unlock self-heal](project_milestone_unlock_selfheal.md) — VM7/PM7 skip strands buyers; reconcile queued · [Reconciliation-on-Claim](project_reconciliation_arc.md) — null completedAt, reconciledAtClaim
- [Client-preview toasts](project_client_preview_toasts.md) — committed not pushed · [Property-file resilience](project_property_file_resilience.md) — 5 PRs staging · [UI state-sync arc](project_ui_state_sync_arc.md) — 5 fixes staging

## Connected Intelligence (MCP)
- [Phase 1 scope + batches](project_connected_intelligence_phase1.md) — read tools; Batch 1 done+deployed, pipeline refinement + Batch 2 (client intel) + Batch 3 (business oversight) local-only; doc 37 authoritative
- [Phase 3 writes](project_connected_intelligence_phase3.md) — structural writes; **functionally closed 2026-12-06** (doc 48; staging-only, not prod); native re-acceptance + browser wizard + staging cleanup outstanding; Phase 4 next

## Command Centre / admin / businesses
- [CC Business Operating System](project_cc_business_operating_system.md) — Costs/Forecasting/Objectives/Roadmap + metric registry; businessDb=commandDb; PROD 2026-11-29
- [CC rebuild arc](project_cc_rebuild_arc.md) — Agencies + Today LIVE PROD
- [TSP Admin workspace](project_tsp_admin_workspace.md) — reorg 65-page CC into 8 sections; Slice 1 staging UNCOMMITTED
- [Command Centre × businesses](project_command_centre_businesses.md) — P1-3 LIVE · [Business billing go-live](project_business_billing_golive.md) — LIVE real money, NOT dark · [Multi-progressor](project_multi_progressor.md) — per-sale cos LIVE; Knights pending
- [Progressor Network marketplace](project_progressor_network.md) — founder-gated /agent/progressor-network; P0 UI staging UNPUSHED
- [Boardwalk→Moves by Wright onboarding](project_boardwalk_mbw_onboarding.md) — MbW client £250 flat + 20 sales imported; £100 deferred to 1 Jan; live
- [Per-sale charge-date control](project_business_persale_charge_date_control.md) — CC Billing panel to set/defer a sale's £5 invoice; LIVE PROD
- [Marketplace independent-client guard](project_marketplace_independent_client_guard.md) — prog biz can't edit independent client's brand/roster; provisionedBy flag
- Critiques: [263-300 numbering](project_critiques_263_300.md) (take:300, match by body) · [281-300](project_critiques_281_300.md) 13 staging, 281 parked

## Partners / professionals / settings
- Partners: [rebuild](project_partners_rebuild.md) (PR0-4 staging) · [redesign](project_partners_redesign.md) (empty-state+inline forms; staging) · [tab visibility](project_professionals_tab_visibility.md) (PARKED) · [add gated](project_professionals_add.md) (SUPERADMIN; db execute via pooler)
- Settings: [remediation](project_settings_audit_remediation.md) (6 commits staging) · [email consolidation](project_settings_email_consolidation.md) (/dev clones)
- [Per-agency solicitor CC](project_per_agency_solicitor_cc.md) — foundation staging; wiring pending · [Client→solicitor follow-up sender](project_client_solicitor_followup_sender.md) — copy deck is gate · [Solicitor confirm feature](project_solicitor_confirm_feature.md)

## Prospects / outreach / signup / move
- [Prospects feature](project_prospects_feature.md) — P1-4 shipped; P5 CSV not built · [AI Outreach audit](project_ai_outreach_audit.md) — Phase 1 · [REA tool + Attio scrap](project_rea_tool_and_attio_scrap.md) — REA works; Attio dropped
- [Signup request-to-join](project_signup_request_to_join.md) — prod DARK · [Invite-to-move](project_invite_to_move.md) — dark · [Claim first-run arc](project_claim_first_run_arc.md) — LIVE STAGING; C parked · [Claim card experiment](project_claim_card_experiment.md) — LOCAL-ONLY

## Dates / milestones / misc arcs
- [Christmas shutdown date logic](project_christmas_shutdown_date_logic.md) — closed-day calendar; not pushed
- [Expected days per stage](project_expected_days_arc.md) — part 2 waits for data · [Mortgage-offer expiry](project_mortgage_offer_expiry.md) — with client-settings · [Agency readiness](project_agency_readiness.md) — P1-3 staging, P4 committed
- [Promo cards external variants](project_promo_cards_external_variants.md) — redesign shipped (solid coral); demo+partners agency-only; external deferred
- [Platform Updates / What's new](project_platform_updates_feature.md) — founder feed; P1 DONE staging · [Shared ownership + Property card](project_shared_ownership.md) — staging · [Related sale tracker](project_related_sale.md)
- [Outsourced sunset](project_outsourced_sunset.md) — 8-wk pivot: agents free+£50/exchange; reversible master switch
- [Perf audit programme](project_perf_audit_programme.md) — Track 1 done · [DPIA programme](project_dpia_programme.md) — Phase 1 done, awaiting Ellis · [Agent-advantage review](project_agent_advantage_review.md) — item 1 done, 2-10 pending

## Not-built / parked / research
- [Tasks feature](project_tasks_feature.md) · [Files cockpit](project_files_cockpit.md) · [Keep other side posted](project_keep_other_side_posted.md) · [Transaction Intelligence](project_transaction_intelligence.md) · [Free agency launch](project_free_agency_launch.md) · [CRM integration research](project_crm_integration_research.md) — MOS first
- [Independent progressor study](project_independent_progressor_investigation.md) · [Client confirm drop](project_client_confirm_drop_investigation.md) — ~50% MoM · [Commit C gate](project_commit_c_gate.md) — only on "safe to delete" · [Sold-for game parked](project_sold_for_game_parked.md)

## Build / infra / Vercel
- [Vercel build OOM = tsc type-check](project_vercel_build_oom_typecheck.md) — not bundler (Turbopack) nor Sentry; fixed by 16GB Enhanced machine, verification pending on next deploy; keep proportionate, no further opt wanted

## Cadence / Elevra (arcs)
- [Cadence/Elevra app](project_cadence_app.md) — PWA, Downloads/cadence-build-package; [→Elevra rebrand](project_cadence_rebrand_elevra.md) code stays 'cadence'; [migrations log](project_cadence_migrations_applied.md) · [Elevra invite direction](project_elevra_invite_direction.md) — PTs invite
