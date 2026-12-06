// Proposed GlassDrawer impls — "chain" group (ChainDrawer + AddNodeDrawer +
// IntroCallDrawer, the heavy/judgement overlays). Each entry mirrors the matching
// /dev/sheets fixture exactly and adds `glass` so the compare workspace renders
// the forward GlassDrawer variant. Default (glass=false) production is untouched.
import type { ProposedEntry } from "../types";
import { ChainDrawer } from "@/components/chain/ChainDrawer";
import { AddNodeDrawer } from "@/components/chain/AddNodeDrawer";
import { IntroCallDrawer } from "@/components/transaction/IntroCallDrawer";
import { DEMO_TX_ID, noop } from "@/app/dev/sheets/_registry/fixtures";
import { EDITING_LINK, INTRO_DATA } from "@/app/dev/sheets/_registry/drawers";

export const GROUP_CHAIN: Record<string, ProposedEntry> = {
  "drawer-chain": {
    version: 1,
    width: 600,
    differences: [
      "Coral SheetBand header -> frosted GlassDrawer header (title + subtitle); no header icon or kicker existed, so none dropped",
      "JUDGEMENT: the dual map/timeline layout, the nested ChaseNeighbour + email-party overlays and the bespoke park-down/up animation are all preserved inside the flush body; the glass shell only replaces the outer coral drawer chrome",
      "Width preserved at 600; side drawer; zLayer escalated so a nested chase/neighbour sits above it",
      "Fetches GET /api/chains on mount; with no backend it shows the loading skeleton then the 'No chain yet' empty state (the inspectable path here)",
    ],
    render: (ctx) => (
      <ChainDrawer
        transactionId={DEMO_TX_ID}
        currentUserId="demo-user-0001"
        currentUserRole={ctx.stateId === "internal" ? "admin" : "negotiator"}
        onClose={ctx.onClose}
        onOpenAddNode={noop}
        declineNotification={null}
        glass
      />
    ),
  },

  "drawer-add-node": {
    version: 1,
    differences: [
      "Coral SheetBand header -> frosted GlassDrawer header; the add/edit body (direction-aware fields, overflow stress) is the identical flush body",
      "JUDGEMENT: opens STACKED on top of ChainDrawer; zLayer deep (2000) keeps it above the chain drawer (escalated 1500), preserving the stacked behaviour and the isTopmost accent suppression",
      "dismissOnBackdrop blocked mid-save (dismissOnBackdrop={!saving}); default width; side drawer",
    ],
    render: (ctx) => (
      <AddNodeDrawer
        direction={ctx.stateId === "add-below" ? "below" : "above"}
        editingLink={ctx.stateId === "edit" ? EDITING_LINK : undefined}
        onSaveToMemory={noop}
        onClose={ctx.onClose}
        onSaved={ctx.onClose}
        glass
      />
    ),
  },

  "drawer-intro-call": {
    version: 1,
    width: 880,
    differences: [
      "Coral SheetBand header -> frosted GlassDrawer header; no icon or kicker to drop",
      "JUDGEMENT: the 880px two-page workspace (script <-> questions) and its horizontal slider transition are preserved inside the flush body; per-field blur server actions and the side-scoped solicitor section are unchanged",
      "Width preserved at 880; side drawer; zLayer escalated",
    ],
    render: (ctx) => (
      <IntroCallDrawer
        data={INTRO_DATA}
        focusSide={ctx.stateId === "seller" ? "vendor" : "purchaser"}
        onClose={ctx.onClose}
        onCompleted={ctx.onClose}
        glass
      />
    ),
  },
};
