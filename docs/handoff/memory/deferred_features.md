---
name: deferred-features
description: "Features explicitly chosen as \"not now but soon\" — to be scheduled in a future sprint"
metadata: 
  node_type: memory
  type: project
  originSessionId: e5cb85e0-9804-4f38-bc09-9e2ef16a95a5
---

The following features were reviewed and deliberately deferred by the user on 2026-04-23. They are wanted but not in the current build plan.

**Why:** User confirmed each is desired but either has an acceptable workaround now (WhatsApp, two-way messaging via WhatsApp), or isn't needed until agent rollout scales up.

**How to apply:** When planning future sprints, surface these as candidates. Do not re-explain them from scratch — they have already been fully spec'd.

---

## Deferred items

**Bulk chase**
Select multiple work queue tasks and chase them in sequence. Not needed until file volume is higher (40+ active files).

**Weekly pipeline email to agents**
Monday morning email to each agent summarising their file statuses and what needs attention. Not needed until multiple agents are actively using the system.

**Two-way messaging in portal — DECLINED, not deferred (confirmed 2026-08-16)**
NOT a deferred item. Ellis has confirmed we will NOT build in-house / two-way client messaging: client comms run through WhatsApp groups, and the portal "Your team" card already gives the two real channels (WhatsApp + email). The built-but-unwired `PortalMessageCompose.tsx` + `portalSendMessageAction` should stay unwired (candidate for removal). I have raised this 2+ times — do not suggest it again. See the canonical record in [[portal-feature-ledger]] (docs/active/portal-feature-ledger.md).

**WhatsApp Business API (proper integration)** — ⚠️ **NO LONGER DEFERRED (correction 2026-11-01).** This has since been built: a WhatsApp Cloud API integration shipped (Phases 1-3, prod but DARK) alongside a Baileys-based capture path. See [[project_whatsapp_rebuild_plan]] and [[project_whatsapp_integration]] for current status; `docs/PRODUCT_TRUTH.md` for live flag state. The original "deferred, wa.me is fine" note below is historical.
_(original) Send WhatsApp messages programmatically from a verified business number, with delivery logging and inbound webhook. Deferred because the current wa.me link approach (opens personal WhatsApp with message pre-filled) is working fine as a live chat channel. Note: requires Meta Business account verification which takes 1-2 weeks._
