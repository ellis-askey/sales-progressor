---
name: Core Entities
description: Canonical data model — 12 entities with fields and relationships locked in blueprint section 5
type: project
originSessionId: eea090dd-3986-4b97-b980-f623a630c3f1
---
> **CORRECTION (2026-11-01): for the current data model see `docs/PRODUCT_TRUTH.md` (repo) and `prisma/schema.prisma`.** This blueprint-era snapshot has drifted:
> - **`UserRole` now has six values**: `superadmin, admin, sales_progressor, director, negotiator, viewer` — the list below is missing `superadmin` and `director`. There is also a separate `ProgressionBusinessRole { owner, progressor }`. See PRODUCT_TRUTH §3.
> - The schema is now a **large multi-tenant model** (~130 Prisma models) with `ProgressionBusiness`, `serviceType`, `progressedBy`, `progressionBusinessId`, etc. — not the 12-entity single-tenant shape below.
> - Field names are camelCase in Prisma, not the snake_case shown here.
> The conceptual invariants below (Milestone Completions vs Definitions, Reminder Logs, Chase Tasks) still hold. Original retained as historical.

These are the canonical entity names and shapes from blueprint section 5. Do not rename or restructure without updating the blueprint.

**Agency** — id, name, created_at → has many Users, Property Transactions

**User** — id, name, email, role (admin/sales_progressor/negotiator/viewer), agency_id → belongs to Agency

**Contact** — id, name, phone, email, role_type (vendor/purchaser/solicitor/broker/other) → linked to Property Transactions

**Property Transaction** — id, property_address, status (active/on_hold/completed/withdrawn), agency_id, assigned_user_id, expected_exchange_date, key_event_dates → central object; has many Contacts, Milestone Completions, Reminder Logs, Chase Tasks, Communication Records, Notes

**Milestone Definition** — id, name, side (vendor/purchaser), order_index, blocks_exchange (bool), time_sensitive (bool) → template; used by many Milestone Completions

**Milestone Completion** — id, transaction_id, milestone_definition_id, is_active (bool), completed_at, event_date (nullable, required for time-sensitive), is_not_required (bool), status_reason → instance on a real file

**Reminder Rule** — id, name, anchor_milestone_id, target_milestone_id (optional), target_action_type (optional), delay_days, is_ready_to_exchange_flag (bool), is_active (bool)

**Reminder Log** — id, transaction_id, reminder_rule_id, next_due_date, status (active/completed/cancelled/inactive), source_date_used, status_reason, created_at, updated_at

**Chase Task** — id, transaction_id, reminder_log_id, assigned_user_id, due_date, status (pending/done/cancelled/inactive)

**Communication Record** — id, transaction_id, type (client_update/solicitor_chase/internal_note), content, created_at

**Note** — id, transaction_id, content, created_at

**Forecast Record** — id, transaction_id, predicted_exchange_month
