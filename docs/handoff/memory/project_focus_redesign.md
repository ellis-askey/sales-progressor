---
name: focus-redesign
description: "Focus page rebuilt as 65/35 two-column comms + enquiries/searches cockpit; built 2026-10-20, staging commit 5ded7e8c, NOT pushed/visually verified"
metadata: 
  node_type: memory
  type: project
  originSessionId: c449aca0-27fd-40f6-83e7-de4e3494781b
---

Founder-only `/agent/focus` rebuilt 2026-10-20 (commit 5ded7e8c, STAGING, NOT pushed, NOT visually verified — it's founder-gated so couldn't exercise headless render). Design decisions locked with Ellis via AskUserQuestion: founder-only gate kept; LEFT keeps the weekly-quota mechanic; comms scope = manual human touches drive quiet, but show the last AUTOMATED email as a secondary signal; flag bounced emails (NOT inbound replies).

**Layout:** `app/agent/focus/page.tsx` — 65/35 grid (`minmax(0,65fr) minmax(0,35fr)`, stacks <980px).
- LEFT `components/focus/FocusClientComms.tsx` — merges old FilesCockpit + WeeklyTouchCard (both now UNUSED, left in repo). Weekly quota + Monday reset + not-required parking + Email(ComposeEmailModal)/Call(inline CallForm→logSideCall)/WhatsApp(wa.me)/"Emailed"(logSideEmailed). Per side: last auto email w/ delivery/open dot, click→SentEmailModal; red bounce flag.
- RIGHT `components/focus/FocusRightRail.tsx` — Card1 top-3 enquiries (stalled→needsAttention→quietDays), Card2 searches PM8-done/PM13-not oldest-first.

**Data:** `lib/services/focus.ts` getFocusLeft(vis) [reuses getWeeklyTouch + enriches last auto OutboundMessage + Contact.emailBouncedAt] / getFocusRight(scope,vis) [getOpenEnquiries + PM8/PM13 query]. Scoped TSP-own-outsourced (txWhereWorkQueue admin_all + enquiry scope). `getSentChaseEmailAction` loosened: any non-internal-note message opens (scope check is the guard), was chase-only.

**UI rules honoured (Ellis insists):** NO faded backers behind icons; bordered glass icon buttons that fill colour on hover; scoped `fc-*`/`fr-*` CSS; agent tokens; Pill/ContactAvatar/PropertyThumb. See [[feedback_no_progressive_hydration]], [[reference_app_light_look]].

NEXT: push to staging + Ellis visually verifies; FilesCockpit/getNextFiles now dead (cleanup candidate).
