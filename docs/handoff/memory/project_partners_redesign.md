---
name: project_partners_redesign
description: "Partners page empty-state + cards + Conveyancers redesign; committed aa151af7 staging, NOT pushed"
metadata: 
  node_type: memory
  type: project
  originSessionId: c5a5c3b0-cc0e-473f-ae77-514ae360b8bd
---

Full visual redesign of the agent **Partners page** (`/agent/partners`), founder-approved via the `/dev/partners-rework` prototype (untracked, throwaway reference with empty/forms/filled states + a light/dark toggle).

**Committed `aa151af7` on `staging` — NOT pushed.** 6 files: `app/agent/partners/page.tsx`, `components/agent/PreferredBrokerSettings.tsx`, `RecommendedSolicitorsSettings.tsx`, `PartnersDirectory.tsx`, `partners/VatToggle.tsx`, `partners/AddSolicitorForm.tsx`.

**What changed (VISUAL ONLY — every existing form, server action and data path reused, no backend):** new "Your partners" header (roof art tried then removed); broker + solicitor cards with proper empty states (CTA / search) whose add/edit forms now open **inline in the card** (NOT the `PartnerPopup` drawer — PartnerPopup left untouched, still used by the onboarding `PartnersEmptyState`); filled broker card (firm + external link, contact, phone/email, referral-fee column, pencil edit, remove); animated VAT tick (`.pf-check`/`.pf-tick` stroke-draw), coral-hover/`#C0381C`-focus inputs (`.pf-input`, border-only — a pre-commit **focus-ring guard** hard-blocks box-shadow glows on inputs), ghost Cancel, form buttons on the fee/VAT row (wrap when narrow). Directory → **Conveyancers**: canonical `Popover` sort (components/ui/Popover.tsx), solid-coral **measured** sliding segmented filter (thumb sized to the active segment via refs, NOT fixed 50% — labels differ in width; inactive hover = neutral grey shade not coral), sentence-case headers, animated expandable rows (`.agent-acc` grid-rows + rotating chevron), single-sale de-dup (drop redundant "Associated sales" list, file link on the collapsed address).

**Built via a delegated general-purpose subagent** against the /dev reference (two refinement rounds). **Icon-shim guard:** reverted 2 pre-existing Solar-shim imports to phosphor before commit (`page.tsx` Buildings → `@phosphor-icons/react/dist/ssr`; PreferredBrokerSettings ArrowSquareOut → `@phosphor-icons/react`). Fixed 3 em-dashes in strings (Law 21).

**Deferred ideas (founder said "leave it" for now):** one-tap chase per case-handler; "N active" → filtered files; slow-firm badge from avg-days-to-exchange; per-firm notes; chase unpaid referral fees. See [[project_partners_rebuild]], [[feedback_icon_work_commit_isolation]], [[feedback_no_auto_push]].
