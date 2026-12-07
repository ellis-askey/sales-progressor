---
name: no-credential-rotation-nag
description: "Don't tell Ellis to rotate credentials/passwords they pasted into a session"
metadata: 
  node_type: memory
  type: feedback
  originSessionId: c4fc772b-7876-4cad-a99e-66065463da1e
---

When Ellis pastes a password, DB URL, API key, or other credential into a session so I can do a task with it, do NOT end the response with "now rotate the credential" or similar security nag.

**Why:** Ellis owns the security calls on his own projects. He knows what he pasted and when. The nag reads as risk-averse hand-wringing and adds noise to the report.

**How to apply:** Do the work, report what changed, stop. If there's a genuine reason a specific credential should be rotated *right now* (e.g. it leaked to a public log), say it once. Otherwise, silence. Applies to both Cadence and Sales Progressor.
