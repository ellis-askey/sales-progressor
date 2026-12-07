---
name: project_adoption_page_overhaul
description: "Command Centre App adoption page rebuilt into a growth/reachability view; shipped to staging + master 2026-08-22"
metadata: 
  node_type: memory
  type: project
  originSessionId: 52bbf775-bc71-4075-b23a-d4bba0ed0a86
---

Command Centre → App adoption (`/command/adoption`) rebuilt from a flat snapshot into a true adoption + reachability view, 2026-08-22. Four stage commits, pushed to `staging` AND merged to `master` (prod) on 2026-08-22 at Ellis's request. No migrations (schema untouched), so prod promotion was just the Next build:

1. **Comms reachability** — per-client Comms chip (Reachable / Opted out / Agent paused / Paused til X / Bouncing / No email) + "Can't reach" tile. Derived in `lib/command/adoption.ts` from `Contact.unsubscribedAt`/`emailsPausedAt`/`chasesPausedUntil`/email + latest-send bounce join on `OutboundEmailQueue`.
2. **Expandable rows** — `components/command/AdoptionTable.tsx` (client component); row expands to full per-client detail (contact, comms sentence, last-email outcome, engagement depth, activation signals, sale status).
3. **Funnel + filters** — Invited→Visited→Installed→Notifications→Engaged funnel; filter chips (Never visited / Notifications off / Can't reach / Deeply engaged).
4. **Growth trend** — 12-week Invited vs First-visit bars; honest empty state (data thin at ~5 users).

No schema changes. tsc clean. **Visual unverified by me** — Command Centre is superadmin-gated and passwords aren't in-repo; Ellis must eyeball at localhost:3001/command/adoption logged in.

This was note 1 of a running set of small feature notes Ellis is feeding in one at a time.
