---
name: feedback_no_mixing_real_data
description: Never pair real people with the wrong real agency in examples; use placeholders
metadata: 
  node_type: memory
  type: feedback
  originSessionId: 4ee1519d-d6f7-4c61-b0d6-c20ed6d47340
---

When illustrating a point, NEVER marry a real person to the wrong real agency/company (e.g. "Ruby at Akeman" — Ruby works at Boardwalk, not Akeman). Mixing real names/data/agencies actively worries Ellis and undermines trust in the analysis.

**Why:** Ellis reads these combinations as factual claims about his live data. A wrong pairing reads like I've misunderstood the data model or am hallucinating relationships.

**How to apply:** Use generic placeholders ("the assigned progressor at their agency", "<FirstName> at <Agency>") or quote the actual verified pairing from code/DB. If I need a concrete example, pull the real one, don't improvise. Relates to [[reference_name_rendering]].
