// Proposed GlassDrawer implementations for the drawers-compare workspace.
//
// Each key is a /dev/sheets registry id. `render(ctx)` renders the REAL intended
// GlassDrawer implementation (exactly what will migrate into production) using
// the SAME safe fixture as the current side. Entries are added in bulk as each
// drawer's proposed implementation is built; until then the frame shows
// "proposed pending", so the workspace is usable incrementally.
//
// `differences` is the per-drawer "meaningful differences" callout surfaced in
// the workspace — width changes, relocated controls, scroll/footer/hierarchy/
// animation, or any judgement call. Keep it honest: do NOT leave it empty for
// anything that materially changed the experience.

import type { ProposedEntry } from "./types";
import { EnquiryEmailPreview } from "@/components/enquiries/EnquiryEmailPreview";
import { AutomationStopModal } from "@/components/transaction/AutomationStopModal";
import { EmailDetailDrawer } from "@/components/automated-emails/EmailDetailDrawer";
import { ExchangeDayControl } from "@/components/transaction/ExchangeDayControl";
import {
  EMAIL_ROW_QUEUE,
  EMAIL_ROW_MESSAGE,
  EMAIL_PREVIEW_SEED,
  EMAIL_MESSAGE_PREVIEW_SEED,
} from "@/app/dev/sheets/_registry/drawers";
import { DEMO_TX_ID, DATE_TODAY } from "@/app/dev/sheets/_registry/fixtures";

export type { ProposedEntry } from "./types";

// Per-group fragments (built in parallel; each owns a disjoint set of ids). The
// barrel spreads them into one PROPOSED map. Keep BASE for the first hand-built
// entries; groups are appended as they land.
import { GROUP_CONFIRMS } from "./groups/confirms";
import { GROUP_CLIENTS } from "./groups/clients";
import { GROUP_CHASE } from "./groups/chase";
import { GROUP_CHAIN } from "./groups/chain";
import { GROUP_ARCHIVED } from "./groups/archived";
import { GROUP_ACCOUNT } from "./groups/account";
import { GROUP_EMAIL } from "./groups/email";
import { GROUP_FILE } from "./groups/file";
import { GROUP_ONBOARDING } from "./groups/onboarding";
import { GROUP_MISC } from "./groups/misc";

const BASE: Record<string, ProposedEntry> = {
  // Each entry renders the REAL production component with its forward GlassDrawer
  // shell switched on (the `glass`/variant branch), using the SAME fixture as the
  // /dev/sheets "current" entry — so the comparison is byte-for-byte on identical
  // data and the proposed side is literally what migrates. Filled in batches; see
  // docs/active/drawers-migration/manifest.json for status.

  "modal-enquiry-email-preview": {
    version: 1,
    width: 480,
    differences: [
      "Coral SheetBand header → frosted GlassDrawer header (title + subtitle, coral underline draws in on open)",
      "Header PaperPlaneTilt icon dropped (GlassDrawer header has no icon slot)",
      "Kicker 'Chase email' folded into the title; 'Sent …' becomes the subtitle",
      "Body unchanged (same email-preview card + iframe); width preserved at 480; zLayer escalated preserved",
    ],
    render: (ctx) => <EnquiryEmailPreview messageId="demo-msg-0000" onClose={ctx.onClose} glass />,
  },

  "modal-automation-stop": {
    version: 1,
    differences: [
      "Coral SheetBand header → frosted GlassDrawer header (step-dependent title/subtitle preserved, coral underline draws in on open)",
      "Two-step chooser/hold-date flow unchanged; footer buttons unchanged (glass foot owns its padding; hold-date stays space-between)",
      "Body (chooser cards, date + reason fields, 'hold indefinitely') unchanged",
    ],
    render: ({ stateId, onClose }) => (
      <AutomationStopModal onPick={onClose} onClose={onClose} isPending={false} holdOnly={stateId === "hold-only"} glass />
    ),
  },

  "drawer-email-detail": {
    version: 1,
    width: 560,
    differences: [
      "Coral SheetBand header → frosted GlassDrawer header; title unchanged, the status dot + label become the subtitle",
      "Header PaperPlaneTilt icon dropped (no icon slot)",
      "Width preserved at 560 (was size=\"xl\"); dual-mode view/edit/move body + mode-dependent footer unchanged",
      "Email preview iframe + live-edit preview unchanged",
    ],
    render: (ctx) => (
      <EmailDetailDrawer
        row={ctx.open ? (ctx.stateId === "sent-message" ? EMAIL_ROW_MESSAGE : EMAIL_ROW_QUEUE) : null}
        seedPreview={ctx.stateId === "sent-message" ? EMAIL_MESSAGE_PREVIEW_SEED : EMAIL_PREVIEW_SEED}
        onClose={ctx.onClose}
        glass
      />
    ),
  },

  "modal-exchange-day-control": {
    version: 1,
    differences: [
      "Both confirms (start / end exchange day) move from canonical Modal to GlassDrawer modal",
      "Coral SheetBand header → frosted GlassDrawer header; 'Exchange' kicker dropped (no kicker slot), title + subtitle preserved",
      "Modal width → GlassDrawer modal default (start was size md, end was size sm); body + footer buttons unchanged",
      "Trigger (button / active chip / locked / closed-day) is unchanged; click 'Start exchange day' or 'Not today' to open",
    ],
    render: ({ stateId }) => (
      <div style={{ display: "flex", justifyContent: "center", paddingTop: 120 }}>
        <ExchangeDayControl
          transactionId={DEMO_TX_ID}
          active={stateId === "active"}
          completionDate={DATE_TODAY}
          authority={stateId === "active" ? { seller: "given", buyer: "waiting" } : null}
          glass
        />
      </div>
    ),
  },
};

// The composed map the workspace reads. Later ids win on key collision, but the
// groups are disjoint by construction (each owns its own drawer ids).
export const PROPOSED: Record<string, ProposedEntry> = {
  ...BASE,
  ...GROUP_CONFIRMS,
  ...GROUP_CLIENTS,
  ...GROUP_CHASE,
  ...GROUP_CHAIN,
  ...GROUP_ARCHIVED,
  ...GROUP_ACCOUNT,
  ...GROUP_EMAIL,
  ...GROUP_FILE,
  ...GROUP_ONBOARDING,
  ...GROUP_MISC,
};
