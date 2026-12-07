---
name: in-house-progressor-pairing-rules
description: "Founder Rules A/B for CM vs progressor on a file (lib/services/file-people.ts) — applied across portal/emails/notifications/in-app, LIVE PROD 2026-11-10"
metadata: 
  node_type: memory
  type: project
  originSessionId: 30cf6c42-6dfd-4180-b25a-af6fcf934af6
---

Founder-locked rules (2026-11-10) for the two humans on a file (`agentUserId` = CM, `assignedUserId` = progressor), after the "progressor felt tacked on" audit found ~20 CM-only or single-recipient surfaces:

- **Rule A "who looks after it"** = `assignedUserId ?? agentUserId`. Drives: sender From/Reply-To + branding, email footers, portal survey card, chase sign-offs, survey-day reminder recipient (self-managed only — outsourced keeps the agency agent for keys), portal-message email, chain-write attribution.
- **Rule B "both in the loop"** = both people deduped. Drives: escalation pushes, client-confirm bells/pushes, checkpoint confirms, portal lifecycle/solicitor-switch bells, inbound reply forwarding. Portal team card shows BOTH (progressor "Your progressor" + CM "Your agent"), each with their OWN User.email (agency sender fallback) — never quoteSenderEmail as a person's address.

**Why:** every surface used to pick ONE person, and different surfaces picked different ones (survey reminders CM-first, everything else progressor-first), so Boardwalk's progressors missed survey emails while CMs missed escalations.

**How to apply:** helpers live in `lib/services/file-people.ts` (`dayToDayUserId`, `filePeopleIds`) — use them, never hand-roll the precedence. In-app lists are own-or-assigned (`OR [{agentUserId},{assignedUserId}]`); the file-open guard accepts assignedUserId and gates on the canViewAllFiles CEILING, never the Mine list toggle (Ruby's 404 bug). In-house progressors (negotiator + isInHouseProgressor): agency-fenced To-Do inbox (`listInHouseInboxTasks`), morning digest included, weekly brief own-or-assigned, and adding a sale defaults the progressor picker to themselves (explicit "Decide later" respected). Booking-day DIARY email deliberately stays outsourced-only. All LIVE PROD 2026-11-10.
