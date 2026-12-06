// Proposed GlassDrawer impls — "chase" group (the chase family + the chain
// neighbour chase). Each entry mirrors the matching /dev/sheets fixture exactly,
// adding `glass` so the drawers-compare workspace renders the forward GlassDrawer
// surface beside the shipped coral-band drawer. Nothing here is migrated; the
// production default path (glass=false) is byte-for-byte unchanged.
import type { ProposedEntry } from "../types";
import { ChaseDrawer } from "@/components/chase/ChaseDrawer";
import { ChaseNeighbourDrawer } from "@/components/chase/ChaseNeighbourDrawer";
import {
  DEMO_TX_ID,
  SHORT_ADDRESS,
  LONG_ADDRESS,
  ADDRESS,
  NAME,
  FIRM,
  EMAIL,
  CONTACTS,
  CONTACTS_SINGLE,
} from "@/app/dev/sheets/_registry/fixtures";

// Local mirror of the sheets file's non-exported NEIGHBOUR_CHASE_PREVIEW const
// (defined inline in app/dev/sheets/_registry/drawers.tsx, not exported). Seeds
// ChaseNeighbourDrawer's populated header card so it renders without a server
// round-trip. Kept identical to the sheets fixture.
const NEIGHBOUR_CHASE_PREVIEW = {
  name: "Hartley & Co",
  email: "hello@hartleyandco.co.uk",
  address: "9 Elmfield Terrace, Harrogate, HG1 5LT",
  stepName: "Searches ordered",
};

export const GROUP_CHASE: Record<string, ProposedEntry> = {
  "drawer-chase": {
    version: 1,
    width: 440,
    differences: [
      "Coral SheetBand header -> frosted GlassDrawer header (title + subtitle); no header icon or kicker existed, so none dropped",
      "The in-body milestone context, property + recipient card, channel/tone controls, CC toggles and message composer are the identical nodes (hoisted into a shared chaseBody const); body padding preserved via flush",
      "Footer send controls (Send chase / Open in my email / summary) are the identical nodes; the legacy glass-v03 bar becomes the GlassDrawer footer chrome",
      "The 'Chase all' header variant and the Sent-state (ChaseSentOffers) are preserved in both shells; footer hidden in the Sent state",
      "Width preserved at 440; side drawer; zLayer default (legacy used a bespoke z-index 1000, mapped to the canonical drawer layer)",
    ],
    render: (ctx) => {
      const isMulti = ctx.stateId === "multi";
      const isLong = ctx.stateId === "long-content";
      return (
        <ChaseDrawer
          chaseTaskId="demo-chase-0001"
          transactionId={DEMO_TX_ID}
          propertyAddress={isLong ? LONG_ADDRESS : SHORT_ADDRESS}
          milestoneName="Searches applied for"
          chaseCount={isLong ? 5 : 1}
          contacts={ctx.stateId === "single" ? CONTACTS_SINGLE : CONTACTS}
          milestones={
            isMulti
              ? [
                  { chaseTaskId: "demo-chase-0001", name: "Searches applied for", chaseCount: 2 },
                  { chaseTaskId: "demo-chase-0002", name: "Enquiries raised", chaseCount: 0 },
                  { chaseTaskId: "demo-chase-0003", name: "Mortgage offer", chaseCount: 1 },
                ]
              : undefined
          }
          onClose={ctx.onClose}
          onSent={ctx.onClose}
          glass
        />
      );
    },
  },

  "drawer-enquiry-chase": {
    version: 1,
    width: 440,
    differences: [
      "Same ChaseDrawer component in enquiry mode (fixed court-solicitor recipient, the side's clients CC); one glass branch serves both the reminder and enquiry modes",
      "Coral SheetBand header -> frosted GlassDrawer header; no icon or kicker to drop",
      "Recipient card (non-interactive in enquiry mode), channel/tone controls and composer are the identical shared nodes; footer send controls preserved",
      "Width preserved at 440; side drawer; zLayer default",
    ],
    render: (ctx) => {
      const side: "vendor" | "purchaser" = ctx.stateId === "buyer" ? "purchaser" : "vendor";
      const noSol = ctx.stateId === "no-solicitor";
      const contacts = [
        { id: "enq-solicitor", name: noSol ? "The solicitor" : FIRM, roleType: "solicitor", email: noSol ? null : EMAIL, side, firmName: noSol ? null : FIRM },
        { id: "demo-c1", name: NAME, roleType: side, email: "priya.c@gmail.com" },
        { id: "demo-c2", name: "Tom Whitfield", roleType: side, email: null },
      ];
      return (
        <ChaseDrawer
          chaseTaskId=""
          transactionId={DEMO_TX_ID}
          propertyAddress={ADDRESS}
          propertyPhotoUrl={null}
          milestoneName="Enquiries"
          chaseCount={ctx.stateId === "buyer" ? 2 : 0}
          contacts={contacts}
          preferRole="solicitor"
          defaultAddRole={side}
          enquiry
          onClose={ctx.onClose}
          onSent={ctx.onClose}
          glass
        />
      );
    },
  },

  "drawer-chase-neighbour": {
    version: 1,
    width: 480,
    differences: [
      "Coral SheetBand header (kicker 'Chain') -> frosted GlassDrawer header; the 'Chain' kicker is dropped (GlassDrawer has no kicker slot); the title is unchanged",
      "The recipient header card, channel/tone row, CC toggle, subject and composer are the identical shared nodes (hoisted into neighbourBody); px-6 py-5 space-y-4 spacing re-applied inside the glass body",
      "Footer actions (Send chase / Open in my email / mark-chased) are the identical shared nodes; the legacy masked body fade is replaced by GlassDrawer's own edge fades",
      "Width preserved at 480; side drawer",
      "JUDGEMENT: zLayer escalated (legacy used a bespoke z-index 1000). This drawer can open nested from the ChainDrawer, so escalated keeps it above a sibling drawer; reversible in review",
    ],
    render: (ctx) => (
      <ChaseNeighbourDrawer
        transactionId={DEMO_TX_ID}
        direction={ctx.stateId === "related" ? "related" : "onward"}
        neighbourName="Hartley & Co"
        neighbourAddress="9 Elmfield Terrace, Harrogate"
        previewContext={NEIGHBOUR_CHASE_PREVIEW}
        onClose={ctx.onClose}
        onSent={ctx.onClose}
        targetStepName="Searches ordered"
        glass
      />
    ),
  },
};
