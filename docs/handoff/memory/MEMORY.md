# Memory Index

- [Emil Kowalski animation principles](reference_emil_kowalski_animation_principles.md) — web-motion craft (ease-out, <300ms, spring, transform/opacity, interruptible)

> **Product FACTS live in `docs/PRODUCT_TRUTH.md`** + code — authoritative over any fact here. Memory = preferences, process, intent, pointers. Live flags: `vercel env ls production`.
>
> **Project/arc status (in-flight work: what's on staging/prod/pushed) lives in [PROJECTS.md](PROJECTS.md)** — retrieved on demand, not loaded here. Read the relevant group when you start work in that area.

## Preferences / process
- [Instruction architecture](project_instruction_architecture.md) — lean CLAUDE.md root + retrieved LAWS_REFERENCE/PROJECTS; keep always-loaded files lean, don't re-bloat
- [Card re-skin is holistic](feedback_card_reskin_holistic.md) · [No choice popups](feedback_no_choice_popups.md) — plain chat not AskUserQuestion · [No faded colour fills](feedback_no_faded_colour_fills.md) — ring/border, not a wash
- [/dev preview before approval](feedback_dev_preview_before_approval.md) · [No auto-push](feedback_no_auto_push.md) · [Present then wait](feedback_present_then_wait.md) · [No trade-offs](feedback_no_tradeoffs.md)
- [Deploy once per PHASE](feedback_phase_deploy_cadence.md) — batches local-only (verify+commit, no push/deploy/alias/staging-DB); consolidate at phase end
- [Never half-build](feedback_build_ahead_never_half.md) — stub = typed service · [Fix don't flag-and-leave](feedback_fix_dont_flag_and_leave.md) · [No same-screen duplication](feedback_no_same_screen_duplication.md)
- [Ask before quick fix](feedback_proper_version_first.md) — proper version first · [Verify before proposing build](feedback_verify_before_proposing_feature_build.md) — grep first · [Point to where viewable](feedback_point_to_change_location.md) — route/URL
- [Button library fix-as-you-go](feedback_button_library_fix_as_you_go.md) — treatment-only, never resize · Explain plainly: [before+after](feedback_explain_first.md) · [2nd person](feedback_explain_as_the_user.md) · [UX = USER experience](feedback_proposals_plain_english_ux.md)
- Audit rules: [short 2-4 + one Q](feedback_audit_reports_short.md) · [impl depth](feedback_audit_depth_standard.md) · [tier choice first](feedback_audit_scale_to_drawer.md) · [update doc per bundle](feedback_update_audit_doc_per_bundle.md)
- Review triggers: [cards](feedback_card_review_process.md) · [drawers](feedback_drawer_review_process.md) · [drawer standards](reference_drawer_standards.md)
- [Bilateral paired-read](feedback_bilateral_paired_read.md) — render BOTH halves · [Reuse agency empty states](feedback_reuse_agency_empty_states.md) — parameterise by audience
- [No mixing real data](feedback_no_mixing_real_data.md) — never wrong real pairing · [No progressive hydration](feedback_no_progressive_hydration.md) — gated loads + fade-up
- [Tick critique when done](feedback_tick_critique_when_done.md) — build+commit not push · [No credential rotation nag](feedback_no_credential_rotation_nag.md) · [Execute, don't hand off SQL](feedback_execute_dont_hand_off_sql.md) — prod reads need go-ahead
- [CC conservation rule](feedback_cc_rebuild_conservation_rule.md) — features earn keep or relocate, zero loss

## Git / deploy / infra
- [Simple git flow](feedback_simple_git_flow.md) — no worktrees; :3001; staging→test→master · [SP commit sweep guard](feedback_sales_prog_commit_sweep.md) — `git commit --only` + status pre-flight
- [Vercel master webhook flake](reference_vercel_master_webhook_flake.md) — `git push origin staging:master` IS prod; never `vercel deploy`
- [MCP staging deploy = git-triggered](reference_mcp_staging_deploy_git_triggered.md) — `git push origin staging` + `npm run staging:alias`; `vercel deploy` CLI is branchless → branch-scoped MCP env not injected · [Prod promotion excludes MCP](reference_prod_promotion_excludes_mcp.md) — cherry-pick non-MCP only; stash stray WIP
- [Icon-catalogue uncommitted dep](reference_icon_catalogue_uncommitted_dep.md) — ff4bad94 imports UNTRACKED app/dev/interaction-audit; never promote til committed; grep committed tree for untracked imports before prod push
- [Deploy DB architecture](reference_deploy_db_architecture.md) — staging=`db push`; prod only `migrate deploy` · [Prod migrations](feedback_prod_migrations_via_migrate_deploy.md) — never hand-apply without resolve --applied
- [Icon-work commit isolation](feedback_icon_work_commit_isolation.md) — explicit paths · [Two-tab git hazard](feedback_shared_repo_two_tabs.md) · [PowerShell commit quotes](feedback_powershell_commit_quotes.md) — quote-free
- [Flags live in Vercel](reference_flags_live_in_vercel.md) — `vercel env ls production` · Prisma: [generate before tsc](feedback_prisma_generate.md) · [engine for scripts](reference_prisma_engine_for_scripts.md)
- [Phosphor SSR in server components](reference_phosphor_ssr_server_components.md) — import from `/dist/ssr` or prod turbopack crashes `createContext`
- [next/font in client graph breaks prod build](reference_nextfont_client_graph_turbopack.md) — next/font/google imported by a "use client" chain fails `next build` (Turbopack) though dev is fine; load it in a SERVER module/layout. Silently broke every futureglass prod build til 2026-12-06
- [Elevra DB IPv6-only](reference_elevra_db_ipv6.md) — apply migrations MYSELF via Supabase Management API (SUPABASE_ACCESS_TOKEN in .env, runs DDL over HTTPS); no more pasting SQL · [Sentry access](reference_sentry_access.md) — write-only DSN · [/test/* convention](reference_test_route_convention.md) — disposable

## Design system / UI (durable craft references)
- [Futureglass design direction](reference_futureglass_design_direction.md) — PROVISIONAL (not prod-approved) type (Geist, E+B, lighter numerals, improve 2nd contrast) + composition (B+C+D+E, semantic spacing, whitespace-first, operational prominence); /dev/futureglass labs
- [TSP colour audit + direction](reference_tsp_colour_audit.md) — coral is ~90% ink/10% action (457 vs 30); 7+ success greens; two button systems (coral vs ink); white-on-coral & coral-text FAIL AA; provisional E = ink primary + coral signature; /dev/futureglass colour lab
- [TSP component architecture](reference_tsp_component_architecture.md) — 3 button systems (.agent-btn coral / ui.Button / arc.button ink); motion tokens exist in lib/motion-tokens (adopt not reinvent); GlassDrawer=migration-canonical overlay + Popover=floating layer (reuse); tables=grid+div; AgentToaster/InlineAlert/Skeleton; Phosphor vs lucide split; /dev/futureglass studio lab
- [App light look](reference_app_light_look.md) — iridescence + glass, NOT warm-cream · [Hover-tint dark gotcha](reference_hover_tint_dark_gotcha.md) — 94% white tint → white box on dark glass
- [Name rendering](reference_name_rendering.md) — extractFirstName, never naive split
- [LabelInput stacked spacing](reference_labelinput_stacked_spacing.md) — FieldStack (gap 16) vertical, topGap≈6 grid; don't hand-tune
- [Font-weight 600 ceiling](reference_font_weight_600_ceiling.md) — nothing >600; canonical primitives + PropertyAddress; pre-commit Check 6 guards NEW drift (warn-only, `weight-ok` escape, install.sh); ~266 legacy files remain
- [Experimental appearance gate](reference_experimental_appearance_gate.md) — Future Glass rolled onto REAL pages one at a time, opt-in, gated to Ellis's IMMUTABLE id via RAW getServerSession (NOT requireSession/view-as); scoped `.xx-fg` variants never touch shared defaults; real glass controls + fallback; /agent/comms is page 1 (live)

## Email / client-facing reference
- [Client email streams](reference_client_email_streams.md) — DON'T conflate; chasing=CLIENT_CHASE_ENABLED+chaseEmailsEnabled; updates=suppressPortalConfirmEmails
- [Agency sender policy](reference_agency_sender_policy.md) · [Live email copy](reference_live_email_copy.md)
- [Portal ambient fallback](reference_portal_ambient_fallback.md) · [Portal feature ledger](reference_portal_feature_ledger.md)

## Ops how-to (agency onboarding / accounts / dates)
- [Bulk agency team onboarding](reference_bulk_agency_team_onboarding.md) — firmName matches director; reset IP limit→SendGrid · [Change agent login email](reference_change_agent_login_email.md) — lowercase + bump sessionVersion · [DirectorInvitation drift](reference_directorinvitation_drift.md)
- [Exchange date business-day roll](reference_exchange_date_business_day.md) — rollToBusinessDay; extend BH list before 2028

## Billing flows
- [Production Stripe account](reference_production_stripe_account.md) — real money = org "TSP" `acct_1UNqo0FJibD43diI`; "The Sales Progressor" `...JL5V` is a decoy (demo customers, £0); both Live mode
- [Three billing flows](reference_three_billing_flows.md) — (1) agency→TSP self-free/outsourced at exchange; (2) prog-biz→TSP £5/sale 1st of month; (3) prog-biz→client own rate card. Agency→progressor = nothing.

## Cadence / Elevra (durable rules + gotchas)
- [Cadence webhook flake](reference_cadence_webhook_flake.md) — push to main registers prod deploy but never builds. Fix: empty-commit re-push, NOT vercel deploy
- Cadence rules: [commit --only](feedback_cadence_commit_sweep.md) · [build:api+commit](feedback_cadence_api_mjs.md) · [grep em-dashes](feedback_no_em_dashes_cadence.md) · [h-Npx pixels](feedback_cadence_arbitrary_pixels.md) · [real coach copy](feedback_never_fake_coach_voice.md) · [per-note loop](feedback_alex_notes_loop.md) · [batch footer](feedback_append_batch_footer_after_prev.md)

## Foundational refs
- [Project Overview](project_overview.md) · [Business Rules](business_rules.md) (49 locked) · [Core Entities](core_entities.md) (12) · [Agent Portal Model](agent_portal_model.md) · [Agent Security](reference_agent_security.md) · [Deferred Features](deferred_features.md)
