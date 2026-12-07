---
name: reference_name_rendering
description: Canonical first-name rendering (extractFirstName/getTitlePrefix) + pre-commit Check 4 guard against naive name splits
metadata: 
  node_type: memory
  type: reference
  originSessionId: 95d73daf-ec2c-4820-9b68-9b28b1a9cfe9
---

Contact/User names are stored as one `name` string that may lead with a title ("Mrs Lauren Saunders"). NEVER pull a first name with `name.split(/\s+/)[0]` / `.split(" ")[0]` — it returns the title ("Mrs"). Use `lib/contacts/displayName.ts`:
- `extractFirstName(name)` — title-safe first name for greetings/inline ("Lauren"; falls back to "Title Surname" when no first name).
- `getShortName` / `getInitials` / `getTitlePrefix` — the last for when you genuinely want the title token (e.g. pronoun choice in `lib/updates-copy.ts`).

Enforcement: ESLint rule `local-rules/no-naive-name-split` (in `eslint-rules/`) + **pre-commit Check 4** (`scripts/hooks/pre-commit`) which HARD-BLOCKS the pattern regardless of the hook's warn-only mode. The rest of the pre-commit hook is warn-only by default (needs `PHASE5_ENFORCE=1`); there is no CI. Rule ignores `.split("\n")` line-reads and `scripts/_archive/**`.

Swept 20 offenders + fixed the "Mrs updated your onward-purchase agent" portal leak 2026-09-01. Related: portal client self-notes now render per-viewer ("You updated…" to the actor, name-led to co-clients) via `OutboundMessage.selfNoteActorContactId` + `selfNoteSelfText`, swapped in `getPortalTimeline`/`getPortalUpdates`.
