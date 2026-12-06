// Proposed GlassDrawer impl — "archived" group (ArchivedRoundDrawer). Mirrors the
// matching /dev/sheets fixture exactly and adds `glass` so the compare workspace
// renders the forward GlassDrawer variant. Default (glass=false) production is
// untouched.
import type { ProposedEntry } from "../types";
import { ArchivedRoundDrawer } from "@/components/transaction/ArchivedRoundDrawer";
import { DEMO_TX_ID } from "@/app/dev/sheets/_registry/fixtures";
import { ARCHIVED_SEED_SINGLE, ARCHIVED_SEED_MANY } from "@/app/dev/sheets/_registry/drawers";

export const GROUP_ARCHIVED: Record<string, ProposedEntry> = {
  "drawer-archived-round": {
    version: 1,
    width: 560,
    differences: [
      "Coral SheetBand header -> frosted GlassDrawer header (title + subtitle); no header icon existed; the 'Previous sale' kicker is folded away (no kicker slot), title = buyer name, subtitle = the fell-through line",
      "JUDGEMENT: GlassDrawer has one scroll body, so the sale switcher + stats strip + fell-through callout + tab bar sit in a position:sticky, top:0 wrapper as the first body child (on the body's own --gd-surface) and the tab panels scroll beneath them, matching today's pinned-top / scrolling-panel split exactly",
      "Tab underline animation, overshoot easing, the sale switcher and all five tab panels (overview / progress / comms / chain / documents) preserved verbatim",
      "Body + footer reference the same lifted consts as production; width preserved at 560; side drawer; zLayer escalated",
    ],
    render: (ctx) => (
      <ArchivedRoundDrawer
        open={ctx.open}
        transactionId={DEMO_TX_ID}
        archivedRounds={
          ctx.stateId === "many-rounds"
            ? [
                { id: "demo-round-3", roundNumber: 3 },
                { id: "demo-round-2", roundNumber: 2 },
                { id: "demo-round-1", roundNumber: 1 },
              ]
            : [{ id: "demo-round-1", roundNumber: 1 }]
        }
        seedByRoundId={ctx.stateId === "many-rounds" ? ARCHIVED_SEED_MANY : ARCHIVED_SEED_SINGLE}
        onClose={ctx.onClose}
        glass
      />
    ),
  },
};
