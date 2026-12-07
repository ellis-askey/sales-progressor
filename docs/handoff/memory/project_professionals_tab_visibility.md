---
name: professionals-tab-role-visibility
description: "Iridescent broker card mystery solved + role-visibility audit of the Professionals tab; Ellis says we're coming back to it"
metadata: 
  node_type: memory
  type: project
  originSessionId: 23ed23cb-4d61-4a13-871f-f5ddf8a34356
---

Investigated 2026-10-20; Ellis parked it ("we're coming back to it").

The "iridescent broker card" he half-remembered is REAL: BrokerSection wraps in
GlassCard glassId="overview-broker" defaultVariant="v22" — v22 is the Design
Lab variant literally named "Iridescent" (lib/glass/variants.ts:189). Everyone
with empty glass picks (all users except Ellis) sees it. Ellis may not because
(a) the card only renders on mortgage files / when a broker is attached —
invisible on cash files; (b) HIS account is the only one with personal Design
Lab picks, which override defaults — a stale overview-broker pick would hide
the iridescent look from him alone. Fix to reproduce an agent's exact view:
use Command Centre "View as" (lib/security/view-as.ts swaps session role);
plain god mode keeps role "superadmin" so he renders his own branches.

Role-visibility audit of the Professionals pane (OverviewPanel):
- ProfessionalsList "Other professionals": superadmin-only ([[professionals-add-gated]])
- Broker referral fee + received + pill: hidden from sales_progressor
  (canEditFee = role !== "sales_progressor"); agencies + superadmin see it
- Housing association edit: read-only for TSP internal progressors
- Solicitor intel chips: internal staff see "X of Y sales", agents see "X sales"
- Sidebar "Solicitor referral" fees row: DIRECTOR-ONLY (SidebarPanel fetches
  recommendedFirms only when isDirectorRole) — negotiators/TSP/superadmin never
  see it. Only genuine agency-sees-it-founder-doesn't item found.
- Live file page passes recommendedFirms={null}, so the solicitor referral
  EDITOR never shows there; the green "Referral £X" chip can (not role-gated).
- OverviewPanel has dead code: `{false && isEllis && <AiSummaryCard/>}` and an
  `isDirectorRole ? null : null` no-op.

Open thread for the return visit: whether to restyle/normalise the broker card
variant, and whether Ellis's own glassPicks carry an overview-broker override
(one-row prod read of his agentPreferences — needs his go-ahead).
