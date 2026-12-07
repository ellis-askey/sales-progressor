---
name: project_portal_agency_rehome
description: Agency name pulled from the portal top header (it truncated the greeting) — needs a new home elsewhere in the portal
metadata: 
  node_type: memory
  type: project
  originSessionId: e5cb85e0-9804-4f38-bc09-9e2ef16a95a5
---

The agency name (e.g. "EXP - DB") used to render in the portal top-nav header, but it truncated the "Good morning, {firstName}" greeting, so it was removed on 2026-08-16 during the portal revamp.

It is still passed into `PortalShell` as the `agencyName` prop (currently unused) and there's a NOTE comment at `components/portal/PortalShell.tsx` marking it.

**How to apply:** At the end of the current portal-revamp arc, find the agency name a new home somewhere in the portal (candidate spots: the menu drawer header, the footer, or near the property address) and re-wire the `agencyName` prop there.
