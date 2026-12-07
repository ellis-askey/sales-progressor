---
name: powershell-commit-message-quotes
description: "Double quotes inside a PowerShell here-string commit message get re-parsed as argument breaks in this harness; keep -m here-strings free of \" characters"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 799e1d00-a1bd-4944-987d-861d6dd7f15e
---

On 2026-08-11 a `git commit -m @'...'@` in the Cadence repo failed with `error: pathspec 'as' did not match` because the message contained `"Invite as client"`. The double quotes split the here-string into separate arguments somewhere between the tool harness and git; the identical pattern with a quote-free message worked first try (and had worked for the previous commit).

**Why:** the PowerShell tool call goes through a command string; embedded `"` inside a single-quoted here-string still breaks argument boundaries at the harness layer.

**How to apply:** never put `"` characters in commit messages written via PowerShell here-strings. Use apostrophes or drop the quotes. Related: [[sales-progressor-commit-sweep-guard]] for the `--only` discipline.
