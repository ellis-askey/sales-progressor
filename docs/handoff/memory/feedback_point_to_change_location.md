---
name: point-to-change-location
description: "After any change, tell Ellis the exact place (URL/route/page) to view it."
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 105c1be6-a5d1-4ac9-bf8b-854f2d258c4c
---

At the end of every turn where I make a change, direct Ellis to the exact place the change is viewable — the specific URL/route (e.g. `/dev/settings-account/chasing` on :3001), or the file/screen — so he can look at it immediately without hunting.

**Why:** He reviews visually and wants to see each change where it lives, not just read that it's done. Established 2026-10-15 during the settings-consolidation /dev clones work.

**How to apply:** Close each change-bearing turn with a short "View it: <exact route/location>" pointer. For /dev work give the full path on :3001. Relates to [[feedback_explain_as_the_user]] and [[feedback_present_then_wait]].
